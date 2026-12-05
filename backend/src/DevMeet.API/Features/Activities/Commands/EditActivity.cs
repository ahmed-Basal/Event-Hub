using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
using FastEndpoints;
using FluentValidation;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Commands;

public sealed class EditActivityRequest
{
    public string Id { get; init; } = string.Empty;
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

public sealed class EditActivityValidator : Validator<EditActivityRequest>
{
    public EditActivityValidator()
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

public sealed class EditActivityEndpoint(
    AppDbContext db,
    ICurrentUser currentUser,
    INotificationService notifications,
    IOutputCacheStore outputCache)
    : Endpoint<EditActivityRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Put("/api/activities/{id}");
        Policies(IsHostRequirement.PolicyName);
    }

    public override async Task HandleAsync(EditActivityRequest req, CancellationToken ct)
    {
        var activity = await db.Activities.Include(a => a.Attendees)
            .FirstOrDefaultAsync(a => a.Id == req.Id || a.Slug == req.Id, ct);

        if (activity is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Activity not found."), 404, ct);
            return;
        }

        if (req.MaxCapacity.HasValue && req.MaxCapacity.Value < activity.Attendees.Count)
        {
            await Send.ResponseAsync(
                ApiResponse<string>.Fail(HttpStatusCode.BadRequest, $"MaxCapacity cannot be less than current attendees ({activity.Attendees.Count})."),
                400,
                ct);
            return;
        }

        activity.UpdateDetails(req.Title, req.Description, req.Category, req.Date, req.Level, req.Image, req.Tags);
        activity.UpdateLocation(req.City, req.Venue, req.Latitude, req.Longitude);
        activity.UpdatePricing(req.Price, req.Currency);
        activity.UpdateCapacity(req.MaxCapacity);

        await db.SaveChangesAsync(ct);

        var recipientIds = activity.Attendees.Select(a => a.UserId).ToList();
        await notifications.SendToManyAsync(
            recipientIds,
            NotificationType.ActivityUpdated,
            $"Event '{activity.Title}' details have been updated.",
            currentUser.UserId,
            $"/activities/{activity.Id}",
            ct);

        await outputCache.EvictByTagAsync("activities", ct);
        await Send.OkAsync(ApiResponse<string>.Ok(activity.Id), ct);
    }
}
