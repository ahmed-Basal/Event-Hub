using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Profiles.Queries;

public sealed class GetProfileRequest
{
    public string Username { get; init; } = string.Empty;
}

public sealed class GetProfileEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : Endpoint<GetProfileRequest, ApiResponse<UserProfileDto>>
{
    public override void Configure()
    {
        Get("/api/profiles/{username}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetProfileRequest req, CancellationToken ct)
    {
        var normalized = req.Username.Trim().ToLower();
        var user = await db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.UserName.ToLower() == normalized, ct);

        if (user is null)
        {
            await Send.ResponseAsync(ApiResponse<UserProfileDto>.Fail(HttpStatusCode.NotFound, "Profile not found."), 404, ct);
            return;
        }

        var photos = await db.Photos.AsNoTracking()
            .Where(p => p.UserId == user.Id)
            .Select(p => new PhotoDto(p.Id, p.Url, p.IsMain))
            .ToListAsync(ct);

        var followersCount = await db.UserFollowings.AsNoTracking().CountAsync(f => f.TargetId == user.Id, ct);
        var followingCount = await db.UserFollowings.AsNoTracking().CountAsync(f => f.ObserverId == user.Id, ct);
        var currentUserId = currentUser.UserIdOrNull;
        var isFollowing = !string.IsNullOrWhiteSpace(currentUserId)
            && await db.UserFollowings.AsNoTracking()
                .AnyAsync(f => f.ObserverId == currentUserId && f.TargetId == user.Id, ct);

        var dto = new UserProfileDto(
            user.Id,
            user.UserName,
            user.DisplayName,
            user.Bio,
            user.Picture,
            isFollowing,
            followersCount,
            followingCount,
            photos);

        await Send.OkAsync(ApiResponse<UserProfileDto>.Ok(dto), ct);
    }
}
