using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace DevMeet.API.Features.Profiles.Commands;

public sealed class FollowToggleRequest
{
    public string Username { get; init; } = string.Empty;
}

public sealed class FollowToggleEndpoint(
    AppDbContext db,
    ICurrentUser currentUser,
    INotificationService notifications)
    : Endpoint<FollowToggleRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Post("/api/profiles/{username}/follow");
    }

    public override async Task HandleAsync(FollowToggleRequest req, CancellationToken ct)
    {
        var observerId = currentUser.UserId;
        var normalized = req.Username.Trim().ToLower();

        var target = await db.Users.AsNoTracking()
            .Where(u => u.UserName.ToLower() == normalized)
            .Select(u => new { u.Id, u.UserName })
            .FirstOrDefaultAsync(ct);

        if (target is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Target user not found."), 404, ct);
            return;
        }

        if (target.Id == observerId)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.BadRequest, "You cannot follow yourself."), 400, ct);
            return;
        }

        var existing = await db.UserFollowings
            .FirstOrDefaultAsync(f => f.ObserverId == observerId && f.TargetId == target.Id, ct);

        if (existing is not null)
        {
            db.UserFollowings.Remove(existing);
            await db.SaveChangesAsync(ct);
            await Send.OkAsync(ApiResponse<string>.Ok("Unfollowed."), ct);
            return;
        }

        db.UserFollowings.Add(UserFollowing.Create(observerId, target.Id));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is PostgresException { SqlState: "23505" } ||
            ex.InnerException is SqlException { Number: 2601 or 2627 })
        {
            await Send.OkAsync(ApiResponse<string>.Ok("Followed."), ct);
            return;
        }

        var observer = await db.Users.AsNoTracking()
            .Where(u => u.Id == observerId)
            .Select(u => new { u.DisplayName, u.UserName })
            .FirstOrDefaultAsync(ct);

        await notifications.SendAsync(
            target.Id,
            NotificationType.NewFollower,
            $"{observer?.DisplayName ?? "Someone"} started following you.",
            observerId,
            string.IsNullOrWhiteSpace(observer?.UserName) ? null : $"/profiles/{observer.UserName}",
            ct);

        await Send.OkAsync(ApiResponse<string>.Ok("Followed."), ct);
    }
}
