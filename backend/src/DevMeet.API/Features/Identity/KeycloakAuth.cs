using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Identity;

public sealed class KeycloakOptions
{
    public const string SectionName = "Keycloak";
    public string Authority { get; set; } = "http://localhost:8082/realms/reactivities";
    public string Audience { get; set; } = "reactivities-api";
    public bool RequireHttpsMetadata { get; set; } = true;
    public string? ValidIssuer { get; set; }
}

public sealed class DemoAuthOptions
{
    public const string SectionName = "DemoAuth";
    public bool Enabled { get; set; } = false;
    public string SigningKey { get; set; } = string.Empty;
    public string Issuer { get; set; } = "devmeet-demo";
    public string Audience { get; set; } = "devmeet-api";
    public int AccessTokenLifetimeMinutes { get; set; } = 480;
    public string DefaultPassword { get; set; } = "Pa$$w0rd";

    public bool IsActive => Enabled && SigningKey.Trim().Length >= 32;
}

public interface ICurrentUser
{
    string UserId { get; }
    string? UserIdOrNull { get; }
    string? Email { get; }
    string? Username { get; }
    string? DisplayName { get; }
    IReadOnlyList<string> Roles { get; }
    bool IsAuthenticated { get; }
}

public sealed class CurrentUserAccessor(IHttpContextAccessor httpContextAccessor) : ICurrentUser
{
    public string? UserIdOrNull =>
        httpContextAccessor.HttpContext?.User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? httpContextAccessor.HttpContext?.User.FindFirstValue("sub");

    public string UserId => UserIdOrNull
        ?? throw new UnauthorizedAccessException("User is not authenticated.");

    public string? Email =>
        httpContextAccessor.HttpContext?.User.FindFirstValue(ClaimTypes.Email)
        ?? httpContextAccessor.HttpContext?.User.FindFirstValue("email");

    public string? Username =>
        httpContextAccessor.HttpContext?.User.FindFirstValue(ClaimTypes.Name)
        ?? httpContextAccessor.HttpContext?.User.FindFirstValue("preferred_username")
        ?? httpContextAccessor.HttpContext?.User.FindFirstValue("name");

    public string? DisplayName =>
        httpContextAccessor.HttpContext?.User.FindFirstValue("name")
        ?? Username;

    public IReadOnlyList<string> Roles =>
        httpContextAccessor.HttpContext?.User.FindAll(ClaimTypes.Role)
            .Select(c => c.Value)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList() ?? [];

    public bool IsAuthenticated => httpContextAccessor.HttpContext?.User.Identity?.IsAuthenticated == true;
}

