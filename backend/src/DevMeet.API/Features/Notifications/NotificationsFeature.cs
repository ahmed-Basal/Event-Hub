using DevMeet.API.Shared;

namespace DevMeet.API.Features.Notifications;

public sealed class NotificationsFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton<SseNotificationBroker>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<CleanupOldNotificationsJob>();
    }
}
