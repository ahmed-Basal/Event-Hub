using System.Net;
using DevMeet.API;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Comments.Queries;

public sealed class GetActivityCommentsRequest
{
    public string ActivityId { get; init; } = string.Empty;
}

public sealed class GetActivityCommentsEndpoint(AppDbContext db)
    : Endpoint<GetActivityCommentsRequest, ApiResponse<List<CommentDto>>>
{
    public override void Configure()
    {
        Get("/api/comments/{activityId}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetActivityCommentsRequest req, CancellationToken ct)
    {
        var canonicalActivityId = await db.Activities.AsNoTracking()
            .Where(a => a.Id == req.ActivityId || a.Slug == req.ActivityId)
            .Select(a => a.Id)
            .FirstOrDefaultAsync(ct);

        if (string.IsNullOrWhiteSpace(canonicalActivityId))
        {
            await Send.ResponseAsync(
                ApiResponse<List<CommentDto>>.Fail(HttpStatusCode.NotFound, "Activity not found."),
                404,
                ct);
            return;
        }

        var comments = await db.Comments.AsNoTracking()
            .Where(c => c.ActivityId == canonicalActivityId)
            .OrderByDescending(c => c.CreatedAt)
            .Take(50)
            .ToListAsync(ct);

        var userIds = comments.Select(c => c.UserId).Distinct().ToList();
        var users = userIds.Count == 0
            ? new Dictionary<string, (string UserName, string DisplayName, string? Picture)>()
            : await db.Users.AsNoTracking()
                .Where(u => userIds.Contains(u.Id))
                .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Picture })
                .ToDictionaryAsync(u => u.Id, u => (u.UserName, u.DisplayName, u.Picture), ct);

        var dtos = comments.Select(c =>
        {
            users.TryGetValue(c.UserId, out var u);
            return new CommentDto(
                c.Id,
                c.Body,
                c.CreatedAt,
                c.UserId,
                u.UserName ?? string.Empty,
                u.DisplayName ?? "User",
                u.Picture);
        }).ToList();

        await Send.OkAsync(ApiResponse<List<CommentDto>>.Ok(dtos), ct);
    }
}
