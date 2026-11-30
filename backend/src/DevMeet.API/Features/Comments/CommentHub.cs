using System.Security.Claims;
using DevMeet.API.Features.Notifications;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Comments;

public sealed record CommentDto(
    string Id,
    string Body,
    DateTimeOffset CreatedAt,
    string UserId,
    string Username,
    string DisplayName,
    string? Image);

public sealed record CreateCommentRequest(string ActivityId, string Body);

[Authorize]
public sealed class CommentHub(
    AppDbContext db,
    INotificationService notifications) : Hub
{
    public async Task SendComment(CreateCommentRequest request)
    {
        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? Context.User?.FindFirstValue("sub");

        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(request.Body))
            return;

        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Picture })
            .FirstOrDefaultAsync();

        if (user is null) return;

        var comment = Comment.Create(request.ActivityId, userId, request.Body);
        db.Comments.Add(comment);
        await db.SaveChangesAsync();

        var dto = new CommentDto(
            comment.Id,
            comment.Body,
            comment.CreatedAt,
            user.Id,
            user.UserName,
            user.DisplayName,
            user.Picture);

        await Clients.Group(request.ActivityId).SendAsync("ReceiveComment", dto);

        var activityInfo = await db.Activities.AsNoTracking()
            .Where(a => a.Id == request.ActivityId)
            .Select(a => new
            {
                a.Id,
                a.Title,
                HostId = a.Attendees.Where(att => att.IsHost).Select(att => att.UserId).FirstOrDefault()
            })
            .FirstOrDefaultAsync();

        if (activityInfo?.HostId is not null && activityInfo.HostId != userId)
        {
            await notifications.SendAsync(
                activityInfo.HostId,
                NotificationType.NewComment,
                $"{user.DisplayName} commented on '{activityInfo.Title}'.",
                userId,
                $"/activities/{activityInfo.Id}");
        }
    }

    public override async Task OnConnectedAsync()
    {
        var httpContext = Context.GetHttpContext();
        var activityId = httpContext?.Request.Query["activityId"].ToString();

        if (string.IsNullOrWhiteSpace(activityId))
        {
            throw new HubException("No activityId supplied in query string.");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, activityId);

        var comments = await db.Comments.AsNoTracking()
            .Where(c => c.ActivityId == activityId)
            .OrderByDescending(c => c.CreatedAt)
            .ToListAsync();

        var userIds = comments.Select(c => c.UserId).Distinct().ToList();
        var users = userIds.Count == 0
            ? new Dictionary<string, (string UserName, string DisplayName, string? Picture)>()
            : await db.Users.AsNoTracking()
                .Where(u => userIds.Contains(u.Id))
                .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Picture })
                .ToDictionaryAsync(u => u.Id, u => (u.UserName, u.DisplayName, u.Picture));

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

        await Clients.Caller.SendAsync("LoadComments", dtos);
        await base.OnConnectedAsync();
    }
}
