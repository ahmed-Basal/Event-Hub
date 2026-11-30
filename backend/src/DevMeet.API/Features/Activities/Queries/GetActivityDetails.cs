using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Activities.Queries;

public sealed class GetActivityDetailsRequest
{
    public string Id { get; init; } = string.Empty;
}

public sealed class GetActivityDetailsEndpoint(
    AppDbContext db,
    ICurrentUser currentUser)
    : Endpoint<GetActivityDetailsRequest, ApiResponse<ActivityDto>>
{
    public override void Configure()
    {
        Get("/api/activities/{id}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetActivityDetailsRequest req, CancellationToken ct)
    {
        var activity = await db.Activities.AsNoTracking()
            .Include(a => a.Attendees)
            .Include(a => a.Waitlist)
            .FirstOrDefaultAsync(a => a.Id == req.Id || a.Slug == req.Id, ct);

        if (activity is null)
        {
            await Send.ResponseAsync(ApiResponse<ActivityDto>.Fail(HttpStatusCode.NotFound, "Activity not found."), 404, ct);
            return;
        }

        var dtos = await ActivityMappings.MapToDtosAsync([activity], db, currentUser.UserIdOrNull, ct);
        await Send.OkAsync(ApiResponse<ActivityDto>.Ok(dtos[0]), ct);
    }
}
