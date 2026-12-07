using DevMeet.API.Shared;
using Hangfire;

namespace DevMeet.API.Features.Notifications;

public sealed class NotificationsFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton<SseNotificationBroker>();
        services.AddHttpClient("ExpoPush", client =>
        {
            client.Timeout = TimeSpan.FromSeconds(5);
            client.DefaultRequestHeaders.Accept.Add(
                new System.Net.Http.Headers.MediaTypeWithQualityHeaderValue("application/json"));
        });
        services.AddScoped<IExpoPushSender, ExpoPushSender>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<CleanupOldNotificationsJob>();
        services.AddSingleton<IRecurringJobRegistrar, NotificationsRecurringJobRegistrar>();
    }
}

internal sealed class NotificationsRecurringJobRegistrar : IRecurringJobRegistrar
{
    public void Register(IRecurringJobManager recurringJobManager)
    {
        recurringJobManager.AddOrUpdate<CleanupOldNotificationsJob>(
            recurringJobId: "notifications-cleanup-old-read",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "0 4 * * *");
    }
}
