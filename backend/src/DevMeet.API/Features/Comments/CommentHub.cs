using System.Security.Claims;
using DevMeet.API.Features.Notifications;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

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
    INotificationService notifications,
    IMemoryCache? memoryCache = null) : Hub
{
    private const string ActivityIdItemKey = "CanonicalActivityId";

    public async Task SendComment(CreateCommentRequest request)
    {
        if (request is null || string.IsNullOrWhiteSpace(request.Body))
            throw new HubException("Comment body cannot be empty.");

        var body = request.Body.Trim();
        if (body.Length > 2000)
            throw new HubException("Comment body must not exceed 2000 characters.");

        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? Context.User?.FindFirstValue("sub");

        if (string.IsNullOrWhiteSpace(userId))
            throw new HubException("Unauthorized.");

        var canonicalActivityId = Context.Items.TryGetValue(ActivityIdItemKey, out var itemVal)
            ? itemVal as string
            : null;

        if (string.IsNullOrWhiteSpace(canonicalActivityId))
            throw new HubException("Not connected to a valid activity group.");

        if (!string.IsNullOrWhiteSpace(request.ActivityId) &&
            !string.Equals(request.ActivityId, canonicalActivityId, StringComparison.Ordinal))
        {
            var matched = await db.Activities.AsNoTracking()
                .AnyAsync(a => a.Id == canonicalActivityId && (a.Id == request.ActivityId || a.Slug == request.ActivityId), Context.ConnectionAborted);
            if (!matched)
                throw new HubException("Cannot post comment to a different activity.");
        }

        if (memoryCache is not null)
        {
            var rateKey = $"comment-rate:{userId}";
            var count = memoryCache.GetOrCreate(rateKey, entry =>
            {
                entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(1);
                return 0;
            });
            if (count >= 15)
                throw new HubException("Rate limit exceeded. Please wait before posting more comments.");
            memoryCache.Set(rateKey, count + 1, TimeSpan.FromMinutes(1));
        }

        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Picture })
            .FirstOrDefaultAsync(Context.ConnectionAborted);

        if (user is null)
            throw new HubException("User profile not found.");

        var comment = Comment.Create(canonicalActivityId, userId, body);
        db.Comments.Add(comment);
        await db.SaveChangesAsync(Context.ConnectionAborted);

        var dto = new CommentDto(
            comment.Id,
            comment.Body,
            comment.CreatedAt,
            user.Id,
            user.UserName,
            user.DisplayName,
            user.Picture);

        await Clients.Group(canonicalActivityId).SendAsync("ReceiveComment", dto, Context.ConnectionAborted);

        var activityInfo = await db.Activities.AsNoTracking()
            .Where(a => a.Id == canonicalActivityId)
            .Select(a => new
            {
                a.Id,
                a.Title,
                HostId = a.Attendees.Where(att => att.IsHost).Select(att => att.UserId).FirstOrDefault()
            })
            .FirstOrDefaultAsync(Context.ConnectionAborted);

        if (activityInfo?.HostId is not null && activityInfo.HostId != userId)
        {
            await notifications.SendAsync(
                activityInfo.HostId,
                NotificationType.NewComment,
                $"{user.DisplayName} commented on '{activityInfo.Title}'.",
                userId,
                $"/activities/{activityInfo.Id}",
                Context.ConnectionAborted);
        }
    }

    public override async Task OnConnectedAsync()
    {
        var httpContext = Context.GetHttpContext();
        var rawActivityId = httpContext?.Request.Query["activityId"].ToString();

        if (string.IsNullOrWhiteSpace(rawActivityId))
        {
            throw new HubException("No activityId supplied in query string.");
        }

        var canonicalActivityId = await db.Activities.AsNoTracking()
            .Where(a => a.Id == rawActivityId || a.Slug == rawActivityId)
            .Select(a => a.Id)
            .FirstOrDefaultAsync(Context.ConnectionAborted);

        if (string.IsNullOrWhiteSpace(canonicalActivityId))
        {
            throw new HubException("Activity not found.");
        }

        Context.Items[ActivityIdItemKey] = canonicalActivityId;
        await Groups.AddToGroupAsync(Context.ConnectionId, canonicalActivityId, Context.ConnectionAborted);

        var comments = await db.Comments.AsNoTracking()
            .Where(c => c.ActivityId == canonicalActivityId)
            .OrderByDescending(c => c.CreatedAt)
            .Take(50)
            .ToListAsync(Context.ConnectionAborted);

        var userIds = comments.Select(c => c.UserId).Distinct().ToList();
        var users = userIds.Count == 0
            ? new Dictionary<string, (string UserName, string DisplayName, string? Picture)>()
            : await db.Users.AsNoTracking()
                .Where(u => userIds.Contains(u.Id))
                .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Picture })
                .ToDictionaryAsync(u => u.Id, u => (u.UserName, u.DisplayName, u.Picture), Context.ConnectionAborted);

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

        await Clients.Caller.SendAsync("LoadComments", dtos, Context.ConnectionAborted);
        await base.OnConnectedAsync();
    }
}
