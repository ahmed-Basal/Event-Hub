using DevMeet.API.Features.Payments;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Admin.Queries;

public sealed record AdminKpisDto(
    decimal TotalRevenue,
    int PaidOrdersCount,
    int TotalUsers,
    int ActiveEventsCount,
    int CancelledEventsCount);

public sealed record AdminOrderDto(
    string Id,
    string ActivityId,
    string ActivityTitle,
    string BuyerDisplayName,
    string? BuyerEmail,
    decimal Amount,
    string Currency,
    string Status,
    DateTimeOffset CreatedAt,
    DateTimeOffset? PaidAt);

public sealed record AdminActivitySummaryDto(
    string Id,
    string Title,
    string Category,
    string City,
    DateTimeOffset Date,
    decimal Price,
    int? MaxCapacity,
    bool IsCancelled,
    int AttendeesCount,
    string HostDisplayName);

public sealed record AdminTrackAnalyticsDto(
    string Track,
    int EventsCount,
    int AttendeesCount,
    decimal Revenue);

public sealed record AdminDashboardDto(
    AdminKpisDto Kpis,
    List<AdminOrderDto> Orders,
    List<AdminActivitySummaryDto> Activities,
    List<AdminTrackAnalyticsDto> TrackAnalytics);

public sealed class GetAdminDashboardEndpoint(AppDbContext db)
    : EndpointWithoutRequest<ApiResponse<AdminDashboardDto>>
{
    public override void Configure()
    {
        Get("/api/admin/dashboard");
        Roles(AppRoles.Admin);
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var totalUsers = await db.Users.CountAsync(ct);
        var totalRevenue = await db.TicketOrders
            .Where(o => o.Status == PaymentStatus.Paid)
            .SumAsync(o => (decimal?)o.Amount, ct) ?? 0m;
        var paidOrdersCount = await db.TicketOrders
            .CountAsync(o => o.Status == PaymentStatus.Paid, ct);
        var activeEventsCount = await db.Activities
            .CountAsync(a => !a.IsCancelled, ct);
        var cancelledEventsCount = await db.Activities
            .CountAsync(a => a.IsCancelled, ct);

        var recentOrders = await (
            from o in db.TicketOrders.AsNoTracking()
            join u in db.Users.AsNoTracking() on o.UserId equals u.Id into userGroup
            from u in userGroup.DefaultIfEmpty()
            join a in db.Activities.AsNoTracking() on o.ActivityId equals a.Id into actGroup
            from a in actGroup.DefaultIfEmpty()
            orderby o.CreatedAt descending
            select new AdminOrderDto(
                o.Id,
                o.ActivityId,
                a != null ? a.Title : "Activity",
                u != null ? u.DisplayName : "User",
                u != null ? u.Email : null,
                o.Amount,
                o.Currency,
                o.Status.ToString(),
                o.CreatedAt,
                o.PaidAt))
            .Take(100)
            .ToListAsync(ct);

        var recentActivitiesRaw = await db.Activities.AsNoTracking()
            .OrderByDescending(a => a.Date)
            .Select(a => new
            {
                a.Id,
                a.Title,
                a.Category,
                a.City,
                a.Date,
                a.Price,
                a.MaxCapacity,
                a.IsCancelled,
                AttendeesCount = a.Attendees.Count,
                HostUserId = a.Attendees.Where(att => att.IsHost).Select(att => att.UserId).FirstOrDefault()
            })
            .Take(100)
            .ToListAsync(ct);

        var hostIds = recentActivitiesRaw
            .Where(a => a.HostUserId != null)
            .Select(a => a.HostUserId!)
            .Distinct()
            .ToList();

        var hostNames = hostIds.Count == 0
            ? new Dictionary<string, string>()
            : await db.Users.AsNoTracking()
                .Where(u => hostIds.Contains(u.Id))
                .ToDictionaryAsync(u => u.Id, u => u.DisplayName, ct);

        var activities = recentActivitiesRaw.Select(a => new AdminActivitySummaryDto(
            a.Id,
            a.Title,
            a.Category,
            a.City,
            a.Date,
            a.Price,
            a.MaxCapacity,
            a.IsCancelled,
            a.AttendeesCount,
            a.HostUserId is not null && hostNames.TryGetValue(a.HostUserId, out var name)
                ? name
                : "Organizer")).ToList();

        var revenueByActivity = await db.TicketOrders.AsNoTracking()
            .Where(o => o.Status == PaymentStatus.Paid)
            .GroupBy(o => o.ActivityId)
            .Select(g => new { ActivityId = g.Key, Revenue = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.ActivityId, x => x.Revenue, ct);

        var categoryStats = await db.Activities.AsNoTracking()
            .Select(a => new
            {
                a.Id,
                Track = string.IsNullOrWhiteSpace(a.Category) ? "Other" : a.Category,
                AttendeesCount = a.Attendees.Count
            })
            .ToListAsync(ct);

        var trackAnalytics = categoryStats
            .GroupBy(x => x.Track)
            .Select(g => new AdminTrackAnalyticsDto(
                g.Key,
                g.Count(),
                g.Sum(x => x.AttendeesCount),
                g.Sum(x => revenueByActivity.GetValueOrDefault(x.Id, 0m))))
            .OrderByDescending(t => t.AttendeesCount)
            .ToList();

        var data = new AdminDashboardDto(
            new AdminKpisDto(
                totalRevenue,
                paidOrdersCount,
                totalUsers,
                activeEventsCount,
                cancelledEventsCount),
            recentOrders,
            activities,
            trackAnalytics);

        await Send.OkAsync(ApiResponse<AdminDashboardDto>.Ok(data), ct);
    }
}
