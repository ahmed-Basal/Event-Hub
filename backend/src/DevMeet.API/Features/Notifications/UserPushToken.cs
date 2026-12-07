using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevMeet.API.Features.Notifications;

public sealed class UserPushToken
{
    private UserPushToken() { }

    public string Id { get; private set; } = string.Empty;
    public string UserId { get; private set; } = string.Empty;
    public string Token { get; private set; } = string.Empty;
    public string Platform { get; private set; } = string.Empty;
    public string? DeviceName { get; private set; }
    public DateTimeOffset CreatedAtUtc { get; private set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAtUtc { get; private set; } = DateTimeOffset.UtcNow;

    public static bool IsValidExpoPushToken(string? token)
    {
        if (string.IsNullOrWhiteSpace(token)) return false;
        var trimmed = token.Trim();
        if (trimmed.Length is < 18 or > 255) return false;
        return (trimmed.StartsWith("ExponentPushToken[", StringComparison.Ordinal) ||
                trimmed.StartsWith("ExpoPushToken[", StringComparison.Ordinal)) &&
               trimmed.EndsWith(']');
    }

    public static UserPushToken Create(string userId, string token, string platform, string? deviceName = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        ArgumentException.ThrowIfNullOrWhiteSpace(token, nameof(token));
        ArgumentException.ThrowIfNullOrWhiteSpace(platform, nameof(platform));

        var normalizedPlatform = platform.Trim().ToLowerInvariant();
        if (normalizedPlatform is not ("ios" or "android"))
            throw new ArgumentException("Platform must be 'ios' or 'android'.", nameof(platform));

        var now = DateTimeOffset.UtcNow;
        return new UserPushToken
        {
            Id = Guid.NewGuid().ToString(),
            UserId = userId.Trim(),
            Token = token.Trim(),
            Platform = normalizedPlatform,
            DeviceName = string.IsNullOrWhiteSpace(deviceName) ? null : deviceName.Trim()[..Math.Min(deviceName.Trim().Length, 128)],
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };
    }

    public void Reassign(string userId, string platform, string? deviceName = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        ArgumentException.ThrowIfNullOrWhiteSpace(platform, nameof(platform));

        var normalizedPlatform = platform.Trim().ToLowerInvariant();
        if (normalizedPlatform is not ("ios" or "android"))
            throw new ArgumentException("Platform must be 'ios' or 'android'.", nameof(platform));

        UserId = userId.Trim();
        Platform = normalizedPlatform;
        DeviceName = string.IsNullOrWhiteSpace(deviceName) ? DeviceName : deviceName.Trim()[..Math.Min(deviceName.Trim().Length, 128)];
        UpdatedAtUtc = DateTimeOffset.UtcNow;
    }
}

public sealed class UserPushTokenConfiguration : IEntityTypeConfiguration<UserPushToken>
{
    public void Configure(EntityTypeBuilder<UserPushToken> builder)
    {
        builder.ToTable("UserPushTokens");
        builder.HasKey(t => t.Id);
        builder.Property(t => t.Id).HasMaxLength(64);
        builder.Property(t => t.UserId).HasMaxLength(128).IsRequired();
        builder.Property(t => t.Token).HasMaxLength(255).IsRequired();
        builder.Property(t => t.Platform).HasMaxLength(32).IsRequired();
        builder.Property(t => t.DeviceName).HasMaxLength(128);
        builder.HasIndex(t => t.Token).IsUnique();
        builder.HasIndex(t => t.UserId);
    }
}
