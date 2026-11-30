using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Distributed;

namespace DevMeet.API.Features.Identity;

public interface IUserRoleCache
{
    Task<IReadOnlyList<string>?> GetRolesAsync(string userId, CancellationToken ct = default);
    Task InvalidateAsync(string userId, CancellationToken ct = default);
    Task<string?> ResolveUserIdAsync(string sub, string? email, string? username, CancellationToken ct = default)
        => Task.FromResult<string?>(sub);
}

public sealed class UserRoleCache(
    IDistributedCache cache,
    AppDbContext db) : IUserRoleCache
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(2);

    private static string Key(string userId) => $"user-roles:{userId}";
    private static string IdMapKey(string sub) => $"user-id-map:{sub}";

    public async Task<string?> ResolveUserIdAsync(string sub, string? email, string? username, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(sub))
            return null;

        var mapKey = IdMapKey(sub);
        var cachedId = await cache.GetStringAsync(mapKey, ct);
        if (!string.IsNullOrEmpty(cachedId))
            return cachedId;

        var normalizedEmail = email?.Trim().ToLowerInvariant();
        var normalizedUsername = username?.Trim().ToLowerInvariant();

        var resolvedId = await db.Users.AsNoTracking()
            .Where(u => u.Id == sub)
            .Select(u => u.Id)
            .FirstOrDefaultAsync(ct);

        if (resolvedId is null && (!string.IsNullOrEmpty(normalizedEmail) || !string.IsNullOrEmpty(normalizedUsername)))
        {
            resolvedId = await db.Users.AsNoTracking()
                .Where(u =>
                    (!string.IsNullOrEmpty(normalizedEmail) && u.Email.ToLower() == normalizedEmail) ||
                    (!string.IsNullOrEmpty(normalizedUsername) && u.UserName.ToLower() == normalizedUsername))
                .Select(u => u.Id)
                .FirstOrDefaultAsync(ct);
        }

        if (!string.IsNullOrEmpty(resolvedId))
        {
            await cache.SetStringAsync(
                mapKey,
                resolvedId,
                new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = CacheTtl },
                ct);
        }

        return resolvedId ?? sub;
    }

    public async Task<IReadOnlyList<string>?> GetRolesAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return null;

        var key = Key(userId);
        var cachedJson = await cache.GetStringAsync(key, ct);
        if (!string.IsNullOrEmpty(cachedJson))
        {
            var cached = JsonSerializer.Deserialize<List<string>>(cachedJson);
            return cached is { Count: > 0 } ? cached : null;
        }

        var dbRoles = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => u.Roles)
            .FirstOrDefaultAsync(ct);

        var rolesToCache = dbRoles is { Count: > 0 } ? dbRoles.ToList() : [];
        await cache.SetStringAsync(
            key,
            JsonSerializer.Serialize(rolesToCache),
            new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = CacheTtl },
            ct);

        return rolesToCache.Count > 0 ? rolesToCache : null;
    }

    public Task InvalidateAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return Task.CompletedTask;

        return cache.RemoveAsync(Key(userId), ct);
    }
}
