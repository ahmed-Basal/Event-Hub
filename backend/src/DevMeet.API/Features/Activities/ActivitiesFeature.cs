using DevMeet.API.Shared;

namespace DevMeet.API.Features.Activities;

public sealed class ActivitiesFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<IWaitlistPromotionNotifier, WaitlistPromotionNotifier>();
        services.AddScoped<SendUpcomingActivityRemindersJob>();
    }
}
