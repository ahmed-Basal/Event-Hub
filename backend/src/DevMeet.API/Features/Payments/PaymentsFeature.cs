using DevMeet.API.Shared;
using Hangfire;

namespace DevMeet.API.Features.Payments;

public sealed class PaymentsFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<StripeSettings>().BindConfiguration(StripeSettings.SectionName);
        services.AddScoped<IPaymentService, StripePaymentService>();
        services.AddScoped<ExpireStalePendingOrdersJob>();
        services.AddScoped<CleanupPaymentRecordsJob>();
        services.AddSingleton<IRecurringJobRegistrar, PaymentsRecurringJobRegistrar>();
    }
}

internal sealed class PaymentsRecurringJobRegistrar : IRecurringJobRegistrar
{
    public void Register(IRecurringJobManager recurringJobManager)
    {
        recurringJobManager.AddOrUpdate<ExpireStalePendingOrdersJob>(
            recurringJobId: "payments-expire-stale-orders",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "*/15 * * * *");

        recurringJobManager.AddOrUpdate<CleanupPaymentRecordsJob>(
            recurringJobId: "payments-cleanup-records",
            methodCall: job => job.ExecuteAsync(CancellationToken.None),
            cronExpression: "0 */6 * * *");
    }
}
