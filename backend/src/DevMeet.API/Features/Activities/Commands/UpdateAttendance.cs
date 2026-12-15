using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Outbox;
using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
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
    IOutboxStager outboxStager,
    IOutboxProcessor outboxProcessor,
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

            if (db.Database.IsNpgsql() || db.Database.IsSqlServer())
            {
                await db.Database.AcquireActivityLockAsync(activity.Id, ct);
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

            switch (outcome.Action)
            {
                case AttendanceToggleAction.HostCancelled:
                case AttendanceToggleAction.HostReactivated:
                    outboxStager.Stage(
                        OutboxEventTypes.ActivityStatusChanged,
                        new ActivityStatusChangedOutboxPayload(
                            activity.Id,
                            activity.Title,
                            activity.IsCancelled,
                            userId,
                            activity.Attendees.Select(a => a.UserId).ToList()));
                    break;
                case AttendanceToggleAction.AttendeeJoined when outcome.HostUserId is not null && outcome.HostUserId != userId:
                    outboxStager.Stage(
                        OutboxEventTypes.AttendanceChanged,
                        new AttendanceChangedOutboxPayload(
                            activity.Id,
                            activity.Title,
                            outcome.HostUserId,
                            userId,
                            Joined: true));
                    break;
                case AttendanceToggleAction.AttendeeLeft when outcome.HostUserId is not null && outcome.HostUserId != userId:
                    outboxStager.Stage(
                        OutboxEventTypes.AttendanceChanged,
                        new AttendanceChangedOutboxPayload(
                            activity.Id,
                            activity.Title,
                            outcome.HostUserId,
                            userId,
                            Joined: false));
                    break;
            }

            if (!string.IsNullOrWhiteSpace(outcome.PromotedUserId))
            {
                outboxStager.Stage(
                    OutboxEventTypes.WaitlistPromoted,
                    new WaitlistPromotedOutboxPayload(
                        activity.Id,
                        activity.Title,
                        outcome.PromotedUserId));
            }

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

        await outboxProcessor.TryDispatchNowAsync(ct);

        await outputCache.EvictByTagAsync("activities", ct);
        await Send.OkAsync(ApiResponse<string>.Ok(outcome.Message), ct);
    }
}
