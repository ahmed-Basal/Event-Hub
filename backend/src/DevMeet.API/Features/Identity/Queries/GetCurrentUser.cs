using System.Net;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.Data.SqlClient;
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
    IUserRoleCache roleCache,
    INotificationService notifications)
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
        var isNewUser = false;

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
            var initialRoles = roles.Count > 0
                ? roles
                : SeedConstants.DemoAccounts.TryGetDefaultRoles(userId, email) ?? roles;

            user = AppUser.Create(userId, username, email, displayName, roles: initialRoles);
            db.Users.Add(user);
            try
            {
                await db.SaveChangesAsync(ct);
                isNewUser = true;
            }
            catch (DbUpdateException ex) when (
                ex.InnerException is PostgresException { SqlState: "23505" } ||
                ex.InnerException is SqlException { Number: 2601 or 2627 })
            {
                db.ChangeTracker.Clear();
                user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
                if (user is null) throw;
            }
            await roleCache.InvalidateAsync(user.Id, ct);
        }
        else
        {
            // Only overwrite persisted username/email/displayName when the JWT actually carries those claims,
            // preventing synthetic fallback strings from clobbering seeded or Clerk-provisioned profiles.
            user.SyncFromKeycloak(
                currentUser.Username ?? string.Empty,
                currentUser.Email ?? string.Empty,
                currentUser.DisplayName,
                roles.Count > 0 ? roles : null);
            await db.SaveChangesAsync(ct);
        }

        // Bootstrap first real (non-seeded) registered user as Admin + Organizer if no real Admin exists yet.
        if (!SeedConstants.Users.AllIds.Contains(user.Id) && !user.Roles.Contains(AppRoles.Admin))
        {
            var realUsers = await db.Users.AsNoTracking()
                .Where(u => !SeedConstants.Users.AllIds.Contains(u.Id))
                .ToListAsync(ct);

            var anyRealAdminExists = realUsers.Any(u => u.Roles.Contains(AppRoles.Admin));
            if (!anyRealAdminExists)
            {
                user.SetRoles([AppRoles.Admin, AppRoles.Organizer, AppRoles.User]);
                await db.SaveChangesAsync(ct);
                await roleCache.InvalidateAsync(user.Id, ct);
            }
        }

        // Send a real-time Welcome notification once per real user.
        if (isNewUser || !await db.Notifications.AsNoTracking()
                .AnyAsync(n => n.RecipientId == user.Id && n.Type == NotificationType.System, ct))
        {
            await notifications.SendAsync(
                user.Id,
                NotificationType.System,
                $"Welcome to DevMeet Egypt, {user.DisplayName}! Explore upcoming Cairo & Alexandria tech meetups or host your own.",
                actorId: null,
                targetUrl: "/activities",
                ct);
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
