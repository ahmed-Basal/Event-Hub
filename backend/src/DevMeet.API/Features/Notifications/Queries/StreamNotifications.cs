using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using FastEndpoints;

namespace DevMeet.API.Features.Notifications.Queries;

public sealed class StreamNotificationsRequest
{
    [QueryParam] public string Ticket { get; init; } = string.Empty;
}

public sealed class StreamNotificationsEndpoint(SseNotificationBroker broker)
    : Endpoint<StreamNotificationsRequest>
{
    private static readonly TimeSpan HeartbeatInterval = TimeSpan.FromSeconds(25);

    public override void Configure()
    {
        Get("/api/notifications/stream");
        AllowAnonymous();
    }

    public override async Task HandleAsync(StreamNotificationsRequest req, CancellationToken ct)
    {
        var userId = await broker.RedeemTicketAsync(req.Ticket, ct);
        if (string.IsNullOrWhiteSpace(userId))
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        HttpContext.Response.Headers.CacheControl = "no-store, no-cache";
        HttpContext.Response.Headers["Referrer-Policy"] = "no-referrer";
        HttpContext.Response.Headers["X-Accel-Buffering"] = "no";

        await TypedResults.ServerSentEvents(StreamEventsAsync(userId, ct)).ExecuteAsync(HttpContext);
    }

    private async IAsyncEnumerable<SseItem<NotificationDto?>> StreamEventsAsync(
        string userId,
        [EnumeratorCancellation] CancellationToken ct)
    {
        yield return new SseItem<NotificationDto?>(null, eventType: "connected");

        using var streamCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        var enumerator = broker.SubscribeAsync(userId, streamCts.Token).GetAsyncEnumerator(streamCts.Token);
        Task<bool>? moveNextTask = null;

        try
        {
            moveNextTask = enumerator.MoveNextAsync().AsTask();

            while (!streamCts.IsCancellationRequested)
            {
                using var heartbeatCts = CancellationTokenSource.CreateLinkedTokenSource(streamCts.Token);
                var heartbeatTask = Task.Delay(HeartbeatInterval, heartbeatCts.Token);
                var completed = await Task.WhenAny(moveNextTask, heartbeatTask);

                if (completed == heartbeatTask)
                {
                    if (streamCts.IsCancellationRequested) yield break;
                    yield return new SseItem<NotificationDto?>(null, eventType: "ping");
                    continue;
                }

                await heartbeatCts.CancelAsync();

                bool hasItem;
                try
                {
                    hasItem = await moveNextTask;
                }
                catch (OperationCanceledException)
                {
                    yield break;
                }

                if (!hasItem) yield break;

                yield return new SseItem<NotificationDto?>(enumerator.Current, eventType: "notification");
                moveNextTask = enumerator.MoveNextAsync().AsTask();
            }
        }
        finally
        {
            await streamCts.CancelAsync();

            if (moveNextTask is not null)
            {
                try { await moveNextTask; }
                catch (OperationCanceledException) { }
            }

            await enumerator.DisposeAsync();
        }
    }
}
