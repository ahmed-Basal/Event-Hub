using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevMeet.API.Features.Comments;

public sealed class Comment
{
    private Comment() { }

    public string Id { get; private set; } = string.Empty;
    public string Body { get; private set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; private set; } = DateTimeOffset.UtcNow;
    public string UserId { get; private set; } = string.Empty;
    public string ActivityId { get; private set; } = string.Empty;

    public static Comment Create(
        string activityId,
        string userId,
        string body,
        DateTimeOffset? createdAt = null,
        string? id = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(activityId, nameof(activityId));
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        ArgumentException.ThrowIfNullOrWhiteSpace(body, nameof(body));

        return new Comment
        {
            Id = string.IsNullOrWhiteSpace(id) ? Guid.NewGuid().ToString() : id.Trim(),
            ActivityId = activityId.Trim(),
            UserId = userId.Trim(),
            Body = body.Trim(),
            CreatedAt = createdAt?.ToUniversalTime() ?? DateTimeOffset.UtcNow
        };
    }

    public void EditBody(string newBody)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(newBody, nameof(newBody));
        Body = newBody.Trim();
    }
}

public sealed class CommentConfiguration : IEntityTypeConfiguration<Comment>
{
    public void Configure(EntityTypeBuilder<Comment> builder)
    {
        builder.ToTable("Comments");
        builder.HasKey(c => c.Id);
        builder.Property(c => c.Body).IsRequired().HasMaxLength(2000);
        builder.Property(c => c.UserId).IsRequired();
        builder.Property(c => c.ActivityId).IsRequired();
        builder.HasIndex(c => new { c.ActivityId, c.CreatedAt });
    }
}
