using DevMeet.API.Shared;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevMeet.API.Features.Activities;

public enum AttendanceToggleAction
{
    Rejected = 0,
    HostCancelled = 1,
    HostReactivated = 2,
    AttendeeLeft = 3,
    WaitlistLeft = 4,
    WaitlistJoined = 5,
    AttendeeJoined = 6
}

public sealed record AttendanceToggleResult(
    AttendanceToggleAction Action,
    string Message,
    string? PromotedUserId = null,
    string? HostUserId = null);

public sealed class Activity
{
    private readonly List<string> _tags = [];
    private readonly List<ActivityAttendee> _attendees = [];
    private readonly List<ActivityWaitlistEntry> _waitlist = [];

    private Activity() { }

    public string Id { get; private set; } = string.Empty;
    public string Title { get; private set; } = string.Empty;
    public string Slug { get; private set; } = string.Empty;
    public DateTimeOffset Date { get; private set; } = DateTimeOffset.UtcNow;
    public string Description { get; private set; } = string.Empty;
    public string Category { get; private set; } = string.Empty;
    public bool IsCancelled { get; private set; }
    public string City { get; private set; } = string.Empty;
    public string Venue { get; private set; } = string.Empty;
    public double Latitude { get; private set; }
    public double Longitude { get; private set; }
    public string Image { get; private set; } = string.Empty;
    public string Level { get; private set; } = "All Levels";
    public decimal Price { get; private set; }
    public string Currency { get; private set; } = "usd";
    public int? MaxCapacity { get; private set; }
    public DateTimeOffset? ReminderSentAtUtc { get; private set; }

    public bool IsFull => MaxCapacity.HasValue && _attendees.Count >= MaxCapacity.Value;

    public IReadOnlyCollection<string> Tags => _tags.AsReadOnly();
    public IReadOnlyCollection<ActivityAttendee> Attendees => _attendees.AsReadOnly();
    public IReadOnlyCollection<ActivityWaitlistEntry> Waitlist => _waitlist.AsReadOnly();

    public static Activity Create(
        string title,
        string description,
        string category,
        DateTimeOffset date,
        string city,
        string venue,
        double latitude,
        double longitude,
        string? image = null,
        string level = "All Levels",
        IEnumerable<string>? tags = null,
        string? id = null,
        decimal price = 0,
        string currency = "usd",
        int? maxCapacity = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(title, nameof(title));
        if (maxCapacity is <= 0)
            throw new ArgumentOutOfRangeException(nameof(maxCapacity), "MaxCapacity must be greater than zero when specified.");

        var activity = new Activity
        {
            Id = string.IsNullOrWhiteSpace(id) ? Guid.NewGuid().ToString() : id.Trim(),
            Title = title.Trim(),
            Slug = SlugHelper.GenerateSlug(title),
            Description = description?.Trim() ?? string.Empty,
            Category = category?.Trim() ?? string.Empty,
            Date = date.ToUniversalTime(),
            City = city?.Trim() ?? string.Empty,
            Venue = venue?.Trim() ?? string.Empty,
            Latitude = latitude,
            Longitude = longitude,
            Image = image?.Trim() ?? string.Empty,
            Level = string.IsNullOrWhiteSpace(level) ? "All Levels" : level.Trim(),
            Price = Math.Max(0, price),
            Currency = string.IsNullOrWhiteSpace(currency) ? "usd" : currency.Trim().ToLowerInvariant(),
            MaxCapacity = maxCapacity,
            IsCancelled = false
        };

        if (tags != null) activity.SetTags(tags);
        return activity;
    }

    public static string GenerateSlug(string? title) => SlugHelper.GenerateSlug(title);

    // ── Domain Validation Guards ──────────────────────────────────────────────

    public (bool Allowed, string? Reason) ValidateFreeJoin()
    {
        if (Price > 0)
            return (false, "This is a paid event. Please complete ticket checkout to attend.");

        if (IsCancelled)
            return (false, "Cannot join a cancelled activity.");

        if (Date < DateTimeOffset.UtcNow)
            return (false, "Cannot join a past activity.");

        return (true, null);
    }

