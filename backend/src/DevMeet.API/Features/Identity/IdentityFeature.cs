using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;

namespace DevMeet.API.Features.Identity;

public sealed class IdentityFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<KeycloakOptions>().BindConfiguration(KeycloakOptions.SectionName);
        services.AddOptions<DemoAuthOptions>().BindConfiguration(DemoAuthOptions.SectionName);
        services.AddOptions<BrevoSettings>().BindConfiguration(BrevoSettings.SectionName);
        services.AddOptions<SmtpSettings>().BindConfiguration(SmtpSettings.SectionName);
        services.AddSingleton<ISmtpTransport, SystemNetSmtpTransport>();
        services.AddHttpClient("Brevo", client =>
        {
            client.Timeout = TimeSpan.FromSeconds(15);
            client.DefaultRequestHeaders.Accept.Add(
                new System.Net.Http.Headers.MediaTypeWithQualityHeaderValue("application/json"));
        }).AddAppResilience("Brevo", TimeSpan.FromSeconds(10), TimeSpan.FromSeconds(30));

        services.AddScoped<IUserRoleCache, UserRoleCache>();
        services.AddScoped<IClaimsTransformation, KeycloakClaimsTransformation>();
        services.AddScoped<ICurrentUser, CurrentUserAccessor>();
        services.AddTransient<IAuthorizationHandler, IsHostRequirementHandler>();
        services.AddAuthorizationBuilder()
            .AddPolicy(IsHostRequirement.PolicyName, policy =>
                policy.Requirements.Add(new IsHostRequirement()));

        services.AddScoped<IEmailService, EmailService>();
        services.AddScoped<IEmailDispatcher, HangfireEmailDispatcher>();
        services.AddScoped<SendEmailJob>();
    }
}
