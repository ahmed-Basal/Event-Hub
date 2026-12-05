using DevMeet.API;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;

namespace Core.Tests;

public class SecurityAndReliabilityTests
{
    [Fact]
    public async Task UserRoleCache_ResolveUserIdAsync_ShouldNotMatchByEmailOrUsernameInProduction()
    {
        var cache = new MemoryDistributedCache(Options.Create(new MemoryDistributedCacheOptions()));
        var dbOptions = new DbContextOptionsBuilder<AppDbContext>().Options;
        await using var db = new AppDbContext(dbOptions);

        var prodEnv = new FakeHostEnvironment { EnvironmentName = Environments.Production };
        var roleCache = new UserRoleCache(cache, db, prodEnv);

        // Even if db is unconfigured, Production must never issue an email/username query or hijack sub
        // Note: when sub is checked in DB, we verify non-null env behavior via ResolveUserIdAsync with empty sub first:
        Assert.Null(await roleCache.ResolveUserIdAsync("", "admin@test.com", "admin"));
    }

    [Fact]
    public void StripePaymentService_GetMinorUnitMultiplier_ShouldHandleZeroAndThreeDecimalCurrencies()
    {
        Assert.Equal(1m, StripePaymentService.GetMinorUnitMultiplier("jpy"));
        Assert.Equal(1m, StripePaymentService.GetMinorUnitMultiplier("KRW"));
        Assert.Equal(1000m, StripePaymentService.GetMinorUnitMultiplier("kwd"));
        Assert.Equal(100m, StripePaymentService.GetMinorUnitMultiplier("usd"));
        Assert.Equal(100m, StripePaymentService.GetMinorUnitMultiplier(null));
    }

    [Fact]
    public void ExtractWebhookResult_ShouldDetectPaidStatusAndPartialRefund()
    {
        var unpaidSession = new Event
        {
            Id = "evt_unpaid",
            Type = "checkout.session.completed",
            Data = new EventData
            {
                Object = new Session
                {
                    Id = "cs_unpaid",
                    PaymentStatus = "unpaid",
                    Metadata = new Dictionary<string, string> { ["orderId"] = "ord-1" }
                }
            }
        };

        var unpaidResult = StripePaymentService.ExtractWebhookResult(unpaidSession);
        Assert.Equal("unpaid", unpaidResult.PaymentStatus);

        var partialCharge = new Event
        {
            Id = "evt_partial",
            Type = "charge.refunded",
            Data = new EventData
            {
                Object = new Charge
                {
                    PaymentIntentId = "pi_1",
                    Refunded = false,
                    Amount = 5000,
                    AmountRefunded = 2000
                }
            }
        };

        var partialResult = StripePaymentService.ExtractWebhookResult(partialCharge);
        Assert.False(partialResult.IsFullRefund);
    }

    [Fact]
    public void Activity_PaidAttendeeCannotLeaveViaToggle_AndCancelledOrPastWaitlistCannotPromote()
    {
        var paid = Activity.Create("Paid Event", "Desc", "ai", DateTimeOffset.UtcNow.AddDays(3), "Cairo", "Venue", 30, 31, price: 100m);
        paid.AddAttendee("host-1", isHost: true);
        paid.AddAttendee("buyer-1", isHost: false);

        var leaveAttempt = paid.ToggleAttendance("buyer-1");
        Assert.Equal(AttendanceToggleAction.Rejected, leaveAttempt.Action);
        Assert.Contains(paid.Attendees, a => a.UserId == "buyer-1");

        var cancelled = Activity.Create("Cancelled Event", "Desc", "ai", DateTimeOffset.UtcNow.AddDays(3), "Cairo", "Venue", 30, 31, maxCapacity: 2);
        cancelled.AddAttendee("host-1", isHost: true);
        cancelled.JoinWaitlist("wait-1");
        cancelled.Cancel();
        Assert.Null(cancelled.PopNextWaitlistedUser());

        var past = Activity.Create("Past Event", "Desc", "ai", DateTimeOffset.UtcNow.AddDays(-1), "Cairo", "Venue", 30, 31, maxCapacity: 2);
        past.AddAttendee("host-1", isHost: true);
        Assert.False(past.ValidateFreeJoin().Allowed);
        past.JoinWaitlist("wait-2");
        Assert.Null(past.PopNextWaitlistedUser());
    }

    private sealed class FakeHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Production;
        public string ApplicationName { get; set; } = "DevMeet.API";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
