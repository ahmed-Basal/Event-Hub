using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevMeet.API.Features.Notifications;

public enum NotificationType
{
    ActivityJoined = 1,
    ActivityLeft = 2,
    ActivityCancelled = 3,
    ActivityReactivated = 4,
    NewComment = 5,
    NewFollower = 6,
    TicketPurchased = 7,
    ActivityReminder = 8,
    WaitlistPromoted = 9,
    TicketRefunded = 10,
    ActivityUpdated = 11,
    System = 12
}

public sealed class Notification
{
    private Notification() { }

    public string Id { get; private set; } = string.Empty;
    public string RecipientId { get; private set; } = string.Empty;
    public string? ActorId { get; private set; }
    public NotificationType Type { get; private set; }
    public string Message { get; private set; } = string.Empty;
    public string? TargetUrl { get; private set; }
    public bool IsRead { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; } = DateTimeOffset.UtcNow;

    public static Notification Create(
        string recipientId,
        NotificationType type,
        string message,
        string? actorId = null,
        string? targetUrl = null,
        string? id = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(recipientId, nameof(recipientId));
        ArgumentException.ThrowIfNullOrWhiteSpace(message, nameof(message));

        var trimmed = message.Trim();
        if (trimmed.Length > 500)
            trimmed = trimmed[..500];

        return new Notification
        {
            Id = string.IsNullOrWhiteSpace(id) ? Guid.NewGuid().ToString() : id.Trim(),
            RecipientId = recipientId.Trim(),
            ActorId = string.IsNullOrWhiteSpace(actorId) ? null : actorId.Trim(),
            Type = type,
            Message = trimmed,
            TargetUrl = string.IsNullOrWhiteSpace(targetUrl) ? null : targetUrl.Trim(),
            IsRead = false,
            CreatedAt = DateTimeOffset.UtcNow
        };
    }

    public void MarkAsRead()
    {
        if (IsRead) return;
        IsRead = true;
    }
}

public sealed class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> builder)
    {
        builder.ToTable("Notifications");
        builder.HasKey(n => n.Id);
        builder.Property(n => n.RecipientId).IsRequired();
        builder.Property(n => n.Message).IsRequired().HasMaxLength(500);
        builder.Property(n => n.Type).HasConversion<string>().HasMaxLength(50);
        builder.HasIndex(n => new { n.RecipientId, n.IsRead, n.CreatedAt });
    }
}
