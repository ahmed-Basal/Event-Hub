using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Notifications.Commands;

public sealed class UnregisterPushTokenRequest
{
    public string? Token { get; init; }
}

public sealed record PushTokenRemovedDto(bool Removed);

public sealed class UnregisterPushTokenEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : Endpoint<UnregisterPushTokenRequest, ApiResponse<PushTokenRemovedDto>>
{
    public override void Configure()
    {
        Delete("/api/notifications/push-tokens");
    }

    public override async Task HandleAsync(UnregisterPushTokenRequest req, CancellationToken ct)
    {
        var rawToken = req.Token ?? HttpContext.Request.Query["token"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(rawToken))
        {
            await Send.OkAsync(ApiResponse<PushTokenRemovedDto>.Ok(new PushTokenRemovedDto(false)), ct);
            return;
        }

        var token = rawToken.Trim();
        var userId = currentUser.UserId;
        var existing = await db.UserPushTokens
            .FirstOrDefaultAsync(t => t.Token == token && t.UserId == userId, ct);

        if (existing is null)
        {
            await Send.OkAsync(ApiResponse<PushTokenRemovedDto>.Ok(new PushTokenRemovedDto(false)), ct);
            return;
        }

        db.UserPushTokens.Remove(existing);
        await db.SaveChangesAsync(ct);

        await Send.OkAsync(ApiResponse<PushTokenRemovedDto>.Ok(new PushTokenRemovedDto(true)), ct);
    }
}