    public (bool Allowed, string? Reason, int StatusCode) ValidatePaidCheckout(
        string userId,
        DateTimeOffset utcNow,
        int activePendingOrders = 0)
    {
        if (Price <= 0)
            return (false, "This activity is free.", 400);

        if (IsCancelled)
            return (false, "Cannot purchase a ticket for a cancelled activity.", 400);

        if (Date < utcNow)
            return (false, "Cannot purchase a ticket for a past activity.", 400);

        if (MaxCapacity.HasValue && _attendees.Count + Math.Max(0, activePendingOrders) >= MaxCapacity.Value)
            return (false, "This activity is sold out.", 409);

        if (_attendees.Any(a => a.UserId == userId))
            return (false, "You already have a ticket for this activity.", 409);

        return (true, null, 200);
    }

    public AttendanceToggleResult ToggleAttendance(string userId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        var cleanUserId = userId.Trim();
        var existing = _attendees.FirstOrDefault(a => a.UserId == cleanUserId);
        var hostId = _attendees.FirstOrDefault(a => a.IsHost)?.UserId;

        if (existing is not null)
        {
            if (existing.IsHost)
            {
                if (IsCancelled)
                {
                    Reactivate();
                    return new AttendanceToggleResult(AttendanceToggleAction.HostReactivated, "Activity reactivated.", HostUserId: hostId);
                }

                Cancel();
                return new AttendanceToggleResult(AttendanceToggleAction.HostCancelled, "Activity cancelled.", HostUserId: hostId);
            }

            if (Price > 0)
            {
                return new AttendanceToggleResult(
                    AttendanceToggleAction.Rejected,
                    "Paid tickets cannot be cancelled via RSVP toggle. Please request a refund.",
                    HostUserId: hostId);
            }

            RemoveAttendee(cleanUserId);
            var promotedUserId = PopNextWaitlistedUser();
            var leaveMessage = promotedUserId is not null
                ? "Attendance removed and next waitlisted user promoted."
                : "Attendance removed.";
            return new AttendanceToggleResult(AttendanceToggleAction.AttendeeLeft, leaveMessage, PromotedUserId: promotedUserId, HostUserId: hostId);
        }

        if (_waitlist.Any(w => w.UserId == cleanUserId))
        {
            LeaveWaitlist(cleanUserId);
            return new AttendanceToggleResult(AttendanceToggleAction.WaitlistLeft, "Removed from waitlist.", HostUserId: hostId);
        }

        var (allowed, reason) = ValidateFreeJoin();
        if (!allowed)
        {
            return new AttendanceToggleResult(AttendanceToggleAction.Rejected, reason!, HostUserId: hostId);
        }

        if (IsFull)
        {
            JoinWaitlist(cleanUserId);
            return new AttendanceToggleResult(
                AttendanceToggleAction.WaitlistJoined,
                "Activity is at capacity; you have been added to the waitlist.",
                HostUserId: hostId);
        }

        AddAttendee(cleanUserId, isHost: false);
        return new AttendanceToggleResult(AttendanceToggleAction.AttendeeJoined, "Attendance updated.", HostUserId: hostId);
    }

    // ── Participation & Waitlist ──────────────────────────────────────────────

    public ActivityAttendee AddAttendee(string userId, bool isHost = false, DateTimeOffset? dateJoined = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        var existing = _attendees.FirstOrDefault(a => a.UserId == userId);
        if (existing is not null) return existing;

        var attendee = ActivityAttendee.Create(userId, Id, isHost, dateJoined);
        _attendees.Add(attendee);
        return attendee;
    }

    public bool RemoveAttendee(string userId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        var attendee = _attendees.FirstOrDefault(a => a.UserId == userId);
        if (attendee is null || attendee.IsHost) return false;

        _attendees.Remove(attendee);
        return true;
    }

    public bool JoinWaitlist(string userId, DateTimeOffset? joinedAtUtc = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        var cleanId = userId.Trim();

        if (_attendees.Any(a => a.UserId == cleanId) || _waitlist.Any(w => w.UserId == cleanId))
            return false;

        _waitlist.Add(ActivityWaitlistEntry.Create(cleanId, Id, joinedAtUtc));
        return true;
    }

    public bool LeaveWaitlist(string userId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        var entry = _waitlist.FirstOrDefault(w => w.UserId == userId.Trim());
        if (entry is null) return false;

        _waitlist.Remove(entry);
        return true;
    }

