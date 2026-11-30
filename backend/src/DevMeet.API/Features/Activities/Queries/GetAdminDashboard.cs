using DevMeet.API.Features.Payments;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Queries;

public sealed class GetAdminDashboardEndpoint(AppDbContext db)
    : EndpointWithoutRequest<ApiResponse<object>>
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
            select new
            {
                o.Id,
                o.ActivityId,
                ActivityTitle = a != null ? a.Title : "Activity",
                BuyerDisplayName = u != null ? u.DisplayName : "User",
                BuyerEmail = u != null ? u.Email : null,
                o.Amount,
                o.Currency,
                Status = o.Status.ToString(),
                o.CreatedAt,
                o.PaidAt
            })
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

        var activities = recentActivitiesRaw.Select(a => new
        {
            a.Id,
            a.Title,
            a.Category,
            a.City,
            a.Date,
            a.Price,
            a.MaxCapacity,
            a.IsCancelled,
            a.AttendeesCount,
            HostDisplayName = a.HostUserId is not null && hostNames.TryGetValue(a.HostUserId, out var name)
                ? name
                : "Organizer"
        }).ToList();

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
            .Select(g => new
            {
                Track = g.Key,
                EventsCount = g.Count(),
                AttendeesCount = g.Sum(x => x.AttendeesCount),
                Revenue = g.Sum(x => revenueByActivity.GetValueOrDefault(x.Id, 0m))
            })
            .OrderByDescending(t => t.AttendeesCount)
            .ToList();

        object data = new
        {
            kpis = new
            {
                totalRevenue,
                paidOrdersCount,
                totalUsers,
                activeEventsCount,
                cancelledEventsCount
            },
            orders = recentOrders,
            activities,
            trackAnalytics
        };

        await Send.OkAsync(ApiResponse<object>.Ok(data), ct);
    }
}
