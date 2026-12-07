using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevMeet.API.Features.Payments;

public enum PaymentStatus
{
    Pending = 0,
    Paid = 1,
    Failed = 2,
    Refunded = 3
}

public sealed class TicketOrder
{
    private TicketOrder() { }

    public string Id { get; private set; } = string.Empty;
    public string ActivityId { get; private set; } = string.Empty;
    public string UserId { get; private set; } = string.Empty;
    public decimal Amount { get; private set; }
    public string Currency { get; private set; } = "usd";
    public PaymentStatus Status { get; private set; } = PaymentStatus.Pending;
    public string? StripeSessionId { get; private set; }
    public string? StripePaymentIntentId { get; private set; }
    public string? CheckInCode { get; private set; }
    public DateTimeOffset? CheckedInAtUtc { get; private set; }
    public string? CheckedInByUserId { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? PaidAt { get; private set; }

    public static TicketOrder Create(
        string activityId,
        string userId,
        decimal amount,
        string currency = "usd",
        string? id = null,
        DateTimeOffset? createdAt = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(activityId, nameof(activityId));
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        if (amount <= 0)
            throw new ArgumentOutOfRangeException(nameof(amount), "Ticket order amount must be greater than zero.");

        return new TicketOrder
        {
            Id = string.IsNullOrWhiteSpace(id) ? Guid.NewGuid().ToString() : id.Trim(),
            ActivityId = activityId.Trim(),
            UserId = userId.Trim(),
            Amount = amount,
            Currency = string.IsNullOrWhiteSpace(currency) ? "usd" : currency.Trim().ToLowerInvariant(),
            Status = PaymentStatus.Pending,
            CreatedAt = createdAt?.ToUniversalTime() ?? DateTimeOffset.UtcNow
        };
    }

    public (bool Allowed, string? Reason) ValidateRefund()
    {
        if (Status != PaymentStatus.Paid)
            return (false, "Only paid orders can be refunded.");

        if (CheckedInAtUtc.HasValue)
            return (false, "Cannot refund a ticket that has already been checked in.");

        return (true, null);
    }

    public void AttachStripeSession(string sessionId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(sessionId, nameof(sessionId));
        StripeSessionId = sessionId.Trim();
    }

    public void AttachStripePaymentIntent(string paymentIntentId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(paymentIntentId, nameof(paymentIntentId));
        StripePaymentIntentId = paymentIntentId.Trim();
    }

    public void MarkPaid(string? paymentIntentId = null)
    {
        if (Status == PaymentStatus.Paid) return;
        if (Status != PaymentStatus.Pending)
            throw new InvalidOperationException($"Cannot mark ticket order in '{Status}' status as Paid.");

        Status = PaymentStatus.Paid;
        StripePaymentIntentId = string.IsNullOrWhiteSpace(paymentIntentId)
            ? StripePaymentIntentId
            : paymentIntentId.Trim();
        PaidAt = DateTimeOffset.UtcNow;
        CheckInCode ??= $"DEVMEET-{Convert.ToHexString(RandomNumberGenerator.GetBytes(6))}";
    }

    public void CheckIn(string checkedInByUserId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(checkedInByUserId, nameof(checkedInByUserId));

        if (Status != PaymentStatus.Paid)
            throw new InvalidOperationException("Only paid tickets can be checked in.");

        if (CheckedInAtUtc.HasValue)
            throw new InvalidOperationException("This ticket has already been checked in.");

        CheckedInAtUtc = DateTimeOffset.UtcNow;
        CheckedInByUserId = checkedInByUserId.Trim();
    }

    public void MarkFailed()
    {
        if (Status != PaymentStatus.Pending) return;
        Status = PaymentStatus.Failed;
    }

    public void MarkExpired()
    {
        if (Status != PaymentStatus.Pending) return;
        Status = PaymentStatus.Failed;
    }

    public void MarkRefunded()
    {
        if (Status == PaymentStatus.Refunded) return;
        if (Status != PaymentStatus.Paid)
            throw new InvalidOperationException("Only paid orders can be refunded.");

        Status = PaymentStatus.Refunded;
    }
}

public sealed class IdempotencyRecord
{
    private IdempotencyRecord() { }

