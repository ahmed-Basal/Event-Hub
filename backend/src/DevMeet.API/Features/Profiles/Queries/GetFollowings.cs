using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Profiles.Queries;

public sealed class GetFollowingsRequest
{
    public string Username { get; init; } = string.Empty;
    [QueryParam] public string Predicate { get; init; } = "followers";
}

public sealed class GetFollowingsEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : Endpoint<GetFollowingsRequest, ApiResponse<List<FollowerProfileDto>>>
{
    public override void Configure()
    {
        Get("/api/profiles/{username}/follow-list");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetFollowingsRequest req, CancellationToken ct)
    {
        var normalized = req.Username.Trim().ToLower();
        var userId = await db.Users.AsNoTracking()
            .Where(u => u.UserName.ToLower() == normalized)
            .Select(u => u.Id)
            .FirstOrDefaultAsync(ct);

        if (userId is null)
        {
            await Send.ResponseAsync(ApiResponse<List<FollowerProfileDto>>.Fail(HttpStatusCode.NotFound, "Profile not found."), 404, ct);
            return;
        }

        var isFollowingPredicate =
            req.Predicate.Equals("following", StringComparison.OrdinalIgnoreCase) ||
            req.Predicate.Equals("followings", StringComparison.OrdinalIgnoreCase);

        var targetIds = isFollowingPredicate
            ? await db.UserFollowings.AsNoTracking()
                .Where(f => f.ObserverId == userId)
                .Select(f => f.TargetId)
                .ToListAsync(ct)
            : await db.UserFollowings.AsNoTracking()
                .Where(f => f.TargetId == userId)
                .Select(f => f.ObserverId)
                .ToListAsync(ct);

        if (targetIds.Count == 0)
        {
            await Send.OkAsync(ApiResponse<List<FollowerProfileDto>>.Ok([]), ct);
            return;
        }

        var users = await db.Users.AsNoTracking()
            .Where(u => targetIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, ct);

        var followers = await db.UserFollowings.AsNoTracking()
            .Where(f => targetIds.Contains(f.TargetId))
            .GroupBy(f => f.TargetId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

        var following = await db.UserFollowings.AsNoTracking()
            .Where(f => targetIds.Contains(f.ObserverId))
            .GroupBy(f => f.ObserverId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

        var currentUserId = currentUser.UserIdOrNull;
        HashSet<string> followedByMe = [];
        if (!string.IsNullOrWhiteSpace(currentUserId))
        {
            followedByMe = (await db.UserFollowings.AsNoTracking()
                .Where(f => f.ObserverId == currentUserId && targetIds.Contains(f.TargetId))
                .Select(f => f.TargetId)
                .ToListAsync(ct)).ToHashSet();
        }

        var result = targetIds
            .Where(users.ContainsKey)
            .Select(id =>
            {
                var u = users[id];
                return new FollowerProfileDto(
                    u.Id,
                    u.UserName,
                    u.DisplayName,
                    u.Bio,
                    u.Picture,
                    followers.GetValueOrDefault(id, 0),
                    following.GetValueOrDefault(id, 0),
                    followedByMe.Contains(id));
            })
            .ToList();

        await Send.OkAsync(ApiResponse<List<FollowerProfileDto>>.Ok(result), ct);
    }
}
