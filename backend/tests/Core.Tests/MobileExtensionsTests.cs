using System.Net;
using System.Text;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Features.Payments;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Stripe;

namespace Core.Tests;

public class MobileExtensionsTests
{
    private sealed class StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> handler) : HttpMessageHandler
    {
        public int CallCount { get; private set; }
        public string? LastRequestBody { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            CallCount++;
            if (request.Content is not null)
            {
                LastRequestBody = await request.Content.ReadAsStringAsync(cancellationToken);
            }
            return handler(request);
        }
    }

    private sealed class StubHttpClientFactory(HttpClient client) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => client;
    }

    private sealed class StubHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "DevMeet.API";
        public string ContentRootPath { get; set; } = ".";
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = null!;
    }

    [Theory]
    [InlineData("ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]", true)]
    [InlineData("ExpoPushToken[abc123DEF456]", true)]
    [InlineData("  ExponentPushToken[abc123DEF456]  ", true)]
    [InlineData("not-a-valid-token", false)]
    [InlineData("ExponentPushToken[short", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void UserPushToken_IsValidExpoPushToken_ValidatesCorrectly(string? token, bool expected)
    {
        Assert.Equal(expected, UserPushToken.IsValidExpoPushToken(token));
    }

    [Fact]
    public void UserPushToken_Reassign_UpdatesOwnerAndPlatform()
    {
        var token = UserPushToken.Create("user-1", "ExponentPushToken[token-1234567890]", "Android", "Pixel 8");
        Assert.Equal("android", token.Platform);

        token.Reassign("user-2", "iOS", "iPhone 16");
        Assert.Equal("user-2", token.UserId);
        Assert.Equal("ios", token.Platform);
        Assert.Equal("iPhone 16", token.DeviceName);
    }

    [Fact]
    public async Task ExpoPushSender_SendsBatch_AndReturnsDeviceNotRegisteredTokens()
    {
        var responseJson = """
            {
              "data": [
                { "status": "ok", "id": "ticket-1" },
                { "status": "error", "message": "not registered", "details": { "error": "DeviceNotRegistered" } }
              ]
            }
            """;

        var handler = new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(responseJson, Encoding.UTF8, "application/json")
        });

        using var httpClient = new HttpClient(handler);
        var sender = new ExpoPushSender(new StubHttpClientFactory(httpClient), NullLogger<ExpoPushSender>.Instance);

        var invalidTokens = await sender.SendAsync(
        [
            new ExpoPushMessage("ExponentPushToken[valid-token-12345]", "You're off the waitlist!", "Spot opened", new() { ["type"] = "WaitlistPromoted" }),
            new ExpoPushMessage("ExponentPushToken[stale-token-12345]", "You're off the waitlist!", "Spot opened", new() { ["type"] = "WaitlistPromoted" })
        ]);

        Assert.Equal(1, handler.CallCount);
        Assert.Contains("ExponentPushToken[valid-token-12345]", handler.LastRequestBody);
        Assert.Contains("Spot opened", handler.LastRequestBody);
        var stale = Assert.Single(invalidTokens);
        Assert.Equal("ExponentPushToken[stale-token-12345]", stale);
    }

    [Fact]
    public async Task StripePaymentService_CreateMobilePaymentIntent_ReturnsSandboxWhenUnconfigured()
    {
        var service = new StripePaymentService(
            Options.Create(new StripeSettings()),
            NullLogger<StripePaymentService>.Instance,
            new StubHostEnvironment(Environments.Production));

        var activity = Activity.Create(
            title: "Cairo Mobile Summit",
            description: "Cross-platform meetup",
            category: "Mobile",
            date: DateTimeOffset.UtcNow.AddDays(7),
            city: "Cairo",
            venue: "The Greek Campus",
            latitude: 30.0444,
            longitude: 31.2357,
            id: "act-1",
            price: 250m,
            currency: "egp");

        var user = AppUser.Create("user-1", "ahmed", "dev@devmeet.eg", "Ahmed");
        var order = TicketOrder.Create("act-1", "user-1", 250m, "egp", id: "ord-123");

        var result = await service.CreateMobilePaymentIntentAsync(order, activity, user);

        Assert.True(result.IsSandbox);
        Assert.Equal("ord-123", result.OrderId);
        Assert.Equal("pi_sandbox_ord-123", result.PaymentIntentId);
        Assert.Equal(250m, result.Amount);
        Assert.Equal("egp", result.Currency);
    }

    [Fact]
    public void StripeWebhook_PaymentIntentSucceeded_MarksOrderPaidAndGeneratesCheckInCode()
    {
        var stripeEvent = new Event
        {
            Id = "evt_pi_1",
            Type = "payment_intent.succeeded",
            Data = new EventData
            {
                Object = new PaymentIntent
                {
                    Id = "pi_live_999",
                    Metadata = new Dictionary<string, string>
                    {
                        ["orderId"] = "ord-999"
                    }
                }
            }
        };

        var parsed = StripePaymentService.ExtractWebhookResult(stripeEvent);
        Assert.True(parsed.IsValid);
        Assert.Equal("payment_intent.succeeded", parsed.EventType);
        Assert.Equal("ord-999", parsed.OrderId);
        Assert.Equal("pi_live_999", parsed.PaymentIntentId);

        var order = TicketOrder.Create("act-1", "user-1", 100m, "egp", id: "ord-999");
        order.AttachStripePaymentIntent("pi_live_999");
        order.MarkPaid(parsed.PaymentIntentId);

        Assert.Equal(PaymentStatus.Paid, order.Status);
        Assert.Equal("pi_live_999", order.StripePaymentIntentId);
        Assert.StartsWith("DEVMEET-", order.CheckInCode);
    }
}
