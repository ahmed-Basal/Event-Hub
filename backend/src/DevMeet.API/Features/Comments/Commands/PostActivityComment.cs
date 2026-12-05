using System.Net;
using DevMeet.API;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Comments.Commands;

public sealed class PostActivityCommentRequest
{
    public string ActivityId { get; init; } = string.Empty;
    public string Body { get; init; } = string.Empty;
}

public sealed class PostActivityCommentEndpoint(
    AppDbContext db,
    ICurrentUser currentUser,
    IHubContext<CommentHub> hubContext,
    INotificationService notifications)
    : Endpoint<PostActivityCommentRequest, ApiResponse<CommentDto>>
{
    public override void Configure()
    {
        Post("/api/comments/{activityId}");
    }

    public override async Task HandleAsync(PostActivityCommentRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Body))
        {
            await Send.ResponseAsync(
                ApiResponse<CommentDto>.Fail(HttpStatusCode.BadRequest, "Comment body cannot be empty."),
                400,
                ct);
            return;
        }

        var trimmedBody = req.Body.Trim();
        if (trimmedBody.Length > 2000)
        {
            await Send.ResponseAsync(
                ApiResponse<CommentDto>.Fail(HttpStatusCode.BadRequest, "Comment body must not exceed 2000 characters."),
                400,
                ct);
            return;
        }

        var activityInfo = await db.Activities.AsNoTracking()
            .Where(a => a.Id == req.ActivityId || a.Slug == req.ActivityId)
            .Select(a => new
            {
                a.Id,
                a.Title,
                HostId = a.Attendees.Where(att => att.IsHost).Select(att => att.UserId).FirstOrDefault()
            })
            .FirstOrDefaultAsync(ct);

        if (activityInfo is null)
        {
            await Send.ResponseAsync(
                ApiResponse<CommentDto>.Fail(HttpStatusCode.NotFound, "Activity not found."),
                404,
                ct);
            return;
        }

        var userId = currentUser.UserId;
        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Picture })
            .FirstOrDefaultAsync(ct);

        if (user is null)
        {
            await Send.ResponseAsync(
                ApiResponse<CommentDto>.Fail(HttpStatusCode.Unauthorized, "User profile not found."),
                401,
                ct);
            return;
        }

        var comment = Comment.Create(activityInfo.Id, user.Id, trimmedBody);
        db.Comments.Add(comment);
        await db.SaveChangesAsync(ct);

        var dto = new CommentDto(
            comment.Id,
            comment.Body,
            comment.CreatedAt,
            user.Id,
            user.UserName,
            user.DisplayName,
            user.Picture);

        try
        {
            await hubContext.Clients.Group(activityInfo.Id).SendAsync("ReceiveComment", dto, ct);
        }
        catch
        {
            // Ignore SignalR broadcast errors when running in stateless/serverless mode
        }

        if (activityInfo.HostId is not null && activityInfo.HostId != user.Id)
        {
            await notifications.SendAsync(
                activityInfo.HostId,
                NotificationType.NewComment,
                $"{user.DisplayName} commented on '{activityInfo.Title}'.",
                user.Id,
                $"/activities/{activityInfo.Id}",
                ct);
        }

        await Send.OkAsync(ApiResponse<CommentDto>.Ok(dto), ct);
    }
}
