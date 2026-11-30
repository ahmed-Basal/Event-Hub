using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Notifications.Commands;

public sealed class MarkAllNotificationsReadEndpoint(AppDbContext db, ICurrentUser currentUser)
    : EndpointWithoutRequest<ApiResponse<int>>
{
    public override void Configure()
    {
        Post("/api/notifications/read-all");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var updatedCount = await db.Notifications
            .Where(n => n.RecipientId == currentUser.UserId && !n.IsRead)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true), ct);

        await Send.OkAsync(ApiResponse<int>.Ok(updatedCount, "All notifications marked as read."), ct);
    }
}
