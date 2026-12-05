using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Payments;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Commands;

public sealed class DeleteActivityRequest
{
    public string Id { get; init; } = string.Empty;
}

public sealed class DeleteActivityEndpoint(AppDbContext db, IOutputCacheStore outputCache)
    : Endpoint<DeleteActivityRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Delete("/api/activities/{id}");
        Policies(IsHostRequirement.PolicyName);
    }

    public override async Task HandleAsync(DeleteActivityRequest req, CancellationToken ct)
    {
        var activity = await db.Activities
            .FirstOrDefaultAsync(a => a.Id == req.Id || a.Slug == req.Id, ct);

        if (activity is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Activity not found."), 404, ct);
            return;
        }

        var hasActiveOrders = await db.TicketOrders.AnyAsync(
            o => o.ActivityId == activity.Id &&
                 (o.Status == PaymentStatus.Paid || o.Status == PaymentStatus.Pending),
            ct);

        if (hasActiveOrders)
        {
            await Send.ResponseAsync(
                ApiResponse<string>.Fail(HttpStatusCode.Conflict, "Cannot delete an activity with paid or pending ticket orders. Cancel and refund orders first."),
                409,
                ct);
            return;
        }

        db.Activities.Remove(activity);
        await db.SaveChangesAsync(ct);
        await outputCache.EvictByTagAsync("activities", ct);

        await Send.OkAsync(ApiResponse<string>.Ok("Activity deleted."), ct);
    }
}
