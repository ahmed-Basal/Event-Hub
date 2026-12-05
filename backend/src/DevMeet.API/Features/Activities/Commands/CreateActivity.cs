using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using FluentValidation;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Commands;

public sealed class CreateActivityRequest
{
    public string Title { get; init; } = string.Empty;
    public string Description { get; init; } = string.Empty;
    public string Category { get; init; } = string.Empty;
    public DateTimeOffset Date { get; init; }
    public string City { get; init; } = string.Empty;
    public string Venue { get; init; } = string.Empty;
    public double Latitude { get; init; }
    public double Longitude { get; init; }
    public string? Image { get; init; }
    public string Level { get; init; } = "All Levels";
    public List<string>? Tags { get; init; }
    public decimal Price { get; init; }
    public string Currency { get; init; } = "usd";
    public int? MaxCapacity { get; init; }
}

public sealed class CreateActivityValidator : Validator<CreateActivityRequest>
{
    public CreateActivityValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Description).NotEmpty();
        RuleFor(x => x.Category).NotEmpty().MaximumLength(100);
        RuleFor(x => x.City).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Venue).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Level).MaximumLength(50);
        RuleFor(x => x.Latitude).InclusiveBetween(-90, 90);
        RuleFor(x => x.Longitude).InclusiveBetween(-180, 180);
        RuleFor(x => x.Currency).NotEmpty().MaximumLength(10);
        RuleFor(x => x.Image)
            .Must(url =>
                (Uri.TryCreate(url, UriKind.Absolute, out var uri) &&
                 (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)) ||
                ((url!.StartsWith("/api/proxy/profiles/photos/", StringComparison.Ordinal) ||
                  url.StartsWith("/images/", StringComparison.Ordinal)) &&
                 !url.Contains("..", StringComparison.Ordinal) &&
                 !url.Contains('\\', StringComparison.Ordinal) &&
                 !url.Any(char.IsWhiteSpace)))
            .When(x => !string.IsNullOrWhiteSpace(x.Image))
            .WithMessage("Image must be a valid http(s) URL or an uploaded DevMeet image.");
        RuleFor(x => x.Price).GreaterThanOrEqualTo(0);
        RuleFor(x => x.MaxCapacity).GreaterThan(0).When(x => x.MaxCapacity.HasValue);
        RuleFor(x => x.Tags).Must(t => t == null || t.Count <= 20).WithMessage("At most 20 tags are allowed.");
    }
}

public sealed class CreateActivityEndpoint(
    AppDbContext db,
    ICurrentUser currentUser,
    IOutputCacheStore outputCache,
    DevMeetMetrics? metrics = null)
    : Endpoint<CreateActivityRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Post("/api/activities");
        Roles(AppRoles.Admin, AppRoles.Organizer);
    }

    public override async Task HandleAsync(CreateActivityRequest req, CancellationToken ct)
    {
        var activity = Activity.Create(
            req.Title,
            req.Description,
            req.Category,
            req.Date,
            req.City,
            req.Venue,
            req.Latitude,
            req.Longitude,
            req.Image,
            req.Level,
            req.Tags,
            price: req.Price,
            currency: req.Currency,
            maxCapacity: req.MaxCapacity);

        activity.AddAttendee(currentUser.UserId, isHost: true);

        if (string.IsNullOrWhiteSpace(activity.Slug) ||
            await db.Activities.AnyAsync(a => a.Slug == activity.Slug, ct))
        {
            var baseSlug = string.IsNullOrWhiteSpace(activity.Slug) ? "activity" : activity.Slug;
            var suffix = activity.Id[..Math.Min(6, activity.Id.Length)];
            activity.UpdateTitle($"{req.Title.Trim()} {suffix}");
        }

        db.Activities.Add(activity);
        await db.SaveChangesAsync(ct);
        metrics?.RecordActivityCreated(activity.Category);
        await outputCache.EvictByTagAsync("activities", ct);

        await Send.OkAsync(ApiResponse<string>.Ok(activity.Id), ct);
    }
}
