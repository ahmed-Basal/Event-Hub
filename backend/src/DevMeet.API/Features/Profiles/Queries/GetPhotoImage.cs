using DevMeet.API;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Profiles.Queries;

public sealed class GetPhotoImageRequest
{
    public string PhotoId { get; init; } = string.Empty;
}

public sealed class GetPhotoImageEndpoint(AppDbContext db) : Endpoint<GetPhotoImageRequest>
{
    public override void Configure()
    {
        Get("/api/profiles/photos/{photoId}/image");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetPhotoImageRequest req, CancellationToken ct)
    {
        var stored = await db.StoredPhotos.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == req.PhotoId, ct);

        if (stored is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        HttpContext.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        HttpContext.Response.ContentType = stored.ContentType;
        HttpContext.Response.StatusCode = 200;
        await HttpContext.Response.Body.WriteAsync(stored.Data, ct);
    }
}
