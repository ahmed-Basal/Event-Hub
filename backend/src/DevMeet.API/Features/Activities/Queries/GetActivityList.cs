using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Queries;

public sealed class GetActivityListRequest
{
    [QueryParam] public int? PageNumber { get; init; }
    [QueryParam] public int? PageSize { get; init; }
    [QueryParam] public string? Category { get; init; }
    [QueryParam] public string? Status { get; init; }
    [QueryParam] public DateTimeOffset? Date { get; init; }
    [QueryParam] public DateTimeOffset? StartDate { get; init; }
    [QueryParam] public string? Filter { get; init; }
    [QueryParam] public string? Search { get; init; }
    [QueryParam] public string? City { get; init; }
    [QueryParam] public string? Pricing { get; init; }
    [QueryParam] public string? SortBy { get; init; }
}

public sealed class GetActivityListEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : Endpoint<GetActivityListRequest, ApiResponse<List<ActivityDto>>>
{
    public override void Configure()
    {
        Get("/api/activities");
        AllowAnonymous();
        Options(x => x.CacheOutput("PublicEvents"));
    }

    public override async Task HandleAsync(GetActivityListRequest req, CancellationToken ct)
    {
        var userId = currentUser.UserIdOrNull;
        var query = db.Activities.AsNoTracking()
            .Include(a => a.Attendees)
            .Include(a => a.Waitlist)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(req.Category) && !req.Category.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var cat = req.Category.Trim().ToLower();
            if (cat is "security" or "cybersecurity")
                query = query.Where(a => a.Category.ToLower() == "security" || a.Category.ToLower() == "cybersecurity");
            else if (cat is "data" or "dataanalysis")
                query = query.Where(a => a.Category.ToLower() == "data" || a.Category.ToLower() == "dataanalysis");
            else
                query = query.Where(a => a.Category.ToLower() == cat);
        }

        if (!string.IsNullOrWhiteSpace(req.Status) && req.Status.Equals("hosting", StringComparison.OrdinalIgnoreCase))
            query = query.Where(a => !a.IsCancelled);

        if (!string.IsNullOrWhiteSpace(req.Filter) && !string.IsNullOrWhiteSpace(userId))
        {
            switch (req.Filter.ToLowerInvariant())
            {
                case "isgoing":
                    query = query.Where(a => a.Attendees.Any(x => x.UserId == userId));
                    break;
                case "ishost":
                    query = query.Where(a => a.Attendees.Any(x => x.UserId == userId && x.IsHost));
                    break;
                case "isfollowing":
                    query = query.Where(a => a.Attendees.Any(x =>
                        db.UserFollowings.Any(f => f.ObserverId == userId && f.TargetId == x.UserId)));
                    break;
            }
        }

        if (req.Date.HasValue)
        {
            var startOfDay = new DateTimeOffset(req.Date.Value.UtcDateTime.Date, TimeSpan.Zero);
            var endOfDay = startOfDay.AddDays(1);
            query = query.Where(a => a.Date >= startOfDay && a.Date < endOfDay);
        }

        if (req.StartDate.HasValue)
            query = query.Where(a => a.Date >= req.StartDate.Value);

        if (!string.IsNullOrWhiteSpace(req.Search))
        {
            var escaped = req.Search.Trim()
                .Replace(@"\", @"\\")
                .Replace("%", @"\%")
                .Replace("_", @"\_");
            var pattern = $"%{escaped}%";
            if (db.Database.IsNpgsql())
            {
                query = query.Where(a =>
                    EF.Functions.ILike(a.Title, pattern, @"\") ||
                    EF.Functions.ILike(a.Description, pattern, @"\") ||
                    EF.Functions.ILike(a.City, pattern, @"\") ||
                    EF.Functions.ILike(a.Venue, pattern, @"\") ||
                    EF.Functions.ILike(a.Category, pattern, @"\"));
            }
            else
            {
                query = query.Where(a =>
                    EF.Functions.Like(a.Title, pattern, @"\") ||
                    EF.Functions.Like(a.Description, pattern, @"\") ||
                    EF.Functions.Like(a.City, pattern, @"\") ||
                    EF.Functions.Like(a.Venue, pattern, @"\") ||
                    EF.Functions.Like(a.Category, pattern, @"\"));
            }
        }

        if (!string.IsNullOrWhiteSpace(req.City) && !req.City.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var city = req.City.Trim().ToLower();
            query = query.Where(a => a.City.ToLower() == city);
        }

        if (!string.IsNullOrWhiteSpace(req.Pricing) && !req.Pricing.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            query = req.Pricing.ToLowerInvariant() switch
            {
                "free" => query.Where(a => a.Price <= 0),
                "paid" => query.Where(a => a.Price > 0),
                _ => query
            };
        }

        var nowUtc = DateTimeOffset.UtcNow;
        query = (req.SortBy?.ToLowerInvariant()) switch
        {
            "hot" => query
                .OrderByDescending(a => !a.IsCancelled && a.Date >= nowUtc)
                .ThenBy(a => a.Date)
                .ThenBy(a => a.Id),
            "popular" => query.OrderByDescending(a => a.Attendees.Count).ThenBy(a => a.Date).ThenBy(a => a.Id),
            "price_asc" => query.OrderBy(a => a.Price).ThenBy(a => a.Date).ThenBy(a => a.Id),
            "price_desc" => query.OrderByDescending(a => a.Price).ThenBy(a => a.Date).ThenBy(a => a.Id),
            _ => query.OrderBy(a => a.Date).ThenBy(a => a.Id)
        };

        var page = Math.Max(1, req.PageNumber ?? 1);
        var size = Math.Clamp(req.PageSize ?? 20, 1, 50);
        var totalCount = await query.CountAsync(ct);
        var entities = await query.Skip((page - 1) * size).Take(size).ToListAsync(ct);
        var dtos = await ActivityMappings.MapToDtosAsync(entities, db, userId, ct);
        var meta = new PaginationMeta(page, size, totalCount, Math.Max(1, (int)Math.Ceiling(totalCount / (double)size)));

        await Send.OkAsync(ApiResponse<List<ActivityDto>>.Ok(dtos, meta: meta), ct);
    }
}
