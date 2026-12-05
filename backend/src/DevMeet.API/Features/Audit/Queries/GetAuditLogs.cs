using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Audit.Queries;

public sealed class GetAuditLogsRequest
{
    [QueryParam] public int? PageNumber { get; init; }
    [QueryParam] public int? PageSize { get; init; }
    [QueryParam] public string? Action { get; init; }
    [QueryParam] public string? EntityType { get; init; }
}

public sealed record AuditLogDto(
    string Id,
    string ActorUserId,
    string? ActorUsername,
    string Action,
    string EntityType,
    string EntityId,
    string? DetailsJson,
    string? IpAddress,
    string? TraceId,
    DateTimeOffset TimestampUtc);

public sealed class GetAuditLogsEndpoint(AppDbContext db)
    : Endpoint<GetAuditLogsRequest, ApiResponse<List<AuditLogDto>>>
{
    public override void Configure()
    {
        Get("/api/admin/audit-logs");
        Roles(AppRoles.Admin);
    }

    public override async Task HandleAsync(GetAuditLogsRequest req, CancellationToken ct)
    {
        var page = Math.Max(1, req.PageNumber ?? 1);
        var size = Math.Clamp(req.PageSize ?? 50, 1, 100);

        var query = db.AuditLogs.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(req.Action))
            query = query.Where(l => l.Action == req.Action.Trim());

        if (!string.IsNullOrWhiteSpace(req.EntityType))
            query = query.Where(l => l.EntityType == req.EntityType.Trim());

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(l => l.TimestampUtc)
            .ThenByDescending(l => l.Id)
            .Skip((page - 1) * size)
            .Take(size)
            .Select(l => new AuditLogDto(
                l.Id,
                l.ActorUserId,
                l.ActorUsername,
                l.Action,
                l.EntityType,
                l.EntityId,
                l.DetailsJson,
                l.IpAddress,
                l.TraceId,
                l.TimestampUtc))
            .ToListAsync(ct);

        var meta = new PaginationMeta(page, size, totalCount, Math.Max(1, (int)Math.Ceiling(totalCount / (double)size)));
        await Send.OkAsync(ApiResponse<List<AuditLogDto>>.Ok(items, meta: meta), ct);
    }
}
