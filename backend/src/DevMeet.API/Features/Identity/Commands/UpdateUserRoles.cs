using System.Net;
using DevMeet.API.Features.Audit;
using DevMeet.API.Shared;
using FastEndpoints;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Identity.Commands;

public sealed class UpdateUserRolesRequest
{
    public string Username { get; init; } = string.Empty;
    public List<string> Roles { get; init; } = [];
}

public sealed class UpdateUserRolesValidator : Validator<UpdateUserRolesRequest>
{
    public UpdateUserRolesValidator()
    {
        RuleFor(x => x.Username).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Roles)
            .NotEmpty()
            .Must(roles => roles.All(r => AppRoles.All.Contains(r, StringComparer.OrdinalIgnoreCase)))
            .WithMessage($"Roles must be one of: {string.Join(", ", AppRoles.All)}.");
    }
}

public sealed class UpdateUserRolesEndpoint(
    AppDbContext db,
    ICurrentUser currentUser,
    IUserRoleCache roleCache,
    IAuditLogger auditLogger)
    : Endpoint<UpdateUserRolesRequest, ApiResponse<List<string>>>
{
    public override void Configure()
    {
        Post("/api/admin/users/{username}/roles");
        Roles(AppRoles.Admin);
    }

    public override async Task HandleAsync(UpdateUserRolesRequest req, CancellationToken ct)
    {
        var normalized = req.Username.Trim().ToLower();
        var user = await db.Users.FirstOrDefaultAsync(u => u.UserName.ToLower() == normalized, ct);
        if (user is null)
        {
            await Send.ResponseAsync(ApiResponse<List<string>>.Fail(HttpStatusCode.NotFound, "User not found."), 404, ct);
            return;
        }

        if (user.Id == currentUser.UserIdOrNull &&
            !req.Roles.Any(r => string.Equals(r, AppRoles.Admin, StringComparison.OrdinalIgnoreCase)))
        {
            await Send.ResponseAsync(
                ApiResponse<List<string>>.Fail(HttpStatusCode.BadRequest, "You cannot remove your own Admin role."),
                400,
                ct);
            return;
        }

        if (SeedConstants.DemoAccounts.IsProtectedOwner(user.Email) &&
            !req.Roles.Any(r => string.Equals(r, AppRoles.Admin, StringComparison.OrdinalIgnoreCase)))
        {
            await Send.ResponseAsync(
                ApiResponse<List<string>>.Fail(
                    HttpStatusCode.Forbidden,
                    "Protected platform owner account cannot have its Admin role removed."),
                403,
                ct);
            return;
        }

        var previousRoles = user.Roles.ToList();
        user.SetRoles(req.Roles);
        auditLogger.Stage(
            "UserRolesUpdated",
            "AppUser",
            user.Id,
            new { user.UserName, previousRoles, newRoles = user.Roles });
        await db.SaveChangesAsync(ct);
        await roleCache.InvalidateAsync(user.Id, ct);

        await Send.OkAsync(ApiResponse<List<string>>.Ok(user.Roles.ToList()), ct);
    }
}
