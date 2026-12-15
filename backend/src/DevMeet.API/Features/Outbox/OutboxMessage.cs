using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevMeet.API.Features.Outbox;

public static class OutboxEventTypes
{
    public const string TicketPaid = "TicketPaid";
    public const string TicketRefunded = "TicketRefunded";
    public const string WaitlistPromoted = "WaitlistPromoted";
    public const string ActivityStatusChanged = "ActivityStatusChanged";
    public const string AttendanceChanged = "AttendanceChanged";
}

public sealed record TicketPaidOutboxPayload(
    string OrderId,
    string ActivityId,
    string ActivityTitle,
    string UserId,
    string? CheckInCode);

public sealed record TicketRefundedOutboxPayload(
    string OrderId,
    string ActivityId,
    string ActivityTitle,
    string UserId,
    string? PromotedUserId);

public sealed record WaitlistPromotedOutboxPayload(
    string ActivityId,
    string ActivityTitle,
    string PromotedUserId);

public sealed record ActivityStatusChangedOutboxPayload(
    string ActivityId,
    string ActivityTitle,
    bool IsCancelled,
    string ActorUserId,
    List<string> RecipientUserIds);

public sealed record AttendanceChangedOutboxPayload(
    string ActivityId,
    string ActivityTitle,
    string HostUserId,
    string ActorUserId,
    bool Joined);

public sealed class OutboxMessage
{
    public const int DefaultMaxRetries = 5;

    private OutboxMessage() { }

    public string Id { get; private set; } = string.Empty;
    public string Type { get; private set; } = string.Empty;
    public string PayloadJson { get; private set; } = string.Empty;
    public string? CorrelationId { get; private set; }
    public DateTimeOffset OccurredAtUtc { get; private set; }
    public DateTimeOffset? ProcessedAtUtc { get; private set; }
    public DateTimeOffset? LockedUntilUtc { get; private set; }
    public int RetryCount { get; private set; }
    public DateTimeOffset? NextRetryAtUtc { get; private set; }
    public string? LastError { get; private set; }
    public DateTimeOffset? DeadLetteredAtUtc { get; private set; }

    public bool IsProcessed => ProcessedAtUtc.HasValue;
    public bool IsDeadLettered => DeadLetteredAtUtc.HasValue;

    public static OutboxMessage Create(
        string type,
        string payloadJson,
        string? correlationId = null,
        DateTimeOffset? occurredAtUtc = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(type, nameof(type));
        ArgumentException.ThrowIfNullOrWhiteSpace(payloadJson, nameof(payloadJson));

        return new OutboxMessage
        {
            Id = Guid.NewGuid().ToString("N"),
            Type = type.Trim(),
            PayloadJson = payloadJson,
            CorrelationId = string.IsNullOrWhiteSpace(correlationId) ? null : correlationId.Trim(),
            OccurredAtUtc = occurredAtUtc?.ToUniversalTime() ?? DateTimeOffset.UtcNow,
            RetryCount = 0
        };
    }

    public void AcquireLock(DateTimeOffset utcNow, TimeSpan lockDuration)
    {
        LockedUntilUtc = utcNow.Add(lockDuration);
    }

    public void MarkProcessed(DateTimeOffset utcNow)
    {
        ProcessedAtUtc = utcNow;
        LockedUntilUtc = null;
        NextRetryAtUtc = null;
        LastError = null;
    }

    public bool RecordFailure(string error, DateTimeOffset utcNow, int maxRetries = DefaultMaxRetries)
    {
        RetryCount++;
        LockedUntilUtc = null;
        var trimmed = string.IsNullOrWhiteSpace(error) ? "Unknown outbox processing error." : error.Trim();
        LastError = trimmed.Length > 2000 ? trimmed[..2000] : trimmed;

        if (RetryCount >= maxRetries)
        {
            DeadLetteredAtUtc = utcNow;
            NextRetryAtUtc = null;
            return true;
        }

        var backoffSeconds = Math.Min(3600d, Math.Pow(2, RetryCount) * 10d);
        NextRetryAtUtc = utcNow.AddSeconds(backoffSeconds);
        return false;
    }

    public void RequeueForReplay(DateTimeOffset utcNow)
    {
        ProcessedAtUtc = null;
        DeadLetteredAtUtc = null;
        LockedUntilUtc = null;
        RetryCount = 0;
        NextRetryAtUtc = utcNow;
        LastError = null;
    }
}

public sealed class OutboxMessageConfiguration : IEntityTypeConfiguration<OutboxMessage>
{
    public void Configure(EntityTypeBuilder<OutboxMessage> builder)
    {
        builder.ToTable("OutboxMessages");
        builder.HasKey(m => m.Id);

        builder.Property(m => m.Id).HasMaxLength(64);
        builder.Property(m => m.Type).IsRequired().HasMaxLength(128);
        builder.Property(m => m.PayloadJson).IsRequired();
        builder.Property(m => m.CorrelationId).HasMaxLength(128);
        builder.Property(m => m.LastError).HasMaxLength(2000);

        builder.HasIndex(m => new { m.ProcessedAtUtc, m.DeadLetteredAtUtc, m.NextRetryAtUtc, m.OccurredAtUtc })
            .HasDatabaseName("IX_OutboxMessages_Pending");

        builder.HasIndex(m => m.DeadLetteredAtUtc)
            .HasDatabaseName("IX_OutboxMessages_DeadLetteredAtUtc");
    }
}
