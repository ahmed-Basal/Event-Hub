using System.Net;
using System.Net.Mail;
using System.Text;
using System.Text.Json;
using DevMeet.API.Features.Identity;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Core.Tests;

public class BrevoEmailServiceTests
{
    private sealed class CapturingSmtpTransport : ISmtpTransport
    {
        public int CallCount { get; private set; }
        public SmtpSettings? LastSettings { get; private set; }
        public string? LastTo { get; private set; }
        public string? LastFrom { get; private set; }
        public string? LastReplyTo { get; private set; }
        public string? LastSubject { get; private set; }
        public int LastAlternateViewCount { get; private set; }
        public string? LastEntityRefHeader { get; private set; }
        public string? LastUnsubscribeHeader { get; private set; }

        public Task SendMailAsync(SmtpSettings settings, MailMessage message, CancellationToken ct = default)
        {
            CallCount++;
            LastSettings = settings;
            LastTo = message.To.FirstOrDefault()?.Address;
            LastFrom = message.From?.Address;
            LastReplyTo = message.ReplyToList.FirstOrDefault()?.Address;
            LastSubject = message.Subject;
            LastAlternateViewCount = message.AlternateViews.Count;
            LastEntityRefHeader = message.Headers["X-Entity-Ref-ID"];
            LastUnsubscribeHeader = message.Headers["List-Unsubscribe"];
            return Task.CompletedTask;
        }
    }
    private sealed class CapturingHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> handler)
        : HttpMessageHandler
    {
        public int CallCount { get; private set; }
        public HttpRequestMessage? LastRequest { get; private set; }
        public string? LastBody { get; private set; }
        public string? LastApiKeyHeader { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            CallCount++;
            LastRequest = request;
            if (request.Headers.TryGetValues("api-key", out var values))
                LastApiKeyHeader = values.FirstOrDefault();
            if (request.Content is not null)
                LastBody = await request.Content.ReadAsStringAsync(cancellationToken);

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
    [InlineData("ahmed@devmeet-egypt.com", true, true, true)]
    [InlineData("user@gmail.com", true, true, true)]
    [InlineData("bob@test.com", true, true, false)]
    [InlineData("seed@devmeet.local", true, true, false)]
    [InlineData("demo@example.com", true, true, false)]
    [InlineData("bob@test.com", false, true, true)]
    [InlineData("not-an-email", true, true, false)]
    [InlineData("", true, true, false)]
    public void IsDeliverableRecipient_GuardsAgainstSyntheticProductionBounces(
        string email,
        bool isProduction,
        bool blockSynthetic,
        bool expected)
    {
        Assert.Equal(expected, EmailDeliverabilityHelper.IsDeliverableRecipient(email, isProduction, blockSynthetic));
    }

    [Fact]
    public void HtmlToPlainText_StripsTagsAndPreservesReadableBreaks()
    {
        var html = "<style>body{color:red}</style><h2>Ticket Confirmed</h2><p>Hi Ahmed &amp; Sara,<br/>Code: <strong>DEVMEET-123</strong></p>";
        var text = EmailDeliverabilityHelper.HtmlToPlainText(html);

        Assert.DoesNotContain("<", text);
        Assert.Contains("Ticket Confirmed", text);
        Assert.Contains("Hi Ahmed & Sara,", text);
        Assert.Contains("Code: DEVMEET-123", text);
    }

    [Fact]
    public void WrapTransactionalHtml_ProducesFullDocumentWithFooter()
    {
        var wrapped = EmailDeliverabilityHelper.WrapTransactionalHtml(
            "Spot confirmed",
            "<p>Welcome to the meetup!</p>",
            "DevMeet Egypt",
            "support@devmeet-egypt.com");

        Assert.StartsWith("<!DOCTYPE html>", wrapped);
        Assert.Contains("Welcome to the meetup!", wrapped);
        Assert.Contains("support@devmeet-egypt.com", wrapped);
        Assert.Contains("DevMeet Egypt", wrapped);
    }

    [Fact]
    public async Task EmailService_SendsBrevoV3Payload_WithApiKeyMultipartAndAntiSpamHeaders()
    {
        var handler = new CapturingHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.Created)
        {
            Content = new StringContent("""{"messageId":"<msg-123@brevo>"}""", Encoding.UTF8, "application/json")
        });

        using var client = new HttpClient(handler);
        var settings = new BrevoSettings
        {
            ApiKey = "xkeysib-test-secret",
            FromEmail = "noreply@devmeet-egypt.com",
            FromName = "DevMeet Egypt",
            ReplyToEmail = "support@devmeet-egypt.com",
            ReplyToName = "DevMeet Egypt Support"
        };

        var service = new EmailService(
            Options.Create(settings),
            new StubHttpClientFactory(client),
            NullLogger<EmailService>.Instance,
            new StubHostEnvironment(Environments.Production));

        await service.SendAsync(
            "engineer@company.eg",
            "Ticket Confirmed: Cairo .NET Meetup\r\n",
            "<p>Check-in code: <strong>DEVMEET-ABC123</strong></p>");

        Assert.Equal(1, handler.CallCount);
        Assert.Equal("https://api.brevo.com/v3/smtp/email", handler.LastRequest?.RequestUri?.ToString());
        Assert.Equal("xkeysib-test-secret", handler.LastApiKeyHeader);
        Assert.NotNull(handler.LastBody);

        using var doc = JsonDocument.Parse(handler.LastBody!);
        var root = doc.RootElement;
        Assert.Equal("noreply@devmeet-egypt.com", root.GetProperty("sender").GetProperty("email").GetString());
        Assert.Equal("DevMeet Egypt", root.GetProperty("sender").GetProperty("name").GetString());
        Assert.Equal("support@devmeet-egypt.com", root.GetProperty("replyTo").GetProperty("email").GetString());
        Assert.Equal("engineer@company.eg", root.GetProperty("to")[0].GetProperty("email").GetString());
        Assert.Equal("Ticket Confirmed: Cairo .NET Meetup", root.GetProperty("subject").GetString());
        Assert.Contains("<!DOCTYPE html>", root.GetProperty("htmlContent").GetString());
        Assert.Contains("DEVMEET-ABC123", root.GetProperty("textContent").GetString());
        Assert.False(string.IsNullOrWhiteSpace(root.GetProperty("headers").GetProperty("X-Entity-Ref-ID").GetString()));
        Assert.Contains("mailto:support@devmeet-egypt.com", root.GetProperty("headers").GetProperty("List-Unsubscribe").GetString());
        Assert.Equal("devmeet-transactional", root.GetProperty("tags")[0].GetString());
    }

    [Fact]
    public async Task EmailService_SkipsDelivery_WhenApiKeyMissingOrSyntheticProdRecipient()
    {
        var handler = new CapturingHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.Created));
        using var client = new HttpClient(handler);

        var noKeyService = new EmailService(
            Options.Create(new BrevoSettings { ApiKey = "" }),
            new StubHttpClientFactory(client),
            NullLogger<EmailService>.Instance,
            new StubHostEnvironment(Environments.Production));

        await noKeyService.SendAsync("real@gmail.com", "Test", "<p>Hello</p>");

        var prodSyntheticGuardService = new EmailService(
            Options.Create(new BrevoSettings { ApiKey = "xkeysib-live", BlockSyntheticRecipientsInProduction = true }),
            new StubHttpClientFactory(client),
            NullLogger<EmailService>.Instance,
            new StubHostEnvironment(Environments.Production));

        await prodSyntheticGuardService.SendAsync("bob@test.com", "Test", "<p>Hello</p>");

        Assert.Equal(0, handler.CallCount);
    }

    [Fact]
    public async Task EmailService_FallsBackToGmailSmtp_WhenBrevoApiKeyMissing()
    {
        var httpHandler = new CapturingHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.Created));
        using var client = new HttpClient(httpHandler);
        var smtpTransport = new CapturingSmtpTransport();

        var smtpSettings = new SmtpSettings
        {
            Host = "smtp.gmail.com",
            Port = 587,
            Username = "ahmedbassl913@gmail.com",
            Password = "abcd efgh ijkl mnop",
            FromName = "DevMeet Egypt"
        };

        var service = new EmailService(
            Options.Create(new BrevoSettings { ApiKey = "" }),
            new StubHttpClientFactory(client),
            NullLogger<EmailService>.Instance,
            new StubHostEnvironment(Environments.Production),
            Options.Create(smtpSettings),
            smtpTransport);

        await service.SendAsync("attendee@gmail.com", "Ticket Confirmed", "<p>QR: DEVMEET-777</p>");

        Assert.Equal(0, httpHandler.CallCount);
        Assert.Equal(1, smtpTransport.CallCount);
        Assert.Equal("smtp.gmail.com", smtpTransport.LastSettings?.Host);
        Assert.Equal("ahmedbassl913@gmail.com", smtpTransport.LastFrom);
        Assert.Equal("ahmedbassl913@gmail.com", smtpTransport.LastReplyTo);
        Assert.Equal("attendee@gmail.com", smtpTransport.LastTo);
        Assert.Equal(2, smtpTransport.LastAlternateViewCount);
        Assert.False(string.IsNullOrWhiteSpace(smtpTransport.LastEntityRefHeader));
        Assert.Contains("mailto:ahmedbassl913@gmail.com", smtpTransport.LastUnsubscribeHeader);
    }

    [Fact]
    public async Task EmailService_PrefersBrevoOverSmtp_WhenBothAreConfigured()
    {
        var httpHandler = new CapturingHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.Created)
        {
            Content = new StringContent("""{"messageId":"<brevo-1>"}""", Encoding.UTF8, "application/json")
        });
        using var client = new HttpClient(httpHandler);
        var smtpTransport = new CapturingSmtpTransport();

        var service = new EmailService(
            Options.Create(new BrevoSettings { ApiKey = "xkeysib-live", FromEmail = "noreply@devmeet-egypt.com" }),
            new StubHttpClientFactory(client),
            NullLogger<EmailService>.Instance,
            new StubHostEnvironment(Environments.Production),
            Options.Create(new SmtpSettings { Username = "ahmedbassl913@gmail.com", Password = "app-password" }),
            smtpTransport);

        await service.SendAsync("attendee@gmail.com", "Waitlist Confirmed", "<p>You're in!</p>");

        Assert.Equal(1, httpHandler.CallCount);
        Assert.Equal(0, smtpTransport.CallCount);
    }
}