    public string ScopeKey { get; private set; } = string.Empty;
    public int StatusCode { get; private set; }
    public string ResponseJson { get; private set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; private set; }
    public DateTimeOffset ExpiresAtUtc { get; private set; }

    public static IdempotencyRecord Create(string scopeKey, int statusCode, string responseJson, TimeSpan ttl)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(scopeKey, nameof(scopeKey));
        var now = DateTimeOffset.UtcNow;
        return new IdempotencyRecord
        {
            ScopeKey = scopeKey.Trim(),
            StatusCode = statusCode,
            ResponseJson = responseJson,
            CreatedAtUtc = now,
            ExpiresAtUtc = now.Add(ttl)
        };
    }
}

public sealed class ProcessedWebhookEvent
{
    private ProcessedWebhookEvent() { }

    public string EventId { get; private set; } = string.Empty;
    public string EventType { get; private set; } = string.Empty;
    public string? OrderId { get; private set; }
    public DateTimeOffset ProcessedAtUtc { get; private set; } = DateTimeOffset.UtcNow;

    public static ProcessedWebhookEvent Create(string eventId, string eventType, string? orderId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(eventId, nameof(eventId));
        ArgumentException.ThrowIfNullOrWhiteSpace(eventType, nameof(eventType));

        return new ProcessedWebhookEvent
        {
            EventId = eventId.Trim(),
            EventType = eventType.Trim(),
            OrderId = string.IsNullOrWhiteSpace(orderId) ? null : orderId.Trim(),
            ProcessedAtUtc = DateTimeOffset.UtcNow
        };
    }
}

public sealed class TicketOrderConfiguration : IEntityTypeConfiguration<TicketOrder>
{
    public void Configure(EntityTypeBuilder<TicketOrder> builder)
    {
        builder.ToTable("TicketOrders");
        builder.HasKey(o => o.Id);
        builder.Property(o => o.ActivityId).IsRequired();
        builder.Property(o => o.UserId).IsRequired();
        builder.Property(o => o.Amount).HasPrecision(18, 2);
        builder.Property(o => o.Currency).HasMaxLength(10).IsRequired();
        builder.Property(o => o.Status).HasConversion<string>().HasMaxLength(30);
        builder.Property(o => o.CheckInCode).HasMaxLength(32);
        builder.Property(o => o.CheckedInByUserId).HasMaxLength(128);
        builder.HasIndex(o => o.StripeSessionId);
        builder.HasIndex(o => o.StripePaymentIntentId);
        builder.HasIndex(o => o.CheckInCode).IsUnique();
        builder.HasIndex(o => new { o.UserId, o.ActivityId });
        builder.Property<uint>("xmin").IsRowVersion();
    }
}

public sealed class ProcessedWebhookEventConfiguration : IEntityTypeConfiguration<ProcessedWebhookEvent>
{
    public void Configure(EntityTypeBuilder<ProcessedWebhookEvent> builder)
    {
        builder.ToTable("ProcessedWebhookEvents");
        builder.HasKey(e => e.EventId);
        builder.Property(e => e.EventId).HasMaxLength(255).IsRequired();
        builder.Property(e => e.EventType).HasMaxLength(100).IsRequired();
        builder.Property(e => e.OrderId).HasMaxLength(100);
        builder.HasIndex(e => e.ProcessedAtUtc);
    }
}

public sealed class IdempotencyRecordConfiguration : IEntityTypeConfiguration<IdempotencyRecord>
{
    public void Configure(EntityTypeBuilder<IdempotencyRecord> builder)
    {
        builder.ToTable("IdempotencyRecords");
        builder.HasKey(x => x.ScopeKey);
        builder.Property(x => x.ScopeKey).HasMaxLength(350).IsRequired();
        builder.Property(x => x.ResponseJson).IsRequired();
        builder.HasIndex(x => x.ExpiresAtUtc);
    }
}
