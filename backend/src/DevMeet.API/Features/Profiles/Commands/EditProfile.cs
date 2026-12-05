using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Profiles.Commands;

public sealed class EditProfileRequest
{
    public string DisplayName { get; init; } = string.Empty;
    public string? Bio { get; init; }
}

public sealed class EditProfileValidator : Validator<EditProfileRequest>
{
    public EditProfileValidator()
    {
        RuleFor(x => x.DisplayName).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Bio).MaximumLength(1000);
    }
}

public sealed class EditProfileEndpoint(AppDbContext db, ICurrentUser currentUser)
    : Endpoint<EditProfileRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Put("/api/profiles");
    }

    public override async Task HandleAsync(EditProfileRequest req, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == currentUser.UserId, ct);
        if (user is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "User not found."), 404, ct);
            return;
        }

        user.UpdateProfile(req.DisplayName, req.Bio);
        await db.SaveChangesAsync(ct);

        await Send.OkAsync(ApiResponse<string>.Ok("Profile updated."), ct);
    }
}
