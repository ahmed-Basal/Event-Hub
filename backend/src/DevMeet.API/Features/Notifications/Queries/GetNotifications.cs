using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Notifications.Queries;

public sealed class GetNotificationsRequest
{
    [QueryParam] public int Take { get; init; } = 30;
}

public sealed record NotificationsEnvelopeDto(int UnreadCount, List<NotificationDto> Items);

public sealed class GetNotificationsEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : Endpoint<GetNotificationsRequest, ApiResponse<NotificationsEnvelopeDto>>
{
    public override void Configure()
    {
        Get("/api/notifications");
    }

    public override async Task HandleAsync(GetNotificationsRequest req, CancellationToken ct)
    {
        var userId = currentUser.UserId;
        var take = Math.Clamp(req.Take, 1, 100);

        var unreadCount = await db.Notifications.AsNoTracking()
            .CountAsync(n => n.RecipientId == userId && !n.IsRead, ct);

        var items = await db.Notifications.AsNoTracking()
            .Where(n => n.RecipientId == userId)
            .OrderByDescending(n => n.CreatedAt)
            .Take(take)
            .ToListAsync(ct);

        var actorIds = items.Where(n => n.ActorId != null).Select(n => n.ActorId!).Distinct().ToList();
        var actors = actorIds.Count == 0
            ? new Dictionary<string, (string UserName, string DisplayName, string? Picture)>()
            : await db.Users.AsNoTracking()
                .Where(u => actorIds.Contains(u.Id))
                .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Picture })
                .ToDictionaryAsync(u => u.Id, u => (u.UserName, u.DisplayName, u.Picture), ct);

        var dtos = items.Select(n =>
        {
            (string UserName, string DisplayName, string? Picture) actor = default;
            var hasActor = n.ActorId is not null && actors.TryGetValue(n.ActorId, out actor);
            return new NotificationDto(
                n.Id,
                n.Type.ToString(),
                n.Message,
                n.TargetUrl,
                n.IsRead,
                n.CreatedAt,
                hasActor ? actor.UserName : null,
                hasActor ? actor.DisplayName : null,
                hasActor ? actor.Picture : null);
        }).ToList();

        await Send.OkAsync(ApiResponse<NotificationsEnvelopeDto>.Ok(new NotificationsEnvelopeDto(unreadCount, dtos)), ct);
    }
}
