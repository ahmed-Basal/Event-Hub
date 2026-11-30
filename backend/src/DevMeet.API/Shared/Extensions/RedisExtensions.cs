using Microsoft.Extensions.Diagnostics.HealthChecks;
using StackExchange.Redis;

namespace DevMeet.API.Shared.Extensions;

internal sealed class RedisReadinessHealthCheck(IConnectionMultiplexer redis) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        if (!redis.IsConnected)
            return HealthCheckResult.Unhealthy("Redis connection is not established.");

        try
        {
            var latency = await redis.GetDatabase().PingAsync();
            return HealthCheckResult.Healthy($"Redis ping {latency.TotalMilliseconds:F1}ms.");
        }
        catch (Exception)
        {
            return HealthCheckResult.Unhealthy("Redis ping failed.");
        }
    }
}

public static class RedisExtensions
{
    public static IServiceCollection AddAppRedisAndCaching(
        this IServiceCollection services,
        IConfiguration config)
    {
        var redisConnection = config.GetConnectionString("Redis");

        if (!string.IsNullOrWhiteSpace(redisConnection))
        {
            services.AddSingleton<IConnectionMultiplexer>(_ =>
            {
                var options = ConfigurationOptions.Parse(redisConnection);
                options.AbortOnConnectFail = false;
                options.ConnectTimeout = 5000;
                return ConnectionMultiplexer.Connect(options);
            });

            services.AddStackExchangeRedisCache(options =>
            {
                options.Configuration = redisConnection;
                options.InstanceName = "DevMeet:";
            });

            services.AddStackExchangeRedisOutputCache(options =>
            {
                options.Configuration = redisConnection;
                options.InstanceName = "DevMeet:OutputCache:";
            });

            services.AddOutputCache(options =>
            {
                options.AddPolicy("PublicEvents", new PublicEventsOutputCachePolicy());
            });

            services.AddSignalR()
                .AddStackExchangeRedis(redisConnection, options =>
                {
                    options.Configuration.ChannelPrefix = RedisChannel.Literal("DevMeet:SignalR");
                });

            services.AddHealthChecks()
                .AddCheck<RedisReadinessHealthCheck>("redis", tags: ["ready"]);

            return services;
        }

        services.AddDistributedMemoryCache();
        services.AddOutputCache(options =>
        {
            options.AddPolicy("PublicEvents", new PublicEventsOutputCachePolicy());
        });
        services.AddSignalR();

        return services;
    }
}
