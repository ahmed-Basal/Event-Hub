using DevMeet.API.Shared;

namespace DevMeet.API.Features.Payments;

public sealed class PaymentsFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<StripeSettings>().BindConfiguration(StripeSettings.SectionName);
        services.AddScoped<IPaymentService, StripePaymentService>();
        services.AddScoped<ExpireStalePendingOrdersJob>();
        services.AddScoped<CleanupPaymentRecordsJob>();
    }
}
