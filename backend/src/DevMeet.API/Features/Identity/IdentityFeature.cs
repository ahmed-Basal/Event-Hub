using DevMeet.API.Shared;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;

namespace DevMeet.API.Features.Identity;

public sealed class IdentityFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<KeycloakOptions>().BindConfiguration(KeycloakOptions.SectionName);
        services.AddOptions<ResendSettings>().BindConfiguration(ResendSettings.SectionName);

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
