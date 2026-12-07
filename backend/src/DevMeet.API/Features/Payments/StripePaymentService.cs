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

public sealed record MobilePaymentIntentResult(
    string OrderId,
    string PaymentIntentId,
    string ClientSecret,
    string PublishableKey,
    string? CustomerId,
    string? EphemeralKeySecret,
    decimal Amount,
    string Currency,
    bool IsSandbox);

public sealed record WebhookParseResult(
    bool IsValid,
    string EventId,
    string EventType,
    string? OrderId,
    string? SessionId,
    string? PaymentIntentId,
    string? PaymentStatus = null,
    bool IsFullRefund = true);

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

    Task<MobilePaymentIntentResult> CreateMobilePaymentIntentAsync(
        TicketOrder order,
        Activity activity,
        AppUser user,
        CancellationToken ct = default)
        => Task.FromResult(new MobilePaymentIntentResult(
            order.Id,
            $"pi_sandbox_{order.Id}",
            $"pi_sandbox_{order.Id}_secret",
            string.Empty,
            null,
            null,
            order.Amount,
            order.Currency,
            IsSandbox: true));
}

public sealed class StripePaymentService(
    IOptions<StripeSettings> options,
    ILogger<StripePaymentService> logger,
    IHostEnvironment? env = null) : IPaymentService
{
    private static readonly HashSet<string> ZeroDecimalCurrencies = new(StringComparer.OrdinalIgnoreCase)
    {
        "bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf"
    };

    private static readonly HashSet<string> ThreeDecimalCurrencies = new(StringComparer.OrdinalIgnoreCase)
    {
        "bhd", "jod", "kwd", "omr", "tnd"
    };

    private readonly StripeSettings _settings = options.Value;
    private readonly Lazy<StripeClient?> _client = new(() =>
        string.IsNullOrWhiteSpace(options.Value.SecretKey) ? null : new StripeClient(options.Value.SecretKey));

    public bool IsStripeConfigured => !string.IsNullOrWhiteSpace(_settings.SecretKey);

    internal static decimal GetMinorUnitMultiplier(string? currency)
    {
        var code = string.IsNullOrWhiteSpace(currency) ? "usd" : currency.Trim();
        if (ZeroDecimalCurrencies.Contains(code)) return 1m;
        if (ThreeDecimalCurrencies.Contains(code)) return 1000m;
        return 100m;
    }

    public async Task<CheckoutSessionResult> CreateCheckoutSessionAsync(
        TicketOrder order,
        Activity activity,
        AppUser user,
        string successUrl,
        string cancelUrl,
        CancellationToken ct = default)
    {
        if (!IsStripeConfigured || _client.Value is null)
        {
            var sandboxSessionId = $"cs_sandbox_{order.Id}";
            var checkoutBase = successUrl.EndsWith("/payment/success", StringComparison.OrdinalIgnoreCase)
                ? $"{successUrl[..^"/payment/success".Length]}/payment/checkout"
                : successUrl;
            var sep = checkoutBase.Contains('?') ? '&' : '?';
            var sandboxUrl = $"{checkoutBase}{sep}orderId={Uri.EscapeDataString(order.Id)}";
            return new CheckoutSessionResult(order.Id, sandboxSessionId, sandboxUrl, IsSandbox: true);
        }

        var currency = string.IsNullOrWhiteSpace(activity.Currency) ? "usd" : activity.Currency.ToLowerInvariant();
        var multiplier = GetMinorUnitMultiplier(currency);
        var sepChar = successUrl.Contains('?') ? '&' : '?';
        var sessionOptions = new SessionCreateOptions
        {
            Mode = "payment",
            CustomerEmail = user.Email,
            ExpiresAt = DateTime.UtcNow.AddMinutes(30),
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
                        Currency = currency,
                        UnitAmount = (long)Math.Round(activity.Price * multiplier, MidpointRounding.AwayFromZero),
                        ProductData = new SessionLineItemPriceDataProductDataOptions
                        {
                            Name = activity.Title,
                            Description = $"{activity.Venue}, {activity.City}"
                        }
                    }
                }
            ]
        };

        var service = new SessionService(_client.Value);
        var session = await service.CreateAsync(
            sessionOptions,
            new RequestOptions { IdempotencyKey = $"checkout:{order.Id}" },
            ct);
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
            return new WebhookParseResult(
                true,
                stripeEvent.Id,
                stripeEvent.Type,
                orderId,
                session.Id,
                session.PaymentIntentId,
                PaymentStatus: session.PaymentStatus);
        }

        if (stripeEvent.Data.Object is Charge charge)
        {
            string? orderId = null;
            charge.Metadata?.TryGetValue("orderId", out orderId);
            var isFullRefund = charge.Refunded || (charge.Amount > 0 && charge.AmountRefunded >= charge.Amount);
            return new WebhookParseResult(
                true,
                stripeEvent.Id,
                stripeEvent.Type,
                orderId,
                null,
                charge.PaymentIntentId,
                IsFullRefund: isFullRefund);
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
        if (!IsStripeConfigured || _client.Value is null)
        {
            if (env?.IsProduction() == true)
            {
                logger.LogError("Stripe is not configured in Production; refusing fake refund for {PaymentIntentId}.", paymentIntentId);
                return false;
            }
            return true;
        }

        if (string.IsNullOrWhiteSpace(paymentIntentId))
        {
            return env?.IsProduction() != true;
        }

        try
        {
            var service = new RefundService(_client.Value);
            var refund = await service.CreateAsync(
                new RefundCreateOptions { PaymentIntent = paymentIntentId },
                new RequestOptions { IdempotencyKey = $"refund:{paymentIntentId}" },
                ct);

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
        if (!IsStripeConfigured || _client.Value is null || string.IsNullOrWhiteSpace(sessionId))
            return null;

        try
        {
            var service = new SessionService(_client.Value);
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

    public async Task<MobilePaymentIntentResult> CreateMobilePaymentIntentAsync(
        TicketOrder order,
        Activity activity,
        AppUser user,
        CancellationToken ct = default)
    {
        if (!IsStripeConfigured || _client.Value is null)
        {
            return new MobilePaymentIntentResult(
                order.Id,
                $"pi_sandbox_{order.Id}",
                $"pi_sandbox_{order.Id}_secret",
                string.Empty,
                null,
                null,
                order.Amount,
                order.Currency,
                IsSandbox: true);
        }

        var currency = string.IsNullOrWhiteSpace(activity.Currency) ? "usd" : activity.Currency.ToLowerInvariant();
        var multiplier = GetMinorUnitMultiplier(currency);

        var customerService = new CustomerService(_client.Value);
        Customer? customer = null;
        if (!string.IsNullOrWhiteSpace(user.Email))
        {
            var existing = await customerService.ListAsync(
                new CustomerListOptions { Email = user.Email, Limit = 1 },
                cancellationToken: ct);
            customer = existing.Data.FirstOrDefault();
        }

        customer ??= await customerService.CreateAsync(
            new CustomerCreateOptions
            {
                Email = user.Email,
                Name = user.DisplayName,
                Metadata = new Dictionary<string, string>
                {
                    ["userId"] = user.Id
                }
            },
            cancellationToken: ct);

        var ephemeralKeyService = new EphemeralKeyService(_client.Value);
        var ephemeralKey = await ephemeralKeyService.CreateAsync(
            new EphemeralKeyCreateOptions
            {
                Customer = customer.Id,
                StripeVersion = StripeConfiguration.ApiVersion
            },
            cancellationToken: ct);

        var intentService = new PaymentIntentService(_client.Value);
        var intent = await intentService.CreateAsync(
            new PaymentIntentCreateOptions
            {
                Amount = (long)Math.Round(activity.Price * multiplier, MidpointRounding.AwayFromZero),
                Currency = currency,
                Customer = customer.Id,
                AutomaticPaymentMethods = new PaymentIntentAutomaticPaymentMethodsOptions { Enabled = true },
                Description = $"{activity.Title} ({activity.Venue}, {activity.City})",
                Metadata = new Dictionary<string, string>
                {
                    ["orderId"] = order.Id,
                    ["activityId"] = activity.Id,
                    ["userId"] = user.Id
                }
            },
            new RequestOptions { IdempotencyKey = $"pi:{order.Id}" },
            ct);

        return new MobilePaymentIntentResult(
            order.Id,
            intent.Id,
            intent.ClientSecret,
            _settings.PublishableKey,
            customer.Id,
            ephemeralKey.Secret,
            order.Amount,
            order.Currency,
            IsSandbox: false);
    }
}
