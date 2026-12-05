using System.Text.Json;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevMeet.API.Features.Audit;

public sealed class AuditLog
{
    private AuditLog() { }

    public string Id { get; private set; } = string.Empty;
    public string ActorUserId { get; private set; } = string.Empty;
    public string? ActorUsername { get; private set; }
    public string Action { get; private set; } = string.Empty;
    public string EntityType { get; private set; } = string.Empty;
    public string EntityId { get; private set; } = string.Empty;
    public string? DetailsJson { get; private set; }
    public string? IpAddress { get; private set; }
    public string? TraceId { get; private set; }
    public DateTimeOffset TimestampUtc { get; private set; } = DateTimeOffset.UtcNow;

    public static AuditLog Create(
        string actorUserId,
        string? actorUsername,
        string action,
        string entityType,
        string entityId,
        string? detailsJson = null,
        string? ipAddress = null,
        string? traceId = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(actorUserId, nameof(actorUserId));
        ArgumentException.ThrowIfNullOrWhiteSpace(action, nameof(action));
        ArgumentException.ThrowIfNullOrWhiteSpace(entityType, nameof(entityType));
        ArgumentException.ThrowIfNullOrWhiteSpace(entityId, nameof(entityId));

        return new AuditLog
        {
            Id = Guid.NewGuid().ToString(),
            ActorUserId = actorUserId.Trim(),
            ActorUsername = string.IsNullOrWhiteSpace(actorUsername) ? null : actorUsername.Trim(),
            Action = action.Trim(),
            EntityType = entityType.Trim(),
            EntityId = entityId.Trim(),
            DetailsJson = detailsJson,
            IpAddress = string.IsNullOrWhiteSpace(ipAddress) ? null : ipAddress.Trim(),
            TraceId = string.IsNullOrWhiteSpace(traceId) ? null : traceId.Trim(),
            TimestampUtc = DateTimeOffset.UtcNow
        };
    }
}

public sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> builder)
    {
        builder.ToTable("AuditLogs");
        builder.HasKey(l => l.Id);
        builder.Property(l => l.ActorUserId).IsRequired().HasMaxLength(128);
        builder.Property(l => l.ActorUsername).HasMaxLength(100);
        builder.Property(l => l.Action).IsRequired().HasMaxLength(100);
        builder.Property(l => l.EntityType).IsRequired().HasMaxLength(100);
        builder.Property(l => l.EntityId).IsRequired().HasMaxLength(128);
        builder.Property(l => l.IpAddress).HasMaxLength(64);
        builder.Property(l => l.TraceId).HasMaxLength(128);
        builder.HasIndex(l => l.TimestampUtc);
        builder.HasIndex(l => new { l.EntityType, l.EntityId });
    }
}

public interface IAuditLogger
{
    void Stage(string action, string entityType, string entityId, object? details = null);
    Task LogAsync(string action, string entityType, string entityId, object? details = null, CancellationToken ct = default);
}

public sealed class AuditLogger(
    AppDbContext db,
    ICurrentUser currentUser,
    IHttpContextAccessor httpContextAccessor) : IAuditLogger
{
    public void Stage(string action, string entityType, string entityId, object? details = null)
    {
        var httpContext = httpContextAccessor.HttpContext;
        var entry = AuditLog.Create(
            actorUserId: currentUser.UserIdOrNull ?? "system",
            actorUsername: currentUser.Username,
            action: action,
            entityType: entityType,
            entityId: entityId,
            detailsJson: details is null ? null : JsonSerializer.Serialize(details),
            ipAddress: httpContext?.Connection.RemoteIpAddress?.ToString(),
            traceId: httpContext?.TraceIdentifier);

        db.AuditLogs.Add(entry);
    }

    public async Task LogAsync(
        string action,
        string entityType,
        string entityId,
        object? details = null,
        CancellationToken ct = default)
    {
        Stage(action, entityType, entityId, details);
        await db.SaveChangesAsync(ct);
    }
}
