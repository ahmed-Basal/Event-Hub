using DevMeet.API.Shared;
using Hangfire;

namespace DevMeet.API.Features.Activities;

public sealed class ActivitiesFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<IWaitlistPromotionNotifier, WaitlistPromotionNotifier>();
        services.AddScoped<SendUpcomingActivityRemindersJob>();
        services.AddSingleton<IRecurringJobRegistrar, ActivitiesRecurringJobRegistrar>();
    }
}

internal sealed class ActivitiesRecurringJobRegistrar : IRecurringJobRegistrar
{
    public void Register(IRecurringJobManager recurringJobManager)
    {
        recurringJobManager.AddOrUpdate<SendUpcomingActivityRemindersJob>(
            recurringJobId: "activities-upcoming-reminders",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "0 * * * *");
    }
}
