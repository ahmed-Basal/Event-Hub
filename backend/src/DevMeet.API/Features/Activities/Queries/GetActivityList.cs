using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Queries;

public sealed class GetActivityListRequest
{
    [QueryParam] public int? PageNumber { get; init; }
    [QueryParam] public int? PageSize { get; init; }
    [QueryParam] public string? Cursor { get; init; }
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
        var isNpgsql = db.Database.IsNpgsql();

        // Projection-first query: no outer Include(Attendees/Waitlist) joins.
        var query = db.Activities.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(req.Category) && !req.Category.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var normalizedCat = req.Category.Trim().ToLowerInvariant();
            if (normalizedCat is "security" or "cybersecurity")
            {
                query = isNpgsql
                    ? query.Where(a => EF.Functions.ILike(a.Category, "security") || EF.Functions.ILike(a.Category, "cybersecurity"))
                    : query.Where(a => a.Category == "security" || a.Category == "cybersecurity");
            }
            else if (normalizedCat is "data" or "dataanalysis")
            {
                query = isNpgsql
                    ? query.Where(a => EF.Functions.ILike(a.Category, "data") || EF.Functions.ILike(a.Category, "dataanalysis"))
                    : query.Where(a => a.Category == "data" || a.Category == "dataanalysis");
            }
            else
            {
                var escapedCategory = ActivitySearchHelper.EscapeLikePattern(req.Category);
                query = isNpgsql
                    ? query.Where(a => EF.Functions.ILike(a.Category, escapedCategory, @"\"))
                    : query.Where(a => a.Category == req.Category.Trim());
            }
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
            var tsQuery = isNpgsql ? ActivitySearchHelper.BuildPrefixTsQuery(req.Search) : null;
            if (isNpgsql && tsQuery is not null)
            {
                query = query.Where(a =>
                    EF.Functions.ToTsVector("simple", a.Title + " " + a.Description + " " + a.City + " " + a.Venue + " " + a.Category)
                        .Matches(EF.Functions.ToTsQuery("simple", tsQuery)));
            }
            else
            {
                var pattern = $"%{ActivitySearchHelper.EscapeLikePattern(req.Search)}%";
                if (isNpgsql)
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
        }

        if (!string.IsNullOrWhiteSpace(req.City) && !req.City.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var escapedCity = ActivitySearchHelper.EscapeLikePattern(req.City);
            query = isNpgsql
                ? query.Where(a => EF.Functions.ILike(a.City, escapedCity, @"\"))
                : query.Where(a => a.City == req.City.Trim());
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

        var size = Math.Clamp(req.PageSize ?? 20, 1, 50);
        var normalizedSort = req.SortBy?.ToLowerInvariant();
        var isDefaultDateSort = string.IsNullOrWhiteSpace(normalizedSort) || normalizedSort == "date";

        if (!string.IsNullOrWhiteSpace(req.Cursor) && isDefaultDateSort)
        {
            if (!ActivityCursor.TryDecode(req.Cursor, out var cursorDate, out var cursorId))
            {
                await Send.ResponseAsync(
                    ApiResponse<List<ActivityDto>>.Fail(HttpStatusCode.BadRequest, "Invalid pagination cursor."),
                    400,
                    ct);
                return;
            }

            var seekRows = await query
                .Where(a => a.Date > cursorDate || (a.Date == cursorDate && string.Compare(a.Id, cursorId) > 0))
                .OrderBy(a => a.Date)
                .ThenBy(a => a.Id)
                .Take(size + 1)
                .ToListAsync(ct);

            var hasMore = seekRows.Count > size;
            var pageEntities = hasMore ? seekRows.Take(size).ToList() : seekRows;
            var nextCursor = hasMore && pageEntities.Count > 0
                ? ActivityCursor.Encode(pageEntities[^1].Date, pageEntities[^1].Id)
                : null;

            var seekDtos = await ActivityMappings.MapPagedActivitiesToDtosAsync(pageEntities, db, userId, ct);
            var seekMeta = new PaginationMeta(
                CurrentPage: 1,
                PageSize: size,
                TotalCount: pageEntities.Count,
                TotalPages: hasMore ? 2 : 1,
                NextCursor: nextCursor,
                HasMore: hasMore);

            await Send.OkAsync(ApiResponse<List<ActivityDto>>.Ok(seekDtos, meta: seekMeta), ct);
            return;
        }

        var nowUtc = DateTimeOffset.UtcNow;
        query = normalizedSort switch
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
        var totalCount = await query.CountAsync(ct);
        var entities = await query.Skip((page - 1) * size).Take(size).ToListAsync(ct);
        var dtos = await ActivityMappings.MapPagedActivitiesToDtosAsync(entities, db, userId, ct);
        var totalPages = Math.Max(1, (int)Math.Ceiling(totalCount / (double)size));
        var offsetHasMore = page * size < totalCount;
        var offsetNextCursor = isDefaultDateSort && offsetHasMore && entities.Count > 0
            ? ActivityCursor.Encode(entities[^1].Date, entities[^1].Id)
            : null;
        var meta = new PaginationMeta(page, size, totalCount, totalPages, offsetNextCursor, offsetHasMore);

        await Send.OkAsync(ApiResponse<List<ActivityDto>>.Ok(dtos, meta: meta), ct);
    }
}
