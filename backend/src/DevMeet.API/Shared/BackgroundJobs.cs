using System.Linq.Expressions;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Features.Payments;
using Hangfire;

namespace DevMeet.API.Shared;

public interface IBackgroundJobScheduler
{
    string Enqueue<TJob>(Expression<Func<TJob, Task>> methodCall);
    string Schedule<TJob>(Expression<Func<TJob, Task>> methodCall, TimeSpan delay);
}

public sealed class NoOpBackgroundJobScheduler(ILogger<NoOpBackgroundJobScheduler> logger) : IBackgroundJobScheduler
{
    public string Enqueue<TJob>(Expression<Func<TJob, Task>> methodCall)
    {
        logger.LogDebug("Hangfire disabled; skipping background enqueue for {JobType}.", typeof(TJob).Name);
        return string.Empty;
    }

    public string Schedule<TJob>(Expression<Func<TJob, Task>> methodCall, TimeSpan delay)
    {
        logger.LogDebug("Hangfire disabled; skipping scheduled background job for {JobType} (delay {Delay}).", typeof(TJob).Name, delay);
        return string.Empty;
    }
}

public static class RecurringJobSetup
{
    public static void RegisterAll(IRecurringJobManager recurringJobManager)
    {
        recurringJobManager.AddOrUpdate<SendUpcomingActivityRemindersJob>(
            recurringJobId: "activities-upcoming-reminders",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "0 * * * *");

        recurringJobManager.AddOrUpdate<ExpireStalePendingOrdersJob>(
            recurringJobId: "payments-expire-stale-orders",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "*/15 * * * *");

        recurringJobManager.AddOrUpdate<CleanupPaymentRecordsJob>(
            recurringJobId: "payments-cleanup-records",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "0 */6 * * *");

        recurringJobManager.AddOrUpdate<CleanupOldNotificationsJob>(
            recurringJobId: "notifications-cleanup-old-read",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "0 4 * * *");
    }
}
