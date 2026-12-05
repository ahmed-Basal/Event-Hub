using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Profiles.Commands;

public sealed class AddPhotoRequest
{
    public IFormFile File { get; init; } = null!;
}

public sealed class AddPhotoEndpoint(
    AppDbContext db,
    IPhotoAccessor photoAccessor,
    ICurrentUser currentUser)
    : Endpoint<AddPhotoRequest, ApiResponse<PhotoDto>>
{
    public override void Configure()
    {
        Post("/api/profiles/add-photo");
        AllowFileUploads();
    }

    public override async Task HandleAsync(AddPhotoRequest req, CancellationToken ct)
    {
        var (isValid, validationError) = PhotoValidation.ValidateFile(req.File);
        if (!isValid)
        {
            await Send.ResponseAsync(ApiResponse<PhotoDto>.Fail(HttpStatusCode.BadRequest, validationError ?? "Invalid image file."), 400, ct);
            return;
        }

        await using var uploadStream = req.File.OpenReadStream();
        var uploadResult = await photoAccessor.UploadPhotoAsync(uploadStream, req.File.FileName, ct);
        if (uploadResult is null)
        {
            await Send.ResponseAsync(ApiResponse<PhotoDto>.Fail(HttpStatusCode.BadRequest, "Photo upload failed."), 400, ct);
            return;
        }

        var userId = currentUser.UserId;
        var hasMain = await db.Photos.AnyAsync(p => p.UserId == userId && p.IsMain, ct);
        var photo = Photo.Create(uploadResult.PublicId, uploadResult.Url, userId, isMain: !hasMain);

        db.Photos.Add(photo);

        if (photo.IsMain)
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
            user?.UpdatePicture(photo.Url);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await photoAccessor.DeletePhotoAsync(uploadResult.PublicId, CancellationToken.None);
            throw;
        }

        await Send.OkAsync(ApiResponse<PhotoDto>.Ok(new PhotoDto(photo.Id, photo.Url, photo.IsMain)), ct);
    }
}
