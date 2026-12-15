using System.Net;
using Microsoft.Extensions.Http.Resilience;
using Polly;

namespace DevMeet.API.Shared.Extensions;

public static class ResilienceExtensions
{
    public static IHttpClientBuilder AddAppResilience(
        this IHttpClientBuilder builder,
        string dependencyName,
        TimeSpan attemptTimeout,
        TimeSpan totalTimeout)
    {
        builder.AddStandardResilienceHandler().Configure((options, sp) =>
        {
            var metrics = sp.GetService<DevMeetMetrics>();
            var logger = sp.GetService<ILoggerFactory>()?.CreateLogger($"Resilience.{dependencyName}");

            options.AttemptTimeout.Timeout = attemptTimeout;
            options.TotalRequestTimeout.Timeout = totalTimeout;

            options.Retry.MaxRetryAttempts = 3;
            options.Retry.BackoffType = DelayBackoffType.Exponential;
            options.Retry.UseJitter = true;
            options.Retry.Delay = TimeSpan.FromMilliseconds(300);
            options.Retry.ShouldHandle = args => ValueTask.FromResult(
                args.Outcome.Exception is HttpRequestException or TimeoutException ||
                args.Outcome.Result?.StatusCode is HttpStatusCode.TooManyRequests or >= HttpStatusCode.InternalServerError);

            options.Retry.OnRetry = args =>
            {
                metrics?.RecordDependencyCall(dependencyName, "retry");
                logger?.LogWarning(
                    "HTTP retry {Attempt} for {Dependency} after {DelayMs:F0}ms (Status={StatusCode}).",
                    args.AttemptNumber + 1,
                    dependencyName,
                    args.RetryDelay.TotalMilliseconds,
                    args.Outcome.Result?.StatusCode);
                return ValueTask.CompletedTask;
            };

            options.CircuitBreaker.FailureRatio = 0.5;
            options.CircuitBreaker.MinimumThroughput = 5;
            options.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(30);
            options.CircuitBreaker.BreakDuration = TimeSpan.FromSeconds(30);

            options.CircuitBreaker.OnOpened = _ =>
            {
                metrics?.RecordCircuitBreakerEvent(dependencyName, "opened");
                logger?.LogError("Circuit breaker OPENED for dependency {Dependency}.", dependencyName);
                return ValueTask.CompletedTask;
            };

            options.CircuitBreaker.OnHalfOpened = _ =>
            {
                metrics?.RecordCircuitBreakerEvent(dependencyName, "half_open");
                logger?.LogInformation("Circuit breaker HALF-OPEN for dependency {Dependency}.", dependencyName);
                return ValueTask.CompletedTask;
            };

            options.CircuitBreaker.OnClosed = _ =>
            {
                metrics?.RecordCircuitBreakerEvent(dependencyName, "closed");
                logger?.LogInformation("Circuit breaker CLOSED for dependency {Dependency}.", dependencyName);
                return ValueTask.CompletedTask;
            };
        });

        return builder;
    }
}
