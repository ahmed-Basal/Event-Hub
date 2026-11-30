using DevMeet.API.Features.Identity;
using FastEndpoints;

namespace DevMeet.API.Features.Notifications.Commands;

public sealed record SseTicketResponse(string Ticket);

public sealed class CreateSseTicketEndpoint(SseNotificationBroker broker, ICurrentUser currentUser)
    : EndpointWithoutRequest<SseTicketResponse>
{
    public override void Configure()
    {
        Post("/api/notifications/ticket");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var ticket = await broker.CreateTicketAsync(currentUser.UserId, ct);
        await Send.OkAsync(new SseTicketResponse(ticket), ct);
    }
}
