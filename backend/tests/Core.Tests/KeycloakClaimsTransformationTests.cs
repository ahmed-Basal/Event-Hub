using System.Security.Claims;
using DevMeet.API.Features.Identity;

namespace Core.Tests;

public class KeycloakClaimsTransformationTests
{
    [Fact]
    public async Task TransformAsync_ShouldMapRealmAccessRolesAndSubject()
    {
        var claims = new[]
        {
            new Claim("sub", "kc-user-123"),
            new Claim("preferred_username", "ahmed"),
            new Claim("email", "ahmed@devmeet.eg"),
            new Claim("realm_access", """{"roles":["Admin","Organizer","User"]}""")
        };
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, "Keycloak"));
        var transformer = new KeycloakClaimsTransformation();

        var transformed = await transformer.TransformAsync(principal);

        Assert.Equal("kc-user-123", transformed.FindFirstValue(ClaimTypes.NameIdentifier));
        Assert.Equal("ahmed", transformed.FindFirstValue(ClaimTypes.Name));
        Assert.Equal("ahmed@devmeet.eg", transformed.FindFirstValue(ClaimTypes.Email));
        Assert.True(transformed.IsInRole("Admin"));
        Assert.True(transformed.IsInRole("Organizer"));
        Assert.True(transformed.IsInRole("User"));
    }

    [Fact]
    public async Task TransformAsync_ShouldBeIdempotent_AndNotDuplicateRoles()
    {
        var claims = new[]
        {
            new Claim("sub", "kc-user-123"),
            new Claim("roles", "Admin"),
            new Claim("realm_access", """{"roles":["Admin","User"]}""")
        };
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, "Keycloak"));
        var transformer = new KeycloakClaimsTransformation();

        await transformer.TransformAsync(principal);
        var secondPass = await transformer.TransformAsync(principal);

        var adminRoles = secondPass.FindAll(ClaimTypes.Role)
            .Where(c => c.Value.Equals("Admin", StringComparison.OrdinalIgnoreCase))
            .ToList();
        Assert.Single(adminRoles);
    }

    [Fact]
    public async Task TransformAsync_ShouldOverrideTokenRolesWithCachedDbRoles()
    {
        var claims = new[]
        {
            new Claim("sub", "kc-user-99"),
            new Claim("realm_access", """{"roles":["User"]}""")
        };
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, "Keycloak"));
        var stubCache = new StubUserRoleCache(["Admin", "Organizer"]);
        var transformer = new KeycloakClaimsTransformation(stubCache);

        var transformed = await transformer.TransformAsync(principal);

        Assert.True(transformed.IsInRole("Admin"));
        Assert.True(transformed.IsInRole("Organizer"));
        Assert.False(transformed.IsInRole("User"));
    }

    [Fact]
    public async Task TransformAsync_ShouldWorkWhenIdentityUsesCustomRoleClaimType()
    {
        var claims = new[]
        {
            new Claim("sub", "kc-user-admin"),
            new Claim("preferred_username", "admin"),
            new Claim("email", "admin@test.com")
        };
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, "Keycloak", "preferred_username", "roles"));
        var stubCache = new StubUserRoleCache(["Admin", "Organizer", "User"]);
        var transformer = new KeycloakClaimsTransformation(stubCache);

        var transformed = await transformer.TransformAsync(principal);

        Assert.True(transformed.IsInRole("Admin"));
        Assert.True(transformed.IsInRole("Organizer"));
        Assert.True(transformed.IsInRole("User"));
    }

    [Fact]
    public async Task UserRoleCache_ShouldReturnCachedRolesWithoutDbQuery_AndClearOnInvalidate()
    {
        var distributedCache = new Microsoft.Extensions.Caching.Distributed.MemoryDistributedCache(
            Microsoft.Extensions.Options.Options.Create(
                new Microsoft.Extensions.Caching.Memory.MemoryDistributedCacheOptions()));

        await Microsoft.Extensions.Caching.Distributed.DistributedCacheExtensions.SetStringAsync(
            distributedCache,
            "user-roles:kc-user-cache",
            """["Admin","Moderator"]""",
            new Microsoft.Extensions.Caching.Distributed.DistributedCacheEntryOptions());

        // AppDbContext without provider proves cache hit avoids hitting PostgreSQL
        await using var unconfiguredDb = new DevMeet.API.AppDbContext(
            new Microsoft.EntityFrameworkCore.DbContextOptions<DevMeet.API.AppDbContext>());

        var roleCache = new UserRoleCache(distributedCache, unconfiguredDb);

        var roles = await roleCache.GetRolesAsync("kc-user-cache");
        Assert.NotNull(roles);
        Assert.Contains("Admin", roles);
        Assert.Contains("Moderator", roles);

        await roleCache.InvalidateAsync("kc-user-cache");
        Assert.Null(await Microsoft.Extensions.Caching.Distributed.DistributedCacheExtensions.GetStringAsync(
            distributedCache,
            "user-roles:kc-user-cache"));
    }

    private sealed class StubUserRoleCache(IReadOnlyList<string> roles) : IUserRoleCache
    {
        public Task<IReadOnlyList<string>?> GetRolesAsync(string userId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<string>?>(roles);

        public Task InvalidateAsync(string userId, CancellationToken ct = default)
            => Task.CompletedTask;
    }
}
