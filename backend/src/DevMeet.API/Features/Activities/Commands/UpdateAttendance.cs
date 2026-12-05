using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Commands;

public sealed class UpdateAttendanceRequest
{
    public string Id { get; init; } = string.Empty;
}

public sealed class UpdateAttendanceEndpoint(
    AppDbContext db,
    ICurrentUser currentUser,
    INotificationService notifications,
    IWaitlistPromotionNotifier waitlistNotifier,
    IOutputCacheStore outputCache)
    : Endpoint<UpdateAttendanceRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Post("/api/activities/{id}/attend");
    }

    public override async Task HandleAsync(UpdateAttendanceRequest req, CancellationToken ct)
    {
        var userId = currentUser.UserId;

        Activity? activity = null;
        AttendanceToggleResult? outcome = null;
        bool notFound = false;
        bool concurrencyConflict = false;

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            activity = null;
            outcome = null;
            notFound = false;
            concurrencyConflict = false;

            await using var tx = db.Database.IsRelational()
                ? await db.Database.BeginTransactionAsync(ct)
                : null;

            activity = await db.Activities
                .Include(a => a.Attendees)
                .Include(a => a.Waitlist)
                .FirstOrDefaultAsync(a => a.Id == req.Id || a.Slug == req.Id, ct);

            if (activity is null)
            {
                notFound = true;
                return;
            }

            if (db.Database.IsNpgsql())
            {
                await db.Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT pg_advisory_xact_lock(hashtext({activity.Id}))", ct);
            }
            else if (db.Database.IsSqlServer())
            {
                var lockKey = $"activity:{activity.Id}";
                await db.Database.ExecuteSqlInterpolatedAsync(
                    $"EXEC sp_getapplock @Resource = {lockKey}, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000", ct);
            }

            if (db.Database.IsNpgsql() || db.Database.IsSqlServer())
            {
                db.ChangeTracker.Clear();
                activity = await db.Activities
                    .Include(a => a.Attendees)
                    .Include(a => a.Waitlist)
                    .FirstOrDefaultAsync(a => a.Id == activity.Id, ct);

                if (activity is null)
                {
                    notFound = true;
                    return;
                }
            }

            outcome = activity.ToggleAttendance(userId);
            if (outcome.Action == AttendanceToggleAction.Rejected)
                return;

            try
            {
                await db.SaveChangesAsync(ct);
                if (tx is not null)
                    await tx.CommitAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                concurrencyConflict = true;
            }
        });

        if (notFound || activity is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Activity not found."), 404, ct);
            return;
        }

        if (concurrencyConflict)
        {
            await Send.ResponseAsync(
                ApiResponse<string>.Fail(HttpStatusCode.Conflict, "Activity capacity changed concurrently. Please try again."),
                409,
                ct);
            return;
        }

        if (outcome!.Action == AttendanceToggleAction.Rejected)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.BadRequest, outcome.Message), 400, ct);
            return;
        }

        var targetUrl = $"/activities/{activity.Id}";

        switch (outcome.Action)
        {
            case AttendanceToggleAction.HostCancelled:
            case AttendanceToggleAction.HostReactivated:
            {
                var recipients = activity.Attendees.Select(a => a.UserId).ToList();
                var type = activity.IsCancelled ? NotificationType.ActivityCancelled : NotificationType.ActivityReactivated;
                var text = activity.IsCancelled
                    ? $"Activity '{activity.Title}' has been cancelled."
                    : $"Activity '{activity.Title}' has been reactivated.";
                await notifications.SendToManyAsync(recipients, type, text, userId, targetUrl, ct);
                break;
            }
            case AttendanceToggleAction.AttendeeJoined when outcome.HostUserId is not null && outcome.HostUserId != userId:
                await notifications.SendAsync(
                    outcome.HostUserId,
                    NotificationType.ActivityJoined,
                    $"Someone joined your activity '{activity.Title}'.",
                    userId,
                    targetUrl,
                    ct);
                break;
            case AttendanceToggleAction.AttendeeLeft when outcome.HostUserId is not null && outcome.HostUserId != userId:
                await notifications.SendAsync(
                    outcome.HostUserId,
                    NotificationType.ActivityLeft,
                    $"An attendee left '{activity.Title}'.",
                    userId,
                    targetUrl,
                    ct);
                break;
        }

        if (!string.IsNullOrWhiteSpace(outcome.PromotedUserId))
        {
            await waitlistNotifier.NotifyPromotedUserAsync(activity.Id, activity.Title, outcome.PromotedUserId, ct);
        }

        await outputCache.EvictByTagAsync("activities", ct);
        await Send.OkAsync(ApiResponse<string>.Ok(outcome.Message), ct);
    }
}
