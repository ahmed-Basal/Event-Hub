using System.Net;
using DevMeet.API.Features.Audit;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Commands;

public sealed class ToggleCancelActivityRequest
{
    public string Id { get; init; } = string.Empty;
}

public sealed class ToggleCancelActivityEndpoint(
    AppDbContext db,
    ICurrentUser currentUser,
    INotificationService notifications,
    IAuditLogger auditLogger,
    IOutputCacheStore outputCache)
    : Endpoint<ToggleCancelActivityRequest>
{
    public override void Configure()
    {
        Post("/api/admin/activities/{id}/toggle-cancel");
        Roles(AppRoles.Admin);
    }

    public override async Task HandleAsync(ToggleCancelActivityRequest req, CancellationToken ct)
    {
        var activity = await db.Activities.Include(a => a.Attendees)
            .FirstOrDefaultAsync(a => a.Id == req.Id || a.Slug == req.Id, ct);

        if (activity is null)
        {
            await Send.ResponseAsync(ApiResponse<bool>.Fail(HttpStatusCode.NotFound, "Activity not found."), 404, ct);
            return;
        }

        if (activity.IsCancelled) activity.Reactivate();
        else activity.Cancel();

        await db.SaveChangesAsync(ct);

        var recipientIds = activity.Attendees.Select(a => a.UserId).ToList();
        var notificationType = activity.IsCancelled ? NotificationType.ActivityCancelled : NotificationType.ActivityReactivated;
        var notificationMessage = activity.IsCancelled
            ? $"Activity '{activity.Title}' has been cancelled."
            : $"Activity '{activity.Title}' has been reactivated.";

        await notifications.SendToManyAsync(
            recipientIds,
            notificationType,
            notificationMessage,
            currentUser.UserId,
            $"/activities/{activity.Id}",
            ct);

        await auditLogger.LogAsync(
            activity.IsCancelled ? "ActivityCancelled" : "ActivityReactivated",
            "Activity",
            activity.Id,
            new { activity.Title, activity.IsCancelled },
            ct);

        await outputCache.EvictByTagAsync("activities", ct);
        await Send.OkAsync(new { succeeded = true, isCancelled = activity.IsCancelled }, ct);
    }
}
