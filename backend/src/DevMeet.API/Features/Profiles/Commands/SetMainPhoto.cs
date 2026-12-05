using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Profiles.Commands;

public sealed class SetMainPhotoRequest
{
    public string PhotoId { get; init; } = string.Empty;
}

public sealed class SetMainPhotoEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : Endpoint<SetMainPhotoRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Put("/api/profiles/photos/set-main", "/api/profiles/{photoId}/setMain");
    }

    public override async Task HandleAsync(SetMainPhotoRequest req, CancellationToken ct)
    {
        var userId = currentUser.UserId;
        var decodedPhotoId = Uri.UnescapeDataString(req.PhotoId ?? string.Empty);
        var photos = await db.Photos.Where(p => p.UserId == userId).ToListAsync(ct);
        var target = photos.FirstOrDefault(p => p.Id == decodedPhotoId);

        if (target is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Photo not found."), 404, ct);
            return;
        }

        foreach (var photo in photos)
        {
            if (photo.Id == target.Id) photo.MarkAsMain();
            else photo.UnmarkAsMain();
        }

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        user?.UpdatePicture(target.Url);

        await db.SaveChangesAsync(ct);
        await Send.OkAsync(ApiResponse<string>.Ok("Main photo updated."), ct);
    }
}
