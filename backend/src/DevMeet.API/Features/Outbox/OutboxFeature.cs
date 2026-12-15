using DevMeet.API.Shared;
using Hangfire;

namespace DevMeet.API.Features.Outbox;

public sealed class OutboxFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton<OutboxSignal>();
        services.AddScoped<IOutboxStager, OutboxStager>();
        services.AddScoped<IOutboxProcessor, OutboxProcessor>();
        services.AddScoped<CleanupOutboxMessagesJob>();
        services.AddSingleton<IRecurringJobRegistrar, OutboxRecurringJobRegistrar>();

        if (configuration.GetValue("Outbox:BackgroundWorkerEnabled", true))
        {
            services.AddHostedService<OutboxBackgroundService>();
        }
    }
}

internal sealed class OutboxRecurringJobRegistrar : IRecurringJobRegistrar
{
    public void Register(IRecurringJobManager recurringJobManager)
    {
        recurringJobManager.AddOrUpdate<CleanupOutboxMessagesJob>(
            recurringJobId: "outbox-cleanup-processed",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "0 3 * * *");
    }
}