    public string? PopNextWaitlistedUser()
    {
        if (IsFull || IsCancelled || Date < DateTimeOffset.UtcNow || _waitlist.Count == 0)
            return null;

        var next = _waitlist.OrderBy(w => w.JoinedAtUtc).First();
        _waitlist.Remove(next);
        AddAttendee(next.UserId, isHost: false);
        return next.UserId;
    }

    // ── Tags & Updates ────────────────────────────────────────────────────────

    public void AddTag(string tag)
    {
        if (string.IsNullOrWhiteSpace(tag)) return;
        var clean = tag.Trim().TrimStart('#');
        if (!_tags.Contains(clean, StringComparer.OrdinalIgnoreCase)) _tags.Add(clean);
    }

    public void RemoveTag(string tag)
    {
        if (string.IsNullOrWhiteSpace(tag)) return;
        var clean = tag.Trim().TrimStart('#');
        _tags.RemoveAll(t => string.Equals(t, clean, StringComparison.OrdinalIgnoreCase));
    }

    public void SetTags(IEnumerable<string> tags)
    {
        _tags.Clear();
        foreach (var tag in tags) AddTag(tag);
    }

    public void UpdateTitle(string newTitle)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(newTitle, nameof(newTitle));
        Title = newTitle.Trim();
        Slug = SlugHelper.GenerateSlug(newTitle);
    }

    public void UpdateImage(string? image) => Image = image?.Trim() ?? string.Empty;

    public void UpdateDetails(
        string title,
        string description,
        string category,
        DateTimeOffset date,
        string level,
        string? image = null,
        IEnumerable<string>? tags = null)
    {
        UpdateTitle(title);
        Description = description?.Trim() ?? string.Empty;
        Category = category?.Trim() ?? string.Empty;
        Date = date.ToUniversalTime();
        Level = string.IsNullOrWhiteSpace(level) ? "All Levels" : level.Trim();
        if (image != null) UpdateImage(image);
        if (tags != null) SetTags(tags);
    }

    public void UpdateLocation(string city, string venue, double latitude, double longitude)
    {
        City = city?.Trim() ?? string.Empty;
        Venue = venue?.Trim() ?? string.Empty;
        Latitude = latitude;
        Longitude = longitude;
    }

    public void UpdatePricing(decimal price, string currency = "usd")
    {
        Price = Math.Max(0, price);
        Currency = string.IsNullOrWhiteSpace(currency) ? "usd" : currency.Trim().ToLowerInvariant();
    }

    public (bool Allowed, string? Reason) ValidateCapacityUpdate(int? newMaxCapacity, int activePendingOrders = 0)
    {
        if (newMaxCapacity is <= 0)
            return (false, "MaxCapacity must be greater than zero.");

        var reservedSeats = _attendees.Count + Math.Max(0, activePendingOrders);
        if (newMaxCapacity.HasValue && newMaxCapacity.Value < reservedSeats)
        {
            return (false, $"MaxCapacity cannot be less than current attendees and active pending checkouts ({reservedSeats}).");
        }

        return (true, null);
    }

    public void UpdateCapacity(int? maxCapacity)
    {
        if (maxCapacity is <= 0)
            throw new ArgumentOutOfRangeException(nameof(maxCapacity), "MaxCapacity must be greater than zero.");

        MaxCapacity = maxCapacity;
    }

    public void MarkReminderSent()
    {
        ReminderSentAtUtc ??= DateTimeOffset.UtcNow;
    }

    public void Cancel()
    {
        if (IsCancelled) return;
        IsCancelled = true;
    }

    public void Reactivate()
    {
        if (!IsCancelled) return;
        IsCancelled = false;
    }
}

public sealed class ActivityAttendee
{
    private ActivityAttendee() { }

    public string UserId { get; private set; } = string.Empty;
    public string ActivityId { get; private set; } = string.Empty;
    public Activity Activity { get; private set; } = null!;
    public bool IsHost { get; private set; }
    public DateTimeOffset DateJoined { get; private set; } = DateTimeOffset.UtcNow;

    public static ActivityAttendee Create(
        string userId,
        string activityId,
        bool isHost = false,
        DateTimeOffset? dateJoined = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        ArgumentException.ThrowIfNullOrWhiteSpace(activityId, nameof(activityId));

        return new ActivityAttendee
        {
            UserId = userId.Trim(),
            ActivityId = activityId.Trim(),
            IsHost = isHost,
            DateJoined = dateJoined?.ToUniversalTime() ?? DateTimeOffset.UtcNow
        };
    }

