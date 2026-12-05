using System.Net;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace DevMeet.API.Features.Identity.Queries;

public sealed record UserResponseDto(
    string Id,
    string DisplayName,
    string Username,
    string? Image,
    List<string> Roles);

public sealed class GetCurrentUserEndpoint(
    ICurrentUser currentUser,
    AppDbContext db,
    IHostEnvironment env,
    IUserRoleCache roleCache)
    : EndpointWithoutRequest<ApiResponse<UserResponseDto>>
{
    public override void Configure()
    {
        Get("/api/account");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var userId = currentUser.UserIdOrNull;
        if (string.IsNullOrWhiteSpace(userId))
        {
            await Send.ResponseAsync(ApiResponse<UserResponseDto>.Fail(HttpStatusCode.Unauthorized, "User not authenticated."), 401, ct);
            return;
        }

        var username = currentUser.Username ?? $"user-{userId[..Math.Min(8, userId.Length)]}";
        var email = currentUser.Email ?? $"{username}@devmeet.local";
        var displayName = currentUser.DisplayName ?? username;
        var roles = currentUser.Roles;

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);

        if (user is null && (env.IsDevelopment() || env.IsEnvironment("Docker") || env.IsEnvironment("Testing")))
        {
            var normalizedEmail = email.Trim().ToLowerInvariant();
            var normalizedUsername = username.Trim().ToLowerInvariant();
            user = await db.Users.FirstOrDefaultAsync(
                u => SeedConstants.Users.AllIds.Contains(u.Id) &&
                     (u.Email.ToLower() == normalizedEmail || u.UserName.ToLower() == normalizedUsername),
                ct);
        }

        if (user is null)
        {
            user = AppUser.Create(userId, username, email, displayName, roles: roles);
            db.Users.Add(user);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: "23505" })
            {
                db.ChangeTracker.Clear();
                user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
                if (user is null) throw;
            }
            await roleCache.InvalidateAsync(user.Id, ct);
        }
        else
        {
            user.SyncFromKeycloak(username, email, displayName, roles.Count > 0 ? roles : null);
            await db.SaveChangesAsync(ct);
        }

        var dto = new UserResponseDto(
            user.Id,
            user.DisplayName,
            user.UserName,
            user.Picture,
            user.Roles.ToList());

        await Send.OkAsync(ApiResponse<UserResponseDto>.Ok(dto), ct);
    }
}
