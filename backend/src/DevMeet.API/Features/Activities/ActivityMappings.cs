using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities;

public sealed record AttendeeDto(
    string Username,
    string DisplayName,
    string? Bio,
    string? Image,
    bool IsHost,
    bool Following,
    int FollowersCount,
    int FollowingCount);

public sealed record ActivityDto(
    string ID,
    string Title,
    string Slug,
    DateTimeOffset Date,
    string Description,
    string Category,
    bool IsCancelled,
    string City,
    string Venue,
    double Latitude,
    double Longitude,
    string Image,
    string Level,
    decimal Price,
    string Currency,
    int HotScore,
    int? MaxCapacity,
    int WaitlistCount,
    bool IsWaitlisted,
    List<string> Tags,
    string? HostUsername,
    string? HostDisplayName,
    List<AttendeeDto> Attendees);

public static class ActivityMappings
{
    public static async Task<List<ActivityDto>> MapPagedActivitiesToDtosAsync(
        IReadOnlyList<Activity> activities,
        AppDbContext db,
        string? currentUserId,
        CancellationToken ct)
    {
        if (activities.Count == 0) return [];

        var activityIds = activities.Select(a => a.Id).ToList();

        var attendeeRows = await db.ActivityAttendees.AsNoTracking()
            .Where(att => activityIds.Contains(att.ActivityId))
            .Select(att => new { att.ActivityId, att.UserId, att.IsHost })
            .ToListAsync(ct);

        var waitlistRows = await db.ActivityWaitlistEntries.AsNoTracking()
            .Where(w => activityIds.Contains(w.ActivityId))
            .Select(w => new { w.ActivityId, w.UserId })
            .ToListAsync(ct);

        var allUserIds = attendeeRows.Select(x => x.UserId).Distinct().ToList();
        var (users, followers, following, followedByMe) = await LoadUserSocialContextAsync(db, allUserIds, currentUserId, ct);

        var attendeesByActivity = attendeeRows
            .GroupBy(x => x.ActivityId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var waitlistByActivity = waitlistRows
            .GroupBy(x => x.ActivityId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.UserId).ToList());

        return activities.Select(a =>
        {
            var rawAttendees = attendeesByActivity.GetValueOrDefault(a.Id) ?? [];
            var attendees = rawAttendees.Select(att =>
            {
                users.TryGetValue(att.UserId, out var u);
                return new AttendeeDto(
                    u.UserName ?? string.Empty,
                    u.DisplayName ?? "User",
                    u.Bio,
                    u.Picture,
                    att.IsHost,
                    followedByMe.Contains(att.UserId),
                    followers.GetValueOrDefault(att.UserId, 0),
                    following.GetValueOrDefault(att.UserId, 0));
            }).ToList();

            var host = attendees.FirstOrDefault(x => x.IsHost);
            var waitlistedUsers = waitlistByActivity.GetValueOrDefault(a.Id) ?? [];
            var isWaitlisted = !string.IsNullOrWhiteSpace(currentUserId) && waitlistedUsers.Contains(currentUserId);

            return new ActivityDto(
                a.Id,
                a.Title,
                a.Slug,
                a.Date,
                a.Description,
                a.Category,
                a.IsCancelled,
                a.City,
                a.Venue,
                a.Latitude,
                a.Longitude,
                a.Image,
                a.Level,
                a.Price,
                a.Currency,
                attendees.Count,
                a.MaxCapacity,
                waitlistedUsers.Count,
                isWaitlisted,
                a.Tags.ToList(),
                host?.Username,
                host?.DisplayName,
                attendees);
        }).ToList();
    }

    public static async Task<List<ActivityDto>> MapToDtosAsync(
        IReadOnlyList<Activity> activities,
        AppDbContext db,
        string? currentUserId,
        CancellationToken ct)
    {
        if (activities.Count == 0) return [];

        var allUserIds = activities
            .SelectMany(a => a.Attendees.Select(att => att.UserId))
            .Distinct()
            .ToList();

        var (users, followers, following, followedByMe) = await LoadUserSocialContextAsync(db, allUserIds, currentUserId, ct);

        return activities.Select(a =>
        {
            var attendees = a.Attendees.Select(att =>
            {
                users.TryGetValue(att.UserId, out var u);
                return new AttendeeDto(
                    u.UserName ?? string.Empty,
                    u.DisplayName ?? "User",
                    u.Bio,
                    u.Picture,
                    att.IsHost,
                    followedByMe.Contains(att.UserId),
                    followers.GetValueOrDefault(att.UserId, 0),
                    following.GetValueOrDefault(att.UserId, 0));
            }).ToList();

            var host = attendees.FirstOrDefault(x => x.IsHost);
            var isWaitlisted = !string.IsNullOrWhiteSpace(currentUserId) && a.Waitlist.Any(w => w.UserId == currentUserId);

            return new ActivityDto(
                a.Id,
                a.Title,
                a.Slug,
                a.Date,
                a.Description,
                a.Category,
                a.IsCancelled,
                a.City,
                a.Venue,
                a.Latitude,
                a.Longitude,
                a.Image,
                a.Level,
                a.Price,
                a.Currency,
                attendees.Count,
                a.MaxCapacity,
                a.Waitlist.Count,
                isWaitlisted,
                a.Tags.ToList(),
                host?.Username,
                host?.DisplayName,
                attendees);
        }).ToList();
    }

    private static async Task<(
        Dictionary<string, (string UserName, string DisplayName, string? Bio, string? Picture)> Users,
        Dictionary<string, int> Followers,
        Dictionary<string, int> Following,
        HashSet<string> FollowedByMe)> LoadUserSocialContextAsync(
        AppDbContext db,
        List<string> allUserIds,
        string? currentUserId,
        CancellationToken ct)
    {
        var users = allUserIds.Count == 0
            ? new Dictionary<string, (string UserName, string DisplayName, string? Bio, string? Picture)>()
            : await db.Users.AsNoTracking()
                .Where(u => allUserIds.Contains(u.Id))
                .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Bio, u.Picture })
                .ToDictionaryAsync(u => u.Id, u => (u.UserName, u.DisplayName, u.Bio, u.Picture), ct);

        var followers = allUserIds.Count == 0
            ? new Dictionary<string, int>()
            : await db.UserFollowings.AsNoTracking()
                .Where(f => allUserIds.Contains(f.TargetId))
                .GroupBy(f => f.TargetId)
                .Select(g => new { UserId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

        var following = allUserIds.Count == 0
            ? new Dictionary<string, int>()
            : await db.UserFollowings.AsNoTracking()
                .Where(f => allUserIds.Contains(f.ObserverId))
                .GroupBy(f => f.ObserverId)
                .Select(g => new { UserId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

        HashSet<string> followedByMe = [];
        if (!string.IsNullOrWhiteSpace(currentUserId) && allUserIds.Count > 0)
        {
            followedByMe = (await db.UserFollowings.AsNoTracking()
                .Where(f => f.ObserverId == currentUserId && allUserIds.Contains(f.TargetId))
                .Select(f => f.TargetId)
                .ToListAsync(ct)).ToHashSet();
        }

        return (users, followers, following, followedByMe);
    }
}
