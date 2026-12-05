using DevMeet.API.Features.Notifications;
using Hangfire;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities;

[Queue("default")]
[AutomaticRetry(Attempts = 2)]
[DisableConcurrentExecution(timeoutInSeconds: 300)]
public sealed class SendUpcomingActivityRemindersJob(
    AppDbContext db,
    INotificationService notifications,
    ILogger<SendUpcomingActivityRemindersJob> logger)
{
    public async Task ExecuteAsync(CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var windowEnd = now.AddHours(24);

        var upcomingActivities = await db.Activities.AsNoTracking()
            .Where(a => !a.IsCancelled && a.ReminderSentAtUtc == null && a.Date > now && a.Date <= windowEnd)
            .OrderBy(a => a.Date)
            .Take(50)
            .Select(a => new
            {
                a.Id,
                a.Title,
                a.Venue,
                a.City,
                RecipientIds = a.Attendees.Select(att => att.UserId).Distinct().ToList()
            })
            .ToListAsync(ct);

        if (upcomingActivities.Count == 0) return;

        var sentCount = 0;
        foreach (var activity in upcomingActivities)
        {
            var claimed = await db.Activities
                .Where(a => a.Id == activity.Id && a.ReminderSentAtUtc == null)
                .ExecuteUpdateAsync(s => s.SetProperty(a => a.ReminderSentAtUtc, now), ct);

            if (claimed == 0) continue;

            if (activity.RecipientIds.Count > 0)
            {
                await notifications.SendToManyAsync(
                    activity.RecipientIds,
                    NotificationType.ActivityReminder,
                    $"Reminder: '{activity.Title}' starts in less than 24 hours at {activity.Venue}, {activity.City}.",
                    targetUrl: $"/activities/{activity.Id}",
                    ct: ct);
            }

            sentCount++;
        }

        if (sentCount > 0)
        {
            logger.LogInformation("Sent idempotent upcoming activity reminders for {Count} activities.", sentCount);
        }
    }
}
