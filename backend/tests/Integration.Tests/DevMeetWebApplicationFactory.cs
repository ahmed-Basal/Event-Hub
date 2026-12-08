using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Payments;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Testcontainers.PostgreSql;

namespace Integration.Tests;

public sealed class TestAuthHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "TestAuth";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Request.Headers.TryGetValue("X-Test-UserId", out var userIdValues) || string.IsNullOrWhiteSpace(userIdValues))
            return Task.FromResult(AuthenticateResult.NoResult());

        var userId = userIdValues.ToString();
        var username = Request.Headers.TryGetValue("X-Test-Username", out var u) ? u.ToString() : userId;
        var email = Request.Headers.TryGetValue("X-Test-Email", out var e) ? e.ToString() : $"{username}@test.local";
        var roles = Request.Headers.TryGetValue("X-Test-Roles", out var r)
            ? r.ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            : ["User"];

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId),
            new("sub", userId),
            new(ClaimTypes.Name, username),
            new("preferred_username", username),
            new("name", username),
            new(ClaimTypes.Email, email)
        };

        foreach (var role in roles)
            claims.Add(new Claim(ClaimTypes.Role, role));

        var identity = new ClaimsIdentity(claims, SchemeName);
        var principal = new ClaimsPrincipal(identity);
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(principal, SchemeName)));
    }
}

public sealed class StubStripePaymentService : IPaymentService
{
    public bool IsStripeConfigured => false;

    public Task<CheckoutSessionResult> CreateCheckoutSessionAsync(
        TicketOrder order,
        Activity activity,
        AppUser user,
        string successUrl,
        string cancelUrl,
        CancellationToken ct = default)
    {
        var sessionId = $"cs_test_{order.Id}";
        var sep = successUrl.Contains('?') ? '&' : '?';
        return Task.FromResult(new CheckoutSessionResult(
            order.Id,
            sessionId,
            $"{successUrl}{sep}orderId={Uri.EscapeDataString(order.Id)}&sandbox=true",
            IsSandbox: true));
    }

    public WebhookParseResult ParseWebhook(string jsonPayload, string stripeSignature)
    {
        if (stripeSignature != "valid_sig")
            return new WebhookParseResult(false, "", "", null, null, null);

        using var doc = JsonDocument.Parse(jsonPayload);
        var root = doc.RootElement;
        var eventId = root.GetProperty("id").GetString() ?? "";
        var eventType = root.GetProperty("type").GetString() ?? "";
        var orderId = root.TryGetProperty("orderId", out var o) ? o.GetString() : null;
        var sessionId = root.TryGetProperty("sessionId", out var s) ? s.GetString() : null;
        var paymentIntentId = root.TryGetProperty("paymentIntentId", out var p) ? p.GetString() : null;

        return new WebhookParseResult(true, eventId, eventType, orderId, sessionId, paymentIntentId);
    }

    public Task<bool> RefundPaymentAsync(string paymentIntentId, CancellationToken ct = default)
        => Task.FromResult(true);
}

public sealed class DevMeetWebApplicationFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder()
        .WithImage("postgres:17-alpine")
        .WithDatabase("devmeet_endpoints_test")
        .WithUsername("postgres")
        .WithPassword("postgres")
        .Build();

    public async Task InitializeAsync()
    {
        await _postgres.StartAsync();
        _ = Server; // Ensure host initializes and applies migrations
    }

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await _postgres.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        var connStr = _postgres.GetConnectionString();

        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:DefaultConnection", connStr);
        builder.UseSetting("Hangfire:Enabled", "false");
        builder.UseSetting("ApplyMigrationsOnStartup", "true");
        builder.UseSetting("Seeding:Enabled", "false");
        builder.UseSetting("DisableHttpsRedirection", "true");
        builder.UseSetting("Seq:ServerUrl", "");
        builder.UseSetting("OpenTelemetry:SeqOtlpEndpoint", "");
        builder.UseSetting("OpenTelemetry:JaegerOtlpEndpoint", "");
        builder.UseSetting("OpenTelemetry:OtlpCollectorEndpoint", "");

        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = connStr,
                ["Hangfire:Enabled"] = "false",
                ["ApplyMigrationsOnStartup"] = "true",
                ["Seeding:Enabled"] = "false",
                ["DisableHttpsRedirection"] = "true",
                ["Seq:ServerUrl"] = "",
                ["OpenTelemetry:SeqOtlpEndpoint"] = "",
                ["OpenTelemetry:JaegerOtlpEndpoint"] = "",
                ["OpenTelemetry:OtlpCollectorEndpoint"] = ""
            });
        });

        builder.ConfigureTestServices(services =>
        {
            services.AddAuthentication(options =>
            {
                options.DefaultScheme = TestAuthHandler.SchemeName;
                options.DefaultAuthenticateScheme = TestAuthHandler.SchemeName;
                options.DefaultChallengeScheme = TestAuthHandler.SchemeName;
            })
            .AddScheme<AuthenticationSchemeOptions, TestAuthHandler>(TestAuthHandler.SchemeName, _ => { });

            services.RemoveAll<IPaymentService>();
            services.AddScoped<IPaymentService, StubStripePaymentService>();
        });
    }
}
