using Azure.Identity;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace DevMeet.API.Features.Profiles;

public sealed class AzureBlobStorageSettings
{
    public const string SectionName = "AzureBlobStorage";
    public string ConnectionString { get; set; } = string.Empty;
    public string ServiceUri { get; set; } = string.Empty;
    public string ContainerName { get; set; } = "devmeet-media";
    public string PublicBaseUrl { get; set; } = string.Empty;
    public string CacheControl { get; set; } = "public, max-age=31536000, immutable";

    public bool HasValidServiceUri =>
        Uri.TryCreate(ServiceUri?.Trim(), UriKind.Absolute, out var uri) &&
        string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase);

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(ConnectionString) || HasValidServiceUri;
}

public sealed class CloudinarySettings
{
    public const string SectionName = "CloudinarySettings";
    public string CloudName { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public string ApiSecret { get; set; } = string.Empty;
}

public sealed record PhotoUploadResult(string PublicId, string Url);

public interface IPhotoAccessor
{
    Task<PhotoUploadResult?> UploadPhotoAsync(Stream fileStream, string fileName, CancellationToken ct = default);
    Task<string> DeletePhotoAsync(string publicId, CancellationToken ct = default);
}

public static class PhotoValidation
{
    public const long MaxFileSizeBytes = 5 * 1024 * 1024; // 5 MB

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp"
    };

    private static readonly HashSet<string> AllowedContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg", "image/jpg", "image/png", "image/webp"
    };

    public static (bool IsValid, string? ErrorMessage) ValidateFile(IFormFile? file)
    {
        if (file is null || file.Length == 0)
            return (false, "No file provided.");

        if (file.Length > MaxFileSizeBytes)
            return (false, "File exceeds the maximum allowed size of 5 MB.");

        var ext = Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
            return (false, "Only JPEG, PNG, and WebP images are supported.");

        if (string.IsNullOrWhiteSpace(file.ContentType) || !AllowedContentTypes.Contains(file.ContentType))
            return (false, "Invalid image content type.");

        using var stream = file.OpenReadStream();
        Span<byte> header = stackalloc byte[12];
        var bytesRead = stream.ReadAtLeast(header, header.Length, throwOnEndOfStream: false);
        if (!HasValidImageSignature(header[..bytesRead]))
            return (false, "File content does not match a valid JPEG, PNG, or WebP image.");

        var isJpeg = bytesRead >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF;
        var isPng = bytesRead >= 8 && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47;
        var isWebp = bytesRead >= 12 && header[0] == 0x52 && header[1] == 0x49 && header[8] == 0x57 && header[9] == 0x45;

        var extMatches = (ext.ToLowerInvariant(), isJpeg, isPng, isWebp) switch
        {
            (".jpg" or ".jpeg", true, _, _) => true,
            (".png", _, true, _) => true,
            (".webp", _, _, true) => true,
            _ => false
        };

        if (!extMatches)
            return (false, "File extension does not match image content.");

        return (true, null);
    }

    public static bool HasValidImageSignature(ReadOnlySpan<byte> header)
    {
        if (header.Length >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF)
            return true;

        if (header.Length >= 8 &&
            header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47 &&
            header[4] == 0x0D && header[5] == 0x0A && header[6] == 0x1A && header[7] == 0x0A)
            return true;

        if (header.Length >= 12 &&
            header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46 &&
            header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50)
            return true;

        return false;
    }
}

public sealed class PhotoAccessor : IPhotoAccessor
{
    private readonly BlobContainerClient? _blobContainer;
    private readonly string? _blobPublicBaseUrl;
    private readonly string _blobCacheControl;
    private readonly Cloudinary? _cloudinary;
    private readonly ILogger<PhotoAccessor> _logger;
    private readonly AppDbContext? _db;

    public string ActiveStorageProvider =>
        _blobContainer is not null ? "AzureBlob" :
        _cloudinary is not null ? "Cloudinary" :
        "DatabaseFallback";

    public PhotoAccessor(
        IOptions<CloudinarySettings> config,
        ILogger<PhotoAccessor> logger,
        AppDbContext? db = null,
        IOptions<AzureBlobStorageSettings>? azureBlobOptions = null)
    {
        _logger = logger;
        _db = db;

        var blobSettings = azureBlobOptions?.Value;
        _blobCacheControl = string.IsNullOrWhiteSpace(blobSettings?.CacheControl)
            ? "public, max-age=31536000, immutable"
            : blobSettings.CacheControl.Trim();
        _blobPublicBaseUrl = string.IsNullOrWhiteSpace(blobSettings?.PublicBaseUrl)
            ? null
            : blobSettings.PublicBaseUrl.Trim().TrimEnd('/');

        if (blobSettings is { IsConfigured: true })
        {
            var containerName = string.IsNullOrWhiteSpace(blobSettings.ContainerName)
                ? "devmeet-media"
                : blobSettings.ContainerName.Trim().ToLowerInvariant();

            var serviceClient = !string.IsNullOrWhiteSpace(blobSettings.ConnectionString)
                ? new BlobServiceClient(blobSettings.ConnectionString.Trim())
                : new BlobServiceClient(new Uri(blobSettings.ServiceUri.Trim()), new DefaultAzureCredential());

            _blobContainer = serviceClient.GetBlobContainerClient(containerName);
        }

        var settings = config.Value;
        if (!string.IsNullOrWhiteSpace(settings.CloudName) &&
            !string.IsNullOrWhiteSpace(settings.ApiKey) &&
            !string.IsNullOrWhiteSpace(settings.ApiSecret))
        {
            _cloudinary = new Cloudinary(new Account(settings.CloudName, settings.ApiKey, settings.ApiSecret));
        }
    }