public sealed class KeycloakClaimsTransformation(
    IUserRoleCache? roleCache = null,
    IHttpContextAccessor? httpContextAccessor = null) : IClaimsTransformation
{
    private const string TransformedItemKey = "__KeycloakClaimsTransformed";

    public async Task<ClaimsPrincipal> TransformAsync(ClaimsPrincipal principal)
    {
        if (principal.Identity is not ClaimsIdentity identity || !identity.IsAuthenticated)
            return principal;

        var httpItems = httpContextAccessor?.HttpContext?.Items;
        if (httpItems is not null && httpItems.ContainsKey(TransformedItemKey))
            return principal;

        var sub = identity.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? identity.FindFirst("sub")?.Value;
        var kcUsername = identity.FindFirst("preferred_username")?.Value;
        var kcEmail = identity.FindFirst("email")?.Value;

        if (!identity.HasClaim(c => c.Type == ClaimTypes.Name) && !string.IsNullOrWhiteSpace(kcUsername))
            identity.AddClaim(new Claim(ClaimTypes.Name, kcUsername));

        if (!identity.HasClaim(c => c.Type == ClaimTypes.Email) && !string.IsNullOrWhiteSpace(kcEmail))
            identity.AddClaim(new Claim(ClaimTypes.Email, kcEmail));

        var effectiveUserId = sub;
        if (roleCache is not null && !string.IsNullOrWhiteSpace(sub))
        {
            effectiveUserId = await roleCache.ResolveUserIdAsync(sub, kcEmail, kcUsername) ?? sub;
        }

        if (!string.IsNullOrWhiteSpace(effectiveUserId))
        {
            foreach (var existingIdClaim in identity.FindAll(ClaimTypes.NameIdentifier).ToList())
                identity.RemoveClaim(existingIdClaim);
            identity.AddClaim(new Claim(ClaimTypes.NameIdentifier, effectiveUserId));
        }

        if (roleCache is not null && !string.IsNullOrWhiteSpace(effectiveUserId))
        {
            var dbRoles = await roleCache.GetRolesAsync(effectiveUserId);
            if (dbRoles is { Count: > 0 })
            {
                foreach (var existingRoleClaim in identity.FindAll(ClaimTypes.Role)
                             .Concat(identity.FindAll("roles"))
                             .Concat(identity.FindAll(identity.RoleClaimType))
                             .Distinct()
                             .ToList())
                {
                    identity.RemoveClaim(existingRoleClaim);
                }

                foreach (var role in dbRoles)
                {
                    identity.AddClaim(new Claim(ClaimTypes.Role, role));
                    if (!string.Equals(identity.RoleClaimType, ClaimTypes.Role, StringComparison.Ordinal))
                        identity.AddClaim(new Claim(identity.RoleClaimType, role));
                }

                httpItems?[TransformedItemKey] = true;
                return principal;
            }
        }

        var existingRoles = identity.FindAll(ClaimTypes.Role)
            .Select(c => c.Value)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        Action<string> addRoleClaim = roleName =>
        {
            identity.AddClaim(new Claim(ClaimTypes.Role, roleName));
            if (!string.Equals(identity.RoleClaimType, ClaimTypes.Role, StringComparison.Ordinal))
                identity.AddClaim(new Claim(identity.RoleClaimType, roleName));
        };

        foreach (var roleValue in identity.FindAll("roles").Select(c => c.Value).ToList())
        {
            if (!string.IsNullOrWhiteSpace(roleValue) && existingRoles.Add(roleValue))
                addRoleClaim(roleValue);
        }

        var realmAccessJson = identity.FindFirst("realm_access")?.Value;
        if (!string.IsNullOrWhiteSpace(realmAccessJson))
        {
            try
            {
                using var doc = JsonDocument.Parse(realmAccessJson);
                if (doc.RootElement.TryGetProperty("roles", out var rolesElement) && rolesElement.ValueKind == JsonValueKind.Array)
                {
                    foreach (var role in rolesElement.EnumerateArray())
                    {
                        var roleName = role.GetString();
                        if (!string.IsNullOrWhiteSpace(roleName) && existingRoles.Add(roleName))
                            addRoleClaim(roleName);
                    }
                }
            }
            catch (JsonException) { }
        }

        httpItems?[TransformedItemKey] = true;
        return principal;
    }
}

public sealed class IsHostRequirement : IAuthorizationRequirement
{
    public const string PolicyName = "IsActivityHost";
}

public sealed class IsHostRequirementHandler(
    AppDbContext db,
    IHttpContextAccessor httpContextAccessor)
    : AuthorizationHandler<IsHostRequirement>
{
    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        IsHostRequirement requirement)
    {
        var userId = context.User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? context.User.FindFirstValue("sub");

        if (string.IsNullOrWhiteSpace(userId)) return;

        var httpContext = httpContextAccessor.HttpContext;
        if (httpContext?.GetRouteValue("id") is not string activityId) return;

        var isHost = await db.ActivityAttendees
            .AsNoTracking()
            .AnyAsync(a =>
                (a.ActivityId == activityId || a.Activity.Slug == activityId) &&
                a.UserId == userId &&
                a.IsHost);

        if (isHost) context.Succeed(requirement);
    }
}
