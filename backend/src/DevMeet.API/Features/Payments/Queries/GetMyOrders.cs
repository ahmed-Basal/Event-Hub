using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Payments.Queries;

public sealed record MyOrderDto(
    string Id,
    string ActivityId,
    string ActivityTitle,
    decimal Amount,
    string Currency,
    string Status,
    string? CheckInCode,
    DateTimeOffset? CheckedInAtUtc,
    DateTimeOffset CreatedAt,
    DateTimeOffset? PaidAt);

public sealed class GetMyOrdersEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : EndpointWithoutRequest<ApiResponse<List<MyOrderDto>>>
{
    public override void Configure()
    {
        Get("/api/payments/my-orders");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var result = await (
            from o in db.TicketOrders.AsNoTracking()
            join a in db.Activities.AsNoTracking() on o.ActivityId equals a.Id into actGroup
            from a in actGroup.DefaultIfEmpty()
            where o.UserId == currentUser.UserId
            orderby o.CreatedAt descending
            select new MyOrderDto(
                o.Id,
                o.ActivityId,
                a != null ? a.Title : "Activity",
                o.Amount,
                o.Currency,
                o.Status.ToString(),
                o.CheckInCode,
                o.CheckedInAtUtc,
                o.CreatedAt,
                o.PaidAt))
            .ToListAsync(ct);

        await Send.OkAsync(ApiResponse<List<MyOrderDto>>.Ok(result), ct);
    }
}
