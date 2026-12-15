using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using System.Net;

namespace Core.Tests;

public class ResilienceAndRateLimitTests
{
    [Theory]
    [InlineData("/health/live", null)]
    [InlineData("/health/ready", null)]
    [InlineData("/metrics", null)]
    [InlineData("/api/auth/login", "auth")]
    [InlineData("/api/payments/checkout/act-1", "checkout")]
    [InlineData("/api/payments/payment-intent/act-1", "checkout")]
    [InlineData("/api/payments/sandbox-complete/ord-1", "checkout")]
    [InlineData("/api/photos", "upload")]
    [InlineData("/api/activities/act-1/cover", "upload")]
    [InlineData("/api/activities", "global")]
    public void DistributedRateLimitPolicyResolver_ShouldMatchExpectedPolicy(string path, string? expectedPolicy)
    {
        var rule = DistributedRateLimitPolicyResolver.Resolve(new PathString(path));
        Assert.Equal(expectedPolicy, rule?.Name);
    }

    [Fact]
    public async Task RedisSlidingWindowRateLimiter_InMemoryFallback_ShouldEnforceLimitAndTrackRemaining()
    {
        var limiter = new RedisSlidingWindowRateLimiter(redis: null, logger: NullLogger<RedisSlidingWindowRateLimiter>.Instance);
        var rule = new RateLimitPolicyRule("checkout", PermitLimit: 3, Window: TimeSpan.FromMinutes(1));

        var r1 = await limiter.EvaluateAsync(rule, "user:u1");
        var r2 = await limiter.EvaluateAsync(rule, "user:u1");
        var r3 = await limiter.EvaluateAsync(rule, "user:u1");
        var r4 = await limiter.EvaluateAsync(rule, "user:u1");

        Assert.True(r1.Allowed);
        Assert.Equal(2, r1.Remaining);
        Assert.True(r2.Allowed);
        Assert.Equal(1, r2.Remaining);
        Assert.True(r3.Allowed);
        Assert.Equal(0, r3.Remaining);

        Assert.False(r4.Allowed);
        Assert.Equal(0, r4.Remaining);
        Assert.True(r4.ResetAfterSeconds >= 1);

        // Separate partition key must not be affected
        var otherUser = await limiter.EvaluateAsync(rule, "user:u2");
        Assert.True(otherUser.Allowed);
        Assert.Equal(2, otherUser.Remaining);
    }

    [Fact]
    public void AddAppResilience_ShouldConfigureHttpClientFactoryWithoutErrors()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton<DevMeetMetrics>();
        services.AddHttpClient("Brevo")
            .AddAppResilience("Brevo", TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(15));

        using var sp = services.BuildServiceProvider();
        var factory = sp.GetRequiredService<IHttpClientFactory>();
        var client = factory.CreateClient("Brevo");
        Assert.NotNull(client);
    }

    [Fact]
    public async Task AddAppResilience_ShouldRetryTransient503AndSucceed()
    {
        var handler = new FlakyHttpMessageHandler(failuresBeforeSuccess: 2);
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton<DevMeetMetrics>();
        services.AddHttpClient("Brevo")
            .ConfigurePrimaryHttpMessageHandler(() => handler)
            .AddAppResilience("Brevo", TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(15));

        await using var sp = services.BuildServiceProvider();
        var factory = sp.GetRequiredService<IHttpClientFactory>();
        var client = factory.CreateClient("Brevo");

        using var response = await client.GetAsync("https://example.test/email");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(3, handler.Attempts);
    }

    private sealed class FlakyHttpMessageHandler(int failuresBeforeSuccess) : HttpMessageHandler
    {
        public int Attempts { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Attempts++;
            var status = Attempts <= failuresBeforeSuccess
                ? HttpStatusCode.ServiceUnavailable
                : HttpStatusCode.OK;
            return Task.FromResult(new HttpResponseMessage(status));
        }
    }

    [Fact]
    public void SlowQueryDbCommandInterceptor_ShouldRespectConfiguredThreshold()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Database:SlowQueryThresholdMs"] = "150" })
            .Build();

        using var metrics = new DevMeetMetrics();
        var interceptor = new SlowQueryDbCommandInterceptor(
            NullLogger<SlowQueryDbCommandInterceptor>.Instance,
            metrics,
            config);

        Assert.Equal(150, interceptor.ThresholdMs);
    }
}
