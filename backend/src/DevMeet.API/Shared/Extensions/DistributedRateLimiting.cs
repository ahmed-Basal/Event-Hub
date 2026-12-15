using System.Collections.Concurrent;
using System.Security.Claims;
using StackExchange.Redis;

namespace DevMeet.API.Shared.Extensions;

public sealed record RateLimitPolicyRule(string Name, int PermitLimit, TimeSpan Window, bool PartitionByIpOnly = false);

public sealed record RateLimitEvaluationResult(
    bool Allowed,
    int Limit,
    int Remaining,
    int ResetAfterSeconds);

public interface IDistributedRateLimiter
{
    Task<RateLimitEvaluationResult> EvaluateAsync(
        RateLimitPolicyRule rule,
        string partitionKey,
        CancellationToken ct = default);
}

public static class DistributedRateLimitPolicyResolver
{
    public static readonly RateLimitPolicyRule AuthPolicy =
        new("auth", PermitLimit: 10, Window: TimeSpan.FromMinutes(1), PartitionByIpOnly: true);

    public static readonly RateLimitPolicyRule CheckoutPolicy =
        new("checkout", PermitLimit: 15, Window: TimeSpan.FromMinutes(1));

    public static readonly RateLimitPolicyRule UploadPolicy =
        new("upload", PermitLimit: 20, Window: TimeSpan.FromMinutes(1));

    public static readonly RateLimitPolicyRule GlobalPolicy =
        new("global", PermitLimit: 300, Window: TimeSpan.FromMinutes(1));

    public static RateLimitPolicyRule? Resolve(PathString path)
    {
        var value = path.Value ?? string.Empty;

        if (value.StartsWith("/health", StringComparison.OrdinalIgnoreCase) ||
            value.StartsWith("/metrics", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        if (value.StartsWith("/api/auth", StringComparison.OrdinalIgnoreCase))
            return AuthPolicy;

        if (value.StartsWith("/api/payments/checkout", StringComparison.OrdinalIgnoreCase) ||
            value.StartsWith("/api/payments/payment-intent", StringComparison.OrdinalIgnoreCase) ||
            value.StartsWith("/api/payments/sandbox-complete", StringComparison.OrdinalIgnoreCase))
        {
            return CheckoutPolicy;
        }

        if (value.StartsWith("/api/photos", StringComparison.OrdinalIgnoreCase) ||
            value.EndsWith("/cover", StringComparison.OrdinalIgnoreCase))
        {
            return UploadPolicy;
        }

        return GlobalPolicy;
    }

    public static string ResolvePartitionKey(HttpContext context, RateLimitPolicyRule rule)
    {
        var ip = context.Connection.RemoteIpAddress?.ToString() ?? "anonymous";

        if (!rule.PartitionByIpOnly && context.User.Identity?.IsAuthenticated == true)
        {
            var userId = context.User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? context.User.FindFirstValue("sub");

            if (!string.IsNullOrWhiteSpace(userId))
                return $"user:{userId}";
        }

        return $"ip:{ip}";
    }
}

public sealed class RedisSlidingWindowRateLimiter(
    IConnectionMultiplexer? redis = null,
    ILogger<RedisSlidingWindowRateLimiter>? logger = null) : IDistributedRateLimiter
{
    // Atomic sliding window using Redis sorted set:
    // KEYS[1] = bucket key
    // ARGV[1] = nowMs, ARGV[2] = windowMs, ARGV[3] = limit, ARGV[4] = uniqueMember
    private const string SlidingWindowLuaScript = """
        local key = KEYS[1]
        local now = tonumber(ARGV[1])
        local window = tonumber(ARGV[2])
        local limit = tonumber(ARGV[3])
        local member = ARGV[4]
        local cutoff = now - window

        redis.call('ZREMRANGEBYSCORE', key, 0, cutoff)
        local count = redis.call('ZCARD', key)

        if count < limit then
            redis.call('ZADD', key, now, member)
            redis.call('PEXPIRE', key, window)
            local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
            local resetMs = window
            if oldest[2] ~= nil then
                resetMs = math.max(1000, window - (now - tonumber(oldest[2])))
            end
            return {1, limit - count - 1, math.ceil(resetMs / 1000)}
        end

        local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
        local resetMs = window
        if oldest[2] ~= nil then
            resetMs = math.max(1000, window - (now - tonumber(oldest[2])))
        end
        return {0, 0, math.ceil(resetMs / 1000)}
        """;

    private sealed class MemoryWindowBucket
    {
        public readonly object Sync = new();
        public readonly Queue<long> TimestampsMs = new();
    }

    private readonly ConcurrentDictionary<string, MemoryWindowBucket> _memoryBuckets = new();

    public async Task<RateLimitEvaluationResult> EvaluateAsync(
        RateLimitPolicyRule rule,
        string partitionKey,
        CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();

        if (redis is { IsConnected: true })
        {
            try
            {
                var db = redis.GetDatabase();
                var key = (RedisKey)$"devmeet:rl:{rule.Name}:{partitionKey}";
                var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var windowMs = (long)rule.Window.TotalMilliseconds;
                var member = $"{nowMs}:{Guid.NewGuid():N}";

                var raw = (RedisResult[]?)await db.ScriptEvaluateAsync(
                    SlidingWindowLuaScript,
                    [key],
                    [nowMs, windowMs, rule.PermitLimit, member]);

                if (raw is { Length: >= 3 })
                {
                    var allowed = (int)raw[0] == 1;
                    var remaining = Math.Max(0, (int)raw[1]);
                    var resetSeconds = Math.Max(1, (int)raw[2]);
                    return new RateLimitEvaluationResult(allowed, rule.PermitLimit, remaining, resetSeconds);
                }
            }
            catch (Exception ex)
            {
                logger?.LogWarning(ex, "Redis rate limiter failed; falling back to in-memory sliding window.");
            }
        }

        return EvaluateInMemory(rule, partitionKey);
    }

    private RateLimitEvaluationResult EvaluateInMemory(RateLimitPolicyRule rule, string partitionKey)
    {
        if (_memoryBuckets.Count > 10_000)
        {
            _memoryBuckets.Clear();
        }

        var bucketKey = $"{rule.Name}:{partitionKey}";
        var bucket = _memoryBuckets.GetOrAdd(bucketKey, _ => new MemoryWindowBucket());
        var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        var windowMs = (long)rule.Window.TotalMilliseconds;
        var cutoff = nowMs - windowMs;

        lock (bucket.Sync)
        {
            while (bucket.TimestampsMs.Count > 0 && bucket.TimestampsMs.Peek() <= cutoff)
            {
                bucket.TimestampsMs.Dequeue();
            }

            if (bucket.TimestampsMs.Count < rule.PermitLimit)
            {
                bucket.TimestampsMs.Enqueue(nowMs);
                var remaining = Math.Max(0, rule.PermitLimit - bucket.TimestampsMs.Count);
                var oldest = bucket.TimestampsMs.Peek();
                var resetSeconds = Math.Max(1, (int)Math.Ceiling((windowMs - (nowMs - oldest)) / 1000d));
                return new RateLimitEvaluationResult(true, rule.PermitLimit, remaining, resetSeconds);
            }

            var oldestRejected = bucket.TimestampsMs.Peek();
            var resetAfter = Math.Max(1, (int)Math.Ceiling((windowMs - (nowMs - oldestRejected)) / 1000d));
            return new RateLimitEvaluationResult(false, rule.PermitLimit, 0, resetAfter);
        }
    }
}
