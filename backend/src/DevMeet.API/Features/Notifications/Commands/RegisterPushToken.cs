using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Notifications.Commands;

public sealed class RegisterPushTokenRequest
{
    public string Token { get; init; } = string.Empty;
    public string Platform { get; init; } = string.Empty;
    public string? DeviceName { get; init; }
}

public sealed class RegisterPushTokenValidator : Validator<RegisterPushTokenRequest>
{
    public RegisterPushTokenValidator()
    {
        RuleFor(x => x.Token)
            .NotEmpty()
            .Must(UserPushToken.IsValidExpoPushToken)
            .WithMessage("Token must be a valid Expo push token.");

        RuleFor(x => x.Platform)
            .NotEmpty()
            .Must(p => string.Equals(p?.Trim(), "ios", StringComparison.OrdinalIgnoreCase) ||
                       string.Equals(p?.Trim(), "android", StringComparison.OrdinalIgnoreCase))
            .WithMessage("Platform must be 'ios' or 'android'.");
    }
}

public sealed record PushTokenDto(string Id, string Token, string Platform, DateTimeOffset UpdatedAtUtc);

public sealed class RegisterPushTokenEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : Endpoint<RegisterPushTokenRequest, ApiResponse<PushTokenDto>>
{
    public override void Configure()
    {
        Post("/api/notifications/push-tokens");
    }

    public override async Task HandleAsync(RegisterPushTokenRequest req, CancellationToken ct)
    {
        var userId = currentUser.UserId;
        var token = req.Token.Trim();

        var existing = await db.UserPushTokens.FirstOrDefaultAsync(t => t.Token == token, ct);
        if (existing is null)
        {
            existing = UserPushToken.Create(userId, token, req.Platform, req.DeviceName);
            db.UserPushTokens.Add(existing);
        }
        else
        {
            existing.Reassign(userId, req.Platform, req.DeviceName);
        }

        await db.SaveChangesAsync(ct);

        await Send.OkAsync(
            ApiResponse<PushTokenDto>.Ok(
                new PushTokenDto(existing.Id, existing.Token, existing.Platform, existing.UpdatedAtUtc)),
            ct);
    }
}
