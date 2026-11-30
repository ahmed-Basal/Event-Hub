using DevMeet.API.Features.Payments;
using DevMeet.API.Features.Profiles;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;

namespace Core.Tests;

public class PaymentReliabilityTests
{
    [Fact]
    public void IdempotencyRecord_Create_ShouldSetExpirationAndScopeKey()
    {
        var record = IdempotencyRecord.Create(" key-1 ", 200, "{\"ok\":true}", TimeSpan.FromMinutes(10));

        Assert.Equal("key-1", record.ScopeKey);
        Assert.Equal(200, record.StatusCode);
        Assert.True(record.ExpiresAtUtc > record.CreatedAtUtc);
    }

    [Fact]
    public void TicketOrder_MarkPaid_ShouldRejectInvalidStateTransition()
    {
        var order = TicketOrder.Create("act-1", "user-1", 25m, "usd");
        order.MarkFailed();

        Assert.Throws<InvalidOperationException>(() => order.MarkPaid("pi_123"));
    }

    [Fact]
    public void TicketOrder_MarkPaid_ShouldBeIdempotentWhenAlreadyPaid()
    {
        var order = TicketOrder.Create("act-1", "user-1", 25m, "usd");
        order.MarkPaid("pi_123");
        var paidAt = order.PaidAt;

        order.MarkPaid("pi_456");

        Assert.Equal(PaymentStatus.Paid, order.Status);
        Assert.Equal("pi_123", order.StripePaymentIntentId);
        Assert.Equal(paidAt, order.PaidAt);
    }

    [Fact]
    public void ProcessedWebhookEvent_Create_ShouldTrimValues()
    {
        var evt = ProcessedWebhookEvent.Create(" evt_123 ", " checkout.session.completed ", " ord-1 ");

        Assert.Equal("evt_123", evt.EventId);
        Assert.Equal("checkout.session.completed", evt.EventType);
        Assert.Equal("ord-1", evt.OrderId);
    }

    [Fact]
    public void ParseWebhook_ShouldReturnInvalid_WhenSignatureOrSecretMissing()
    {
        var service = new StripePaymentService(
            Options.Create(new StripeSettings { WebhookSecret = "whsec_test" }),
            NullLogger<StripePaymentService>.Instance);

        var result = service.ParseWebhook("{}", "");
        Assert.False(result.IsValid);
    }

    [Fact]
    public void ExtractWebhookResult_ShouldExtractSessionAndChargeMetadata()
    {
        var sessionEvent = new Event
        {
            Id = "evt_sess_1",
            Type = "checkout.session.completed",
            Data = new EventData
            {
                Object = new Session
                {
                    Id = "cs_123",
                    PaymentIntentId = "pi_123",
                    Metadata = new Dictionary<string, string> { ["orderId"] = "ord-99" }
                }
            }
        };

        var sessionResult = StripePaymentService.ExtractWebhookResult(sessionEvent);
        Assert.True(sessionResult.IsValid);
        Assert.Equal("ord-99", sessionResult.OrderId);
        Assert.Equal("cs_123", sessionResult.SessionId);
        Assert.Equal("pi_123", sessionResult.PaymentIntentId);

        var chargeEvent = new Event
        {
            Id = "evt_chg_1",
            Type = "charge.refunded",
            Data = new EventData
            {
                Object = new Charge
                {
                    PaymentIntentId = "pi_123",
                    Metadata = new Dictionary<string, string>()
                }
            }
        };

        var chargeResult = StripePaymentService.ExtractWebhookResult(chargeEvent);
        Assert.True(chargeResult.IsValid);
        Assert.Equal("charge.refunded", chargeResult.EventType);
        Assert.Equal("pi_123", chargeResult.PaymentIntentId);
    }

    [Fact]
    public void PhotoValidation_HasValidImageSignature_ShouldValidateMagicBytes()
    {
        Assert.True(PhotoValidation.HasValidImageSignature([0xFF, 0xD8, 0xFF, 0xE0]));
        Assert.True(PhotoValidation.HasValidImageSignature([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
        Assert.True(PhotoValidation.HasValidImageSignature([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]));
        Assert.False(PhotoValidation.HasValidImageSignature([0x3C, 0x73, 0x76, 0x67]));
    }
}
