using System.Net;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Payments;

public static class TicketFulfillment
{
    public static async Task<Activity?> ApplyPaidOrderToActivityAsync(
        AppDbContext db,
        TicketOrder order,
        CancellationToken ct)
    {
        var activity = await db.Activities
            .Include(a => a.Attendees)
            .Include(a => a.Waitlist)
            .FirstOrDefaultAsync(a => a.Id == order.ActivityId, ct);

        if (activity is null)
            return null;

        activity.LeaveWaitlist(order.UserId);
        if (activity.Attendees.All(a => a.UserId != order.UserId))
        {
            activity.AddAttendee(order.UserId, isHost: false);
        }

        return activity;
    }

    public static async Task<(Activity? Activity, string? PromotedUserId)> ApplyRefundedOrderToActivityAsync(
        AppDbContext db,
        TicketOrder order,
        CancellationToken ct)
    {
        var activity = await db.Activities
            .Include(a => a.Attendees)
            .Include(a => a.Waitlist)
            .FirstOrDefaultAsync(a => a.Id == order.ActivityId, ct);

        if (activity is null)
            return (null, null);

        activity.RemoveAttendee(order.UserId);
        var promotedUserId = activity.PopNextWaitlistedUser();
        return (activity, promotedUserId);
    }

    public static async Task SendPaidOrderSideEffectsAsync(
        AppDbContext db,
        TicketOrder order,
        Activity? activity,
        INotificationService notifications,
        IEmailDispatcher emailDispatcher,
        CancellationToken ct)
    {
        await notifications.SendAsync(
            order.UserId,
            NotificationType.TicketPurchased,
            $"Your ticket payment succeeded! Check-in code: {order.CheckInCode}",
            targetUrl: $"/activities/{order.ActivityId}",
            ct: ct);

        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == order.UserId)
            .Select(u => new { u.Email, u.DisplayName })
            .FirstOrDefaultAsync(ct);

        if (!string.IsNullOrWhiteSpace(user?.Email))
        {
            var title = activity?.Title ?? "DevMeet Event";
            var safeName = WebUtility.HtmlEncode(user.DisplayName);
            var safeTitle = WebUtility.HtmlEncode(title);
            var safeCode = WebUtility.HtmlEncode(order.CheckInCode ?? string.Empty);
            var html = $"""
                <div style="font-family:Inter,sans-serif;background:#0A0E1A;color:#FFFFFF;padding:32px;border-radius:16px;">
                    <h2 style="color:#6366F1;">Your Ticket is Confirmed!</h2>
                    <p style="color:#94A3B8;">Hi {safeName}, thank you for registering for <strong>{safeTitle}</strong>.</p>
                    <p style="color:#E2E8F0;font-size:18px;">Check-in / QR Code: <strong style="color:#10B981;">{safeCode}</strong></p>
                    <p style="color:#94A3B8;">Present this code to the event organizer at the venue.</p>
                </div>
                """;
            emailDispatcher.EnqueueEmail(user.Email, $"Ticket Confirmed: {title} ({order.CheckInCode})", html);
        }
    }

    public static async Task SendRefundedOrderSideEffectsAsync(
        TicketOrder order,
        Activity? activity,
        string? promotedUserId,
        INotificationService notifications,
        IWaitlistPromotionNotifier waitlistNotifier,
        CancellationToken ct)
    {
        await notifications.SendAsync(
            order.UserId,
            NotificationType.TicketRefunded,
            $"Your ticket order for '{activity?.Title ?? "DevMeet Event"}' has been refunded.",
            targetUrl: $"/activities/{order.ActivityId}",
            ct: ct);

        if (!string.IsNullOrWhiteSpace(promotedUserId) && activity is not null)
        {
            await waitlistNotifier.NotifyPromotedUserAsync(activity.Id, activity.Title, promotedUserId, ct);
        }
    }
}
