using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using DevMeet.API.Features.Identity;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace DevMeet.API.Shared.Extensions;

public static class AuthenticationExtensions
{
    public const string KeycloakScheme = "Keycloak";
    public const string DemoJwtScheme = "DemoJwt";
    public const string SmartScheme = "SmartAuth";

    public static IServiceCollection AddAppAuthentication(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment env)
    {
        var keycloakSection = configuration.GetSection(KeycloakOptions.SectionName);
        var keycloakAuthority = keycloakSection.GetValue<string>("Authority") ?? "http://localhost:8082/realms/reactivities";
        var rawAudience = keycloakSection.GetValue<string>("Audience");
        var keycloakAudience = rawAudience is null
            ? "reactivities-api"
            : string.Equals(rawAudience, "none", StringComparison.OrdinalIgnoreCase)
                ? string.Empty
                : rawAudience;
        var defaultRequireHttps = !(env.IsDevelopment() || env.IsEnvironment("Docker") || env.IsEnvironment("Testing"));
        var keycloakRequireHttps = keycloakSection.GetValue<bool?>("RequireHttpsMetadata") ?? defaultRequireHttps;
        var keycloakValidIssuer = keycloakSection.GetValue<string>("ValidIssuer") ?? keycloakAuthority;

        var demoAuth = configuration.GetSection(DemoAuthOptions.SectionName).Get<DemoAuthOptions>() ?? new DemoAuthOptions();
        var defaultScheme = demoAuth.IsActive ? SmartScheme : KeycloakScheme;

        var authBuilder = services.AddAuthentication(options =>
        {
            options.DefaultScheme = defaultScheme;
            options.DefaultAuthenticateScheme = defaultScheme;
            options.DefaultChallengeScheme = defaultScheme;
        })
        .AddJwtBearer(KeycloakScheme, opt =>
        {
            opt.Authority = keycloakAuthority;
            opt.Audience = keycloakAudience;
            opt.RequireHttpsMetadata = keycloakRequireHttps;
            opt.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = keycloakValidIssuer,
                ValidateAudience = !string.IsNullOrEmpty(keycloakAudience),
                ValidAudiences = [keycloakAudience],
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromSeconds(30),
                NameClaimType = "preferred_username",
                RoleClaimType = ClaimTypes.Role
            };

            opt.Events = new JwtBearerEvents
            {
                OnMessageReceived = HandleSignalRMessageReceivedAsync
            };
        });

        if (demoAuth.IsActive)
        {
            var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(demoAuth.SigningKey.Trim()));

            authBuilder.AddJwtBearer(DemoJwtScheme, opt =>
            {
                opt.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = signingKey,
                    ValidateIssuer = true,
                    ValidIssuer = demoAuth.Issuer,
                    ValidateAudience = !string.IsNullOrWhiteSpace(demoAuth.Audience),
                    ValidAudience = demoAuth.Audience,
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30),
                    NameClaimType = "preferred_username",
                    RoleClaimType = ClaimTypes.Role
                };

                opt.Events = new JwtBearerEvents
                {
                    OnMessageReceived = HandleSignalRMessageReceivedAsync
                };
            });

            authBuilder.AddPolicyScheme(SmartScheme, "Keycloak or Demo JWT", opt =>
            {
                opt.ForwardDefaultSelector = context =>
                {
                    var rawToken = ExtractRawTokenForSchemeRouting(context);
                    if (!string.IsNullOrWhiteSpace(rawToken))
                    {
                        var handler = new JsonWebTokenHandler();
                        if (handler.CanReadToken(rawToken))
                        {
                            var jwt = handler.ReadJsonWebToken(rawToken);
                            if (string.Equals(jwt.Issuer, demoAuth.Issuer, StringComparison.Ordinal))
                                return DemoJwtScheme;
                        }
                    }

                    return KeycloakScheme;
                };
            });
        }

        return services;
    }

    private static string? ExtractRawTokenForSchemeRouting(HttpContext context)
    {
        var authHeader = context.Request.Headers.Authorization.ToString();
        if (authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return authHeader["Bearer ".Length..].Trim();

        if (!context.Request.Path.StartsWithSegments("/comments"))
            return null;

        var tokenOrTicket = context.Request.Query["access_token"].FirstOrDefault()
            ?? context.Request.Query["ticket"].FirstOrDefault();

        if (string.IsNullOrWhiteSpace(tokenOrTicket))
            return null;

        if (tokenOrTicket.StartsWith("dp_", StringComparison.Ordinal))
        {
            var dp = context.RequestServices.GetService<IDataProtectionProvider>();
            if (dp is not null)
            {
                try
                {
                    return dp.CreateProtector("DevMeet.CommentHub.Ticket.v1")
                        .ToTimeLimitedDataProtector()
                        .Unprotect(tokenOrTicket[3..]);
                }
                catch (CryptographicException)
                {
                    return null;
                }
            }
        }

        return tokenOrTicket.Contains('.', StringComparison.Ordinal) ? tokenOrTicket : null;
    }

    private static async Task HandleSignalRMessageReceivedAsync(MessageReceivedContext context)
    {
        var path = context.HttpContext.Request.Path;
        if (!path.StartsWithSegments("/comments"))
            return;

        var tokenOrTicket = context.Request.Query["access_token"].FirstOrDefault()
            ?? context.Request.Query["ticket"].FirstOrDefault();

        if (string.IsNullOrWhiteSpace(tokenOrTicket))
        {
            var authHeader = context.Request.Headers.Authorization.ToString();
            if (authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            {
                tokenOrTicket = authHeader["Bearer ".Length..].Trim();
            }
        }

        if (string.IsNullOrWhiteSpace(tokenOrTicket))
            return;

        // Stateless DataProtection-backed ticket (works across serverless container instances)
        if (tokenOrTicket.StartsWith("dp_", StringComparison.Ordinal))
        {
            var dp = context.HttpContext.RequestServices.GetService<IDataProtectionProvider>();
            if (dp is not null)
            {
                try
                {
                    var protector = dp.CreateProtector("DevMeet.CommentHub.Ticket.v1")
                        .ToTimeLimitedDataProtector();
                    context.Token = protector.Unprotect(tokenOrTicket[3..]);
                }
                catch (CryptographicException)
                {
                    // Invalid or expired ticket
                }
            }
            return;
        }

        // Opaque single-use SignalR ticket (does not contain JWT dots)
        if (!tokenOrTicket.Contains('.', StringComparison.Ordinal))
        {
            var cache = context.HttpContext.RequestServices.GetService<IDistributedCache>();
            if (cache is not null)
            {
                var cacheKey = $"comment-ticket:{tokenOrTicket}";
                var jwt = await cache.GetStringAsync(cacheKey, context.HttpContext.RequestAborted);
                if (!string.IsNullOrWhiteSpace(jwt))
                {
                    await cache.RemoveAsync(cacheKey, context.HttpContext.RequestAborted);
                    context.Token = jwt;
                }
            }
            return;
        }

        context.Token = tokenOrTicket;
    }
}
