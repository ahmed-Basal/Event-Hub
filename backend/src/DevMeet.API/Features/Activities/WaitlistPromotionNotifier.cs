using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities;

public interface IWaitlistPromotionNotifier
{
    Task NotifyPromotedUserAsync(
        string activityId,
        string activityTitle,
        string promotedUserId,
        CancellationToken ct = default);
}

public sealed class WaitlistPromotionNotifier(
    AppDbContext db,
    INotificationService notifications,
    IEmailDispatcher emailDispatcher) : IWaitlistPromotionNotifier
{
    public async Task NotifyPromotedUserAsync(
        string activityId,
        string activityTitle,
        string promotedUserId,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(promotedUserId))
            return;

        await notifications.SendAsync(
            promotedUserId,
            NotificationType.WaitlistPromoted,
            $"A spot opened up! You have been promoted from the waitlist to attendee for '{activityTitle}'.",
            targetUrl: $"/activities/{activityId}",
            ct: ct);

        var promotedUser = await db.Users.AsNoTracking()
            .Where(u => u.Id == promotedUserId)
            .Select(u => new { u.Email, u.DisplayName })
            .FirstOrDefaultAsync(ct);

        if (!string.IsNullOrWhiteSpace(promotedUser?.Email))
        {
            var safeName = WebUtility.HtmlEncode(promotedUser.DisplayName);
            var safeTitle = WebUtility.HtmlEncode(activityTitle);
            var html = $"""
                <div style="font-family:Inter,sans-serif;background:#0A0E1A;color:#FFFFFF;padding:32px;border-radius:16px;">
                    <h2 style="color:#10B981;">You're off the waitlist!</h2>
                    <p style="color:#94A3B8;">Hi {safeName}, a seat just opened up for <strong>{safeTitle}</strong> and your attendance is now confirmed.</p>
                </div>
                """;
            emailDispatcher.EnqueueEmail(promotedUser.Email, $"Spot confirmed: {activityTitle}", html);
        }
    }
}
