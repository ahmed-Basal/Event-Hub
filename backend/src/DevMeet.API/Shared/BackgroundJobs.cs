using System.Linq.Expressions;
using Hangfire;

namespace DevMeet.API.Shared;

public interface IBackgroundJobScheduler
{
    string Enqueue<TJob>(Expression<Func<TJob, Task>> methodCall);
    string Schedule<TJob>(Expression<Func<TJob, Task>> methodCall, TimeSpan delay);
}

public interface IRecurringJobRegistrar
{
    void Register(IRecurringJobManager recurringJobManager);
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
