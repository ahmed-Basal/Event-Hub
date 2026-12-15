using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Outbox.Queries;

public sealed class GetOutboxMessagesRequest
{
    [QueryParam] public string? Status { get; init; }
    [QueryParam] public int? Limit { get; init; }
}

public sealed record OutboxMessageDto(
    string Id,
    string Type,
    string? CorrelationId,
    DateTimeOffset OccurredAtUtc,
    DateTimeOffset? ProcessedAtUtc,
    int RetryCount,
    DateTimeOffset? NextRetryAtUtc,
    string? LastError,
    DateTimeOffset? DeadLetteredAtUtc);

public sealed record OutboxSummaryDto(
    int PendingCount,
    int DeadLetterCount,
    int ProcessedLast24hCount,
    List<OutboxMessageDto> Messages);

public sealed class GetOutboxMessagesEndpoint(AppDbContext db)
    : Endpoint<GetOutboxMessagesRequest, ApiResponse<OutboxSummaryDto>>
{
    public override void Configure()
    {
        Get("/api/admin/outbox");
        Roles(AppRoles.Admin);
    }

    public override async Task HandleAsync(GetOutboxMessagesRequest req, CancellationToken ct)
    {
        var limit = Math.Clamp(req.Limit ?? 50, 1, 200);
        var since24h = DateTimeOffset.UtcNow.AddHours(-24);

        var pendingCount = await db.OutboxMessages.AsNoTracking()
            .CountAsync(m => m.ProcessedAtUtc == null && m.DeadLetteredAtUtc == null, ct);

        var deadLetterCount = await db.OutboxMessages.AsNoTracking()
            .CountAsync(m => m.DeadLetteredAtUtc != null, ct);

        var processedLast24h = await db.OutboxMessages.AsNoTracking()
            .CountAsync(m => m.ProcessedAtUtc != null && m.ProcessedAtUtc >= since24h, ct);

        var query = db.OutboxMessages.AsNoTracking();
        var status = req.Status?.Trim().ToLowerInvariant();

        query = status switch
        {
            "pending" => query.Where(m => m.ProcessedAtUtc == null && m.DeadLetteredAtUtc == null),
            "deadletter" => query.Where(m => m.DeadLetteredAtUtc != null),
            "processed" => query.Where(m => m.ProcessedAtUtc != null),
            _ => query
        };

        var items = await query
            .OrderByDescending(m => m.OccurredAtUtc)
            .Take(limit)
            .Select(m => new OutboxMessageDto(
                m.Id,
                m.Type,
                m.CorrelationId,
                m.OccurredAtUtc,
                m.ProcessedAtUtc,
                m.RetryCount,
                m.NextRetryAtUtc,
                m.LastError,
                m.DeadLetteredAtUtc))
            .ToListAsync(ct);

        await Send.OkAsync(
            ApiResponse<OutboxSummaryDto>.Ok(new OutboxSummaryDto(pendingCount, deadLetterCount, processedLast24h, items)),
            ct);
    }
}
