using DevMeet.API.Shared.Options;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.Extensions.Primitives;
using Microsoft.OpenApi;
using Scalar.AspNetCore;

namespace DevMeet.API.Shared.Extensions;

public static class OpenApiExtensions
{
    public static IServiceCollection AddAppOpenApi(this IServiceCollection services, IConfiguration? config = null)
    {
        var apiSettings = config?.GetSection(ApiSettings.SectionName).Get<ApiSettings>() ?? new ApiSettings();

        services.AddOpenApi(apiSettings.Version, options =>
        {
            options.AddDocumentTransformer((document, context, cancellationToken) =>
            {
                document.Info = new OpenApiInfo
                {
                    Title = apiSettings.Title,
                    Version = apiSettings.Version,
                    Description = apiSettings.Description,
                    Contact = new OpenApiContact
                    {
                        Name = apiSettings.ContactName,
                        Email = apiSettings.ContactEmail,
                        Url = !string.IsNullOrWhiteSpace(apiSettings.ContactUrl) ? new Uri(apiSettings.ContactUrl) : null
                    }
                };

                var securityScheme = new OpenApiSecurityScheme
                {
                    Name = "Authorization",
                    Description = "Enter Keycloak Bearer token as: `Bearer {your-token}`",
                    In = ParameterLocation.Header,
                    Type = SecuritySchemeType.Http,
                    Scheme = "bearer",
                    BearerFormat = "JWT"
                };

                document.Components ??= new OpenApiComponents();
                document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
                document.Components.SecuritySchemes["Bearer"] = securityScheme;

                return Task.CompletedTask;
            });
        });

        return services;
    }

    public static WebApplication UseAppScalarDocumentation(this WebApplication app)
    {
        if (app.Environment.IsDevelopment())
        {
            app.MapOpenApi();

            app.MapScalarApiReference(options =>
            {
                options.WithTitle("DevMeet Egypt - API Reference")
                       .WithTheme(ScalarTheme.Moon)
                       .WithDefaultHttpClient(ScalarTarget.CSharp, ScalarClient.HttpClient);
            });

            app.MapGet("/", () => Results.Redirect("/scalar/v1"));
            app.MapGet("/swagger", () => Results.Redirect("/scalar/v1"));
            app.MapGet("/docs", () => Results.Redirect("/scalar/v1"));
        }

        return app;
    }
}

public sealed class PublicEventsOutputCachePolicy : IOutputCachePolicy
{
    public ValueTask CacheRequestAsync(OutputCacheContext context, CancellationToken cancellation)
    {
        var request = context.HttpContext.Request;
        var hasAuthHeader = request.Headers.ContainsKey("Authorization");
        var isAuthenticated = context.HttpContext.User.Identity?.IsAuthenticated == true;

        var attemptCache = HttpMethods.IsGet(request.Method) && !hasAuthHeader && !isAuthenticated;
        context.EnableOutputCaching = attemptCache;
        context.AllowCacheLookup = attemptCache;
        context.AllowCacheStorage = attemptCache;
        context.AllowLocking = true;
        var path = request.Path.Value ?? string.Empty;
        context.CacheVaryByRules.QueryKeys = path.StartsWith("/api/home", StringComparison.OrdinalIgnoreCase)
            ? StringValues.Empty
            : new StringValues(["pageNumber", "pageSize", "cursor", "category", "status", "date", "startDate", "filter", "search", "city", "pricing", "sortBy"]);
        context.Tags.Add("activities");
        context.ResponseExpirationTimeSpan = TimeSpan.FromSeconds(60);

        return ValueTask.CompletedTask;
    }

    public ValueTask ServeFromCacheAsync(OutputCacheContext context, CancellationToken cancellation)
        => ValueTask.CompletedTask;

    public ValueTask ServeResponseAsync(OutputCacheContext context, CancellationToken cancellation)
    {
        var response = context.HttpContext.Response;
        if (response.Headers.SetCookie.Count > 0 || response.StatusCode != StatusCodes.Status200OK)
        {
            context.AllowCacheStorage = false;
        }

        return ValueTask.CompletedTask;
    }
}
