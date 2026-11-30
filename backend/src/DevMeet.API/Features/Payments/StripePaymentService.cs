using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;

namespace DevMeet.API.Features.Payments;

public sealed class StripeSettings
{
    public const string SectionName = "Stripe";
    public string SecretKey { get; set; } = string.Empty;
    public string WebhookSecret { get; set; } = string.Empty;
    public string PublishableKey { get; set; } = string.Empty;
}

public sealed record CheckoutSessionResult(
    string OrderId,
    string SessionId,
    string CheckoutUrl,
    bool IsSandbox);

public sealed record WebhookParseResult(
    bool IsValid,
    string EventId,
    string EventType,
    string? OrderId,
    string? SessionId,
    string? PaymentIntentId);

public sealed record StripeSessionVerificationResult(
    bool IsPaid,
    bool IsExpired,
    string? PaymentIntentId);

public interface IPaymentService
{
    bool IsStripeConfigured { get; }

    Task<CheckoutSessionResult> CreateCheckoutSessionAsync(
        TicketOrder order,
        Activity activity,
        AppUser user,
        string successUrl,
        string cancelUrl,
        CancellationToken ct = default);

    WebhookParseResult ParseWebhook(string jsonPayload, string stripeSignature);

    Task<bool> RefundPaymentAsync(string paymentIntentId, CancellationToken ct = default);

    Task<StripeSessionVerificationResult?> VerifyCheckoutSessionAsync(string sessionId, CancellationToken ct = default)
        => Task.FromResult<StripeSessionVerificationResult?>(null);
}

public sealed class StripePaymentService(IOptions<StripeSettings> options, ILogger<StripePaymentService> logger) : IPaymentService
{
    private readonly StripeSettings _settings = options.Value;
    public bool IsStripeConfigured => !string.IsNullOrWhiteSpace(_settings.SecretKey);

    public async Task<CheckoutSessionResult> CreateCheckoutSessionAsync(
        TicketOrder order,
        Activity activity,
        AppUser user,
        string successUrl,
        string cancelUrl,
        CancellationToken ct = default)
    {
        if (!IsStripeConfigured)
        {
            var sandboxSessionId = $"cs_sandbox_{order.Id}";
            var sep = successUrl.Contains('?') ? '&' : '?';
            var sandboxUrl = $"{successUrl}{sep}orderId={Uri.EscapeDataString(order.Id)}&sandbox=true";
            return new CheckoutSessionResult(order.Id, sandboxSessionId, sandboxUrl, IsSandbox: true);
        }

        var client = new StripeClient(_settings.SecretKey);
        var sepChar = successUrl.Contains('?') ? '&' : '?';
        var sessionOptions = new SessionCreateOptions
        {
            Mode = "payment",
            CustomerEmail = user.Email,
            SuccessUrl = $"{successUrl}{sepChar}orderId={Uri.EscapeDataString(order.Id)}&session_id={{CHECKOUT_SESSION_ID}}",
            CancelUrl = cancelUrl,
            Metadata = new Dictionary<string, string>
            {
                ["orderId"] = order.Id,
                ["activityId"] = activity.Id,
                ["userId"] = user.Id
            },
            LineItems =
            [
                new SessionLineItemOptions
                {
                    Quantity = 1,
                    PriceData = new SessionLineItemPriceDataOptions
                    {
                        Currency = string.IsNullOrWhiteSpace(activity.Currency) ? "usd" : activity.Currency.ToLowerInvariant(),
                        UnitAmount = (long)Math.Round(activity.Price * 100m, MidpointRounding.AwayFromZero),
                        ProductData = new SessionLineItemPriceDataProductDataOptions
                        {
                            Name = activity.Title,
                            Description = $"{activity.Venue}, {activity.City}"
                        }
                    }
                }
            ]
        };

        var service = new SessionService(client);
        var session = await service.CreateAsync(sessionOptions, cancellationToken: ct);
        return new CheckoutSessionResult(order.Id, session.Id, session.Url, IsSandbox: false);
    }

    public WebhookParseResult ParseWebhook(string jsonPayload, string stripeSignature)
    {
        if (string.IsNullOrWhiteSpace(_settings.WebhookSecret) || string.IsNullOrWhiteSpace(stripeSignature))
            return new WebhookParseResult(false, "", "", null, null, null);

        try
        {
            var stripeEvent = EventUtility.ConstructEvent(
                jsonPayload,
                stripeSignature,
                _settings.WebhookSecret,
                throwOnApiVersionMismatch: false);

            return ExtractWebhookResult(stripeEvent);
        }
        catch (StripeException ex)
        {
            logger.LogWarning(ex, "Stripe webhook signature verification failed.");
            return new WebhookParseResult(false, "", "", null, null, null);
        }
    }

    internal static WebhookParseResult ExtractWebhookResult(Event stripeEvent)
    {
        if (stripeEvent.Data.Object is Session session)
        {
            string? orderId = null;
            session.Metadata?.TryGetValue("orderId", out orderId);
            return new WebhookParseResult(true, stripeEvent.Id, stripeEvent.Type, orderId, session.Id, session.PaymentIntentId);
        }

        if (stripeEvent.Data.Object is Charge charge)
        {
            string? orderId = null;
            charge.Metadata?.TryGetValue("orderId", out orderId);
            return new WebhookParseResult(true, stripeEvent.Id, stripeEvent.Type, orderId, null, charge.PaymentIntentId);
        }

        if (stripeEvent.Data.Object is PaymentIntent intent)
        {
            string? orderId = null;
            intent.Metadata?.TryGetValue("orderId", out orderId);
            return new WebhookParseResult(true, stripeEvent.Id, stripeEvent.Type, orderId, null, intent.Id);
        }

        return new WebhookParseResult(true, stripeEvent.Id, stripeEvent.Type, null, null, null);
    }

    public async Task<bool> RefundPaymentAsync(string paymentIntentId, CancellationToken ct = default)
    {
        if (!IsStripeConfigured || string.IsNullOrWhiteSpace(paymentIntentId))
            return true;

        try
        {
            var client = new StripeClient(_settings.SecretKey);
            var service = new RefundService(client);
            var refund = await service.CreateAsync(
                new RefundCreateOptions { PaymentIntent = paymentIntentId },
                cancellationToken: ct);

            return string.Equals(refund.Status, "succeeded", StringComparison.OrdinalIgnoreCase)
                || string.Equals(refund.Status, "pending", StringComparison.OrdinalIgnoreCase);
        }
        catch (StripeException ex)
        {
            logger.LogError(ex, "Stripe refund failed for PaymentIntent {PaymentIntentId}", paymentIntentId);
            return false;
        }
    }

    public async Task<StripeSessionVerificationResult?> VerifyCheckoutSessionAsync(string sessionId, CancellationToken ct = default)
    {
        if (!IsStripeConfigured || string.IsNullOrWhiteSpace(sessionId))
            return null;

        try
        {
            var client = new StripeClient(_settings.SecretKey);
            var service = new SessionService(client);
            var session = await service.GetAsync(sessionId, cancellationToken: ct);

            return new StripeSessionVerificationResult(
                IsPaid: string.Equals(session.PaymentStatus, "paid", StringComparison.OrdinalIgnoreCase),
                IsExpired: string.Equals(session.Status, "expired", StringComparison.OrdinalIgnoreCase),
                PaymentIntentId: session.PaymentIntentId);
        }
        catch (StripeException ex)
        {
            logger.LogWarning(ex, "Failed to verify Stripe checkout session {SessionId}.", sessionId);
            return null;
        }
    }
}