    public async Task<PhotoUploadResult?> UploadPhotoAsync(Stream fileStream, string fileName, CancellationToken ct = default)
    {
        if (_blobContainer is not null)
        {
            using var ms = new MemoryStream();
            await fileStream.CopyToAsync(ms, ct);
            var bytes = ms.ToArray();
            if (bytes.Length == 0 || bytes.Length > PhotoValidation.MaxFileSizeBytes)
                return null;

            var contentType = DetectContentType(bytes);
            var ext = contentType switch
            {
                "image/png" => ".png",
                "image/webp" => ".webp",
                _ => ".jpg"
            };
            var blobName = $"blob_{Guid.NewGuid():N}{ext}";

            await _blobContainer.CreateIfNotExistsAsync(PublicAccessType.Blob, cancellationToken: ct);
            var blobClient = _blobContainer.GetBlobClient(blobName);

            using var uploadStream = new MemoryStream(bytes, writable: false);
            await blobClient.UploadAsync(uploadStream, new BlobUploadOptions
            {
                HttpHeaders = new BlobHttpHeaders
                {
                    ContentType = contentType,
                    CacheControl = _blobCacheControl
                }
            }, ct);

            var publicUrl = _blobPublicBaseUrl is not null
                ? $"{_blobPublicBaseUrl}/{blobName}"
                : blobClient.Uri.AbsoluteUri;

            return new PhotoUploadResult(blobName, publicUrl);
        }

        if (_cloudinary is null)
        {
            if (_db is null)
            {
                _logger.LogWarning("Cloudinary is not configured and no database fallback is available.");
                return null;
            }

            using var ms = new MemoryStream();
            await fileStream.CopyToAsync(ms, ct);
            var bytes = ms.ToArray();
            if (bytes.Length == 0 || bytes.Length > PhotoValidation.MaxFileSizeBytes)
                return null;

            var contentType = DetectContentType(bytes);
            var id = $"local_{Guid.NewGuid():N}";
            _db.StoredPhotos.Add(StoredPhoto.Create(id, contentType, bytes));
            await _db.SaveChangesAsync(ct);

            return new PhotoUploadResult(id, $"/api/proxy/profiles/photos/{id}/image");
        }

        var safeFileName = Path.GetFileName(fileName);
        if (string.IsNullOrWhiteSpace(safeFileName))
            safeFileName = "upload.jpg";

        var uploadParams = new ImageUploadParams
        {
            File = new FileDescription(safeFileName, fileStream),
            Transformation = new Transformation().Height(500).Width(500).Crop("fill"),
            Folder = "devmeet"
        };

        var result = await _cloudinary.UploadAsync(uploadParams, ct);
        if (result.Error is not null)
        {
            _logger.LogError("Cloudinary upload failed: {Error}", result.Error.Message);
            return null;
        }

        return new PhotoUploadResult(result.PublicId, result.SecureUrl.AbsoluteUri);
    }

    public async Task<string> DeletePhotoAsync(string publicId, CancellationToken ct = default)
    {
        if (publicId.StartsWith("blob_", StringComparison.Ordinal) && _blobContainer is not null)
        {
            await _blobContainer.GetBlobClient(publicId).DeleteIfExistsAsync(cancellationToken: ct);
            return "ok";
        }

        if (publicId.StartsWith("local_", StringComparison.Ordinal) && _db is not null)
        {
            var stored = await _db.StoredPhotos.FirstOrDefaultAsync(p => p.Id == publicId, ct);
            if (stored is not null)
            {
                _db.StoredPhotos.Remove(stored);
                await _db.SaveChangesAsync(ct);
            }
            return "ok";
        }

        if (_cloudinary is null) return string.Empty;
        var result = await _cloudinary.DestroyAsync(new DeletionParams(publicId));
        return result.Result == "ok" ? "ok" : string.Empty;
    }

    private static string DetectContentType(ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length >= 8 &&
            bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47)
            return "image/png";

        if (bytes.Length >= 12 &&
            bytes[0] == 0x52 && bytes[1] == 0x49 && bytes[2] == 0x46 && bytes[3] == 0x46 &&
            bytes[8] == 0x57 && bytes[9] == 0x45 && bytes[10] == 0x42 && bytes[11] == 0x50)
            return "image/webp";

        return "image/jpeg";
    }
}
