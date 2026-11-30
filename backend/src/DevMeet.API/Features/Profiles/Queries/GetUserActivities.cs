using System.Net;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Profiles.Queries;

public sealed class GetUserActivitiesRequest
{
    public string Username { get; init; } = string.Empty;
    [QueryParam] public string Predicate { get; init; } = "future";
}

public sealed class GetUserActivitiesEndpoint(AppDbContext db)
    : Endpoint<GetUserActivitiesRequest, ApiResponse<List<UserActivityItemDto>>>
{
    public override void Configure()
    {
        Get("/api/profiles/{username}/activities");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetUserActivitiesRequest req, CancellationToken ct)
    {
        var normalized = req.Username.Trim().ToLower();
        var userId = await db.Users.AsNoTracking()
            .Where(u => u.UserName.ToLower() == normalized)
            .Select(u => u.Id)
            .FirstOrDefaultAsync(ct);

        if (userId is null)
        {
            await Send.ResponseAsync(ApiResponse<List<UserActivityItemDto>>.Fail(HttpStatusCode.NotFound, "Profile not found."), 404, ct);
            return;
        }

        var now = DateTimeOffset.UtcNow;
        var query = db.ActivityAttendees.AsNoTracking()
            .Where(aa => aa.UserId == userId);

        query = req.Predicate.ToLowerInvariant() switch
        {
            "past" => query.Where(aa => aa.Activity.Date < now),
            "hosting" => query.Where(aa => aa.IsHost),
            _ => query.Where(aa => aa.Activity.Date >= now)
        };

        var items = await query
            .OrderBy(aa => aa.Activity.Date)
            .Select(aa => new UserActivityItemDto(aa.Activity.Id, aa.Activity.Title, aa.Activity.Category, aa.Activity.Date))
            .ToListAsync(ct);

        await Send.OkAsync(ApiResponse<List<UserActivityItemDto>>.Ok(items), ct);
    }
}