    public void PromoteToHost() => IsHost = true;
    public void DemoteFromHost() => IsHost = false;
}

public sealed class ActivityWaitlistEntry
{
    private ActivityWaitlistEntry() { }

    public string ActivityId { get; private set; } = string.Empty;
    public string UserId { get; private set; } = string.Empty;
    public Activity Activity { get; private set; } = null!;
    public DateTimeOffset JoinedAtUtc { get; private set; } = DateTimeOffset.UtcNow;

    public static ActivityWaitlistEntry Create(string userId, string activityId, DateTimeOffset? joinedAtUtc = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(userId, nameof(userId));
        ArgumentException.ThrowIfNullOrWhiteSpace(activityId, nameof(activityId));

        return new ActivityWaitlistEntry
        {
            UserId = userId.Trim(),
            ActivityId = activityId.Trim(),
            JoinedAtUtc = joinedAtUtc?.ToUniversalTime() ?? DateTimeOffset.UtcNow
        };
    }
}

public sealed class ActivityConfiguration : IEntityTypeConfiguration<Activity>
{
    public void Configure(EntityTypeBuilder<Activity> builder)
    {
        builder.ToTable("Activities");
        builder.HasKey(a => a.Id);
        builder.Property(a => a.Id).HasColumnName("ID");

        builder.Property(a => a.Title).IsRequired().HasMaxLength(150);
        builder.Property(a => a.Slug).IsRequired().HasMaxLength(200);
        builder.Property(a => a.Description).IsRequired();
        builder.Property(a => a.Category).IsRequired().HasMaxLength(100);
        builder.Property(a => a.City).IsRequired().HasMaxLength(100);
        builder.Property(a => a.Venue).IsRequired().HasMaxLength(200);
        builder.Property(a => a.Level).IsRequired().HasMaxLength(50);
        builder.Property(a => a.Image).IsRequired();
        builder.Property(a => a.Price).HasPrecision(18, 2);
        builder.Property(a => a.Currency).IsRequired().HasMaxLength(10);

        builder.Property<List<string>>("_tags")
            .HasField("_tags")
            .HasColumnName("Tags")
            .IsRequired();
        builder.Ignore(a => a.Tags);

        builder.HasIndex(a => a.Slug).IsUnique();
        builder.HasIndex(a => a.Date);
        builder.HasIndex(a => a.Category);
        builder.HasIndex(a => new { a.IsCancelled, a.Date, a.Id }).HasDatabaseName("IX_Activities_IsCancelled_Date_Id");
        builder.HasIndex(a => new { a.City, a.Category, a.Date }).HasDatabaseName("IX_Activities_City_Category_Date");
        builder.HasIndex(a => new { a.Price, a.Date }).HasDatabaseName("IX_Activities_Price_Date");

        builder.Property<uint>("xmin").IsRowVersion();

        builder.HasMany(a => a.Attendees)
            .WithOne(aa => aa.Activity)
            .HasForeignKey(aa => aa.ActivityId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(a => a.Attendees).UsePropertyAccessMode(PropertyAccessMode.Field);

        builder.HasMany(a => a.Waitlist)
            .WithOne(w => w.Activity)
            .HasForeignKey(w => w.ActivityId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(a => a.Waitlist).UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

public sealed class ActivityAttendeeConfiguration : IEntityTypeConfiguration<ActivityAttendee>
{
    public void Configure(EntityTypeBuilder<ActivityAttendee> builder)
    {
        builder.ToTable("ActivityAttendees");
        builder.HasKey(aa => new { aa.ActivityId, aa.UserId });
        builder.HasIndex(aa => aa.UserId);
    }
}

public sealed class ActivityWaitlistConfiguration : IEntityTypeConfiguration<ActivityWaitlistEntry>
{
    public void Configure(EntityTypeBuilder<ActivityWaitlistEntry> builder)
    {
        builder.ToTable("ActivityWaitlistEntries");
        builder.HasKey(w => new { w.ActivityId, w.UserId });
        builder.HasIndex(w => new { w.ActivityId, w.JoinedAtUtc });
    }
}
