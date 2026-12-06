using System.Net;
using DevMeet.API.Features.Audit;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Payments.Commands;

public sealed class CheckInTicketRequest
{
    public string CheckInCode { get; init; } = string.Empty;
}

public sealed class CheckInTicketValidator : Validator<CheckInTicketRequest>
{
    public CheckInTicketValidator()
    {
        RuleFor(x => x.CheckInCode).NotEmpty();
    }
}

public sealed record CheckInTicketResult(
    string OrderId,
    string ActivityId,
    string AttendeeUserId,
    string AttendeeDisplayName,
    string CheckInCode,
    DateTimeOffset CheckedInAtUtc);

public sealed class CheckInTicketEndpoint(
    AppDbContext db,
    ICurrentUser currentUser,
    IAuditLogger auditLogger)
    : Endpoint<CheckInTicketRequest, ApiResponse<CheckInTicketResult>>
{
    public override void Configure()
    {
        Post("/api/payments/check-in");
        Roles(AppRoles.Admin, AppRoles.Organizer);
    }

    public override async Task HandleAsync(CheckInTicketRequest req, CancellationToken ct)
    {
        var code = req.CheckInCode.Trim();
        var order = await db.TicketOrders.FirstOrDefaultAsync(o => o.CheckInCode == code, ct);
        if (order is null)
        {
            await Send.ResponseAsync(ApiResponse<CheckInTicketResult>.Fail(HttpStatusCode.NotFound, "Ticket code not found."), 404, ct);
            return;
        }

        var isAdmin = HttpContext.User.IsInRole(AppRoles.Admin);
        var isHost = await db.ActivityAttendees.AsNoTracking()
            .AnyAsync(a => a.ActivityId == order.ActivityId && a.UserId == currentUser.UserId && a.IsHost, ct);

        if (!isAdmin && !isHost)
        {
            await Send.ForbiddenAsync(ct);
            return;
        }

        try
        {
            order.CheckIn(currentUser.UserId);
            auditLogger.Stage(
                "TicketCheckedIn",
                "TicketOrder",
                order.Id,
                new { order.ActivityId, order.UserId, order.CheckInCode });
            await db.SaveChangesAsync(ct);
        }
        catch (InvalidOperationException ex)
        {
            await Send.ResponseAsync(ApiResponse<CheckInTicketResult>.Fail(HttpStatusCode.BadRequest, ex.Message), 400, ct);
            return;
        }
        catch (DbUpdateConcurrencyException)
        {
            await Send.ResponseAsync(
                ApiResponse<CheckInTicketResult>.Fail(HttpStatusCode.Conflict, "This ticket was already checked in or modified concurrently. Please refresh."),
                409,
                ct);
            return;
        }

        var attendee = await db.Users.AsNoTracking()
            .Where(u => u.Id == order.UserId)
            .Select(u => new { u.DisplayName, u.UserName })
            .FirstOrDefaultAsync(ct);

        var result = new CheckInTicketResult(
            order.Id,
            order.ActivityId,
            order.UserId,
            attendee?.DisplayName ?? attendee?.UserName ?? "Attendee",
            order.CheckInCode!,
            order.CheckedInAtUtc!.Value);

        await Send.OkAsync(ApiResponse<CheckInTicketResult>.Ok(result, "Ticket checked in successfully."), ct);
    }
}
