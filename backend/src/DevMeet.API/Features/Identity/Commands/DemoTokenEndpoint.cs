using System.Net;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace DevMeet.API.Features.Identity.Commands;

public sealed record DemoTokenRequest(string EmailOrUsername, string Password);

public sealed record DemoTokenResponse(
    string access_token,
    string token_type,
    int expires_in);

public sealed class DemoTokenEndpoint(
    AppDbContext db,
    IOptions<DemoAuthOptions> demoAuthOptions)
    : Endpoint<DemoTokenRequest>
{
    public override void Configure()
    {
        Post("/api/auth/demo-token");
        AllowAnonymous();
        Summary(s =>
        {
            s.Summary = "Issue a signed demo JWT for seeded portfolio accounts (only active when DemoAuth:Enabled=true).";
        });
    }

    public override async Task HandleAsync(DemoTokenRequest req, CancellationToken ct)
    {
        var opts = demoAuthOptions.Value;
        if (!opts.IsActive)
        {
            await Send.ResponseAsync(
                ApiResponse<object>.Fail(HttpStatusCode.NotFound, "Demo authentication is disabled."),
                404,
                ct);
            return;
        }

        var identifier = req.EmailOrUsername?.Trim().ToLowerInvariant() ?? string.Empty;
        var password = req.Password ?? string.Empty;

        if (string.IsNullOrWhiteSpace(identifier) || !FixedTimeEquals(password, opts.DefaultPassword))
        {
            await Send.ResponseAsync(
                ApiResponse<object>.Fail(HttpStatusCode.Unauthorized, "Invalid demo credentials."),
                401,
                ct);
            return;
        }

        var allowedIds = SeedConstants.Users.AllIds
            .Concat(SeedConstants.DemoAccounts.All.Select(d => d.ClerkUserId))
            .ToArray();

        var user = await db.Users.AsNoTracking()
            .FirstOrDefaultAsync(
                u => allowedIds.Contains(u.Id) &&
                     (u.Email.ToLower() == identifier || u.UserName.ToLower() == identifier),
                ct);

        if (user is null)
        {
            await Send.ResponseAsync(
                ApiResponse<object>.Fail(HttpStatusCode.Unauthorized, "Demo account not found."),
                401,
                ct);
            return;
        }

        var lifetimeMinutes = Math.Clamp(opts.AccessTokenLifetimeMinutes, 15, 1440);
        var now = DateTime.UtcNow;
        var expires = now.AddMinutes(lifetimeMinutes);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id),
            new(ClaimTypes.NameIdentifier, user.Id),
            new("preferred_username", user.UserName),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new("name", user.DisplayName),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
        };

        var roles = user.Roles.Count > 0 ? user.Roles : [AppRoles.User];
        foreach (var role in roles.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            claims.Add(new Claim("roles", role));
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        var keyBytes = Encoding.UTF8.GetBytes(opts.SigningKey.Trim());
        var signingKey = new SymmetricSecurityKey(keyBytes);
        var credentials = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256);

        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = opts.Issuer,
            Audience = opts.Audience,
            Subject = new ClaimsIdentity(claims),
            NotBefore = now.AddSeconds(-5),
            IssuedAt = now,
            Expires = expires,
            SigningCredentials = credentials,
        };

        var token = new JsonWebTokenHandler().CreateToken(descriptor);

        await Send.OkAsync(
            new DemoTokenResponse(
                access_token: token,
                token_type: "Bearer",
                expires_in: lifetimeMinutes * 60),
            ct);
    }

    private static bool FixedTimeEquals(string a, string b)
    {
        var aHash = SHA256.HashData(Encoding.UTF8.GetBytes(a));
        var bHash = SHA256.HashData(Encoding.UTF8.GetBytes(b));
        return CryptographicOperations.FixedTimeEquals(aHash, bHash);
    }
}
