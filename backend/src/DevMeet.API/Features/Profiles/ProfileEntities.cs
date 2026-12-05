using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevMeet.API.Features.Profiles;

public sealed class Photo
{
    private Photo() { }

    public string Id { get; private set; } = string.Empty;
    public string Url { get; private set; } = string.Empty;
    public bool IsMain { get; private set; }
    public string UserId { get; private set; } = string.Empty;

    public static Photo Create(string id, string url, string userId, bool isMain = false)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(id, nameof(id));
        ArgumentException.ThrowIfNullOrWhiteSpace(url, nameof(url));
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));

        return new Photo
        {
            Id = id.Trim(),
            Url = url.Trim(),
            UserId = userId.Trim(),
            IsMain = isMain
        };
    }

    public void MarkAsMain() => IsMain = true;
    public void UnmarkAsMain() => IsMain = false;
}

public sealed class UserFollowing
{
    private UserFollowing() { }

    public string ObserverId { get; private set; } = string.Empty;
    public string TargetId { get; private set; } = string.Empty;

    public static UserFollowing Create(string observerId, string targetId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(observerId, nameof(observerId));
        ArgumentException.ThrowIfNullOrWhiteSpace(targetId, nameof(targetId));

        if (string.Equals(observerId.Trim(), targetId.Trim(), StringComparison.Ordinal))
            throw new InvalidOperationException("A user cannot follow themselves.");

        return new UserFollowing
        {
            ObserverId = observerId.Trim(),
            TargetId = targetId.Trim()
        };
    }
}

public sealed class PhotoConfiguration : IEntityTypeConfiguration<Photo>
{
    public void Configure(EntityTypeBuilder<Photo> builder)
    {
        builder.ToTable("Photos");
        builder.HasKey(p => p.Id);
        builder.Property(p => p.Url).IsRequired();
        builder.Property(p => p.UserId).IsRequired();
        builder.HasIndex(p => p.UserId);
    }
}

public sealed class UserFollowingConfiguration : IEntityTypeConfiguration<UserFollowing>
{
    public void Configure(EntityTypeBuilder<UserFollowing> builder)
    {
        builder.ToTable("UserFollowings");
        builder.HasKey(uf => new { uf.ObserverId, uf.TargetId });
        builder.HasIndex(uf => uf.TargetId);
    }
}

public sealed record PhotoDto(string Id, string Url, bool IsMain);

public sealed record UserProfileDto(
    string Id,
    string Username,
    string DisplayName,
    string? Bio,
    string? Image,
    bool Following,
    int FollowersCount,
    int FollowingCount,
    List<PhotoDto> Photos);

public sealed record FollowerProfileDto(
    string Id,
    string Username,
    string DisplayName,
    string? Bio,
    string? Image,
    int FollowersCount,
    int FollowingCount,
    bool Following);

public sealed record UserActivityItemDto(
    string Id,
    string Title,
    string Category,
    DateTimeOffset Date);

public sealed class StoredPhoto
{
    private StoredPhoto() { }

    public string Id { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = "image/jpeg";
    public byte[] Data { get; private set; } = [];
    public DateTimeOffset CreatedAtUtc { get; private set; } = DateTimeOffset.UtcNow;

    public static StoredPhoto Create(string id, string contentType, byte[] data)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(id, nameof(id));
        ArgumentException.ThrowIfNullOrWhiteSpace(contentType, nameof(contentType));
        ArgumentNullException.ThrowIfNull(data);

        return new StoredPhoto
        {
            Id = id.Trim(),
            ContentType = contentType.Trim(),
            Data = data,
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
    }
}

public sealed class StoredPhotoConfiguration : IEntityTypeConfiguration<StoredPhoto>
{
    public void Configure(EntityTypeBuilder<StoredPhoto> builder)
    {
        builder.ToTable("StoredPhotos");
        builder.HasKey(p => p.Id);
        builder.Property(p => p.ContentType).IsRequired().HasMaxLength(100);
        builder.Property(p => p.Data).IsRequired();
    }
}
