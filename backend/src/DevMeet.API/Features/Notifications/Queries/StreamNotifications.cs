using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using DevMeet.API;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;
using StackExchange.Redis;

namespace DevMeet.API.Features.Notifications.Queries;

public sealed class StreamNotificationsRequest
{
    [QueryParam] public string Ticket { get; init; } = string.Empty;
}

public sealed class StreamNotificationsEndpoint(
    SseNotificationBroker broker,
    IServiceScopeFactory scopeFactory,
    IConnectionMultiplexer? redis = null)
    : Endpoint<StreamNotificationsRequest>
{
    private static readonly TimeSpan HeartbeatInterval = TimeSpan.FromSeconds(25);
    private static readonly TimeSpan DbPollInterval = TimeSpan.FromSeconds(4);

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

        var useDbFallbackPoll = redis is not { IsConnected: true };
        var deliveredIds = new HashSet<string>(StringComparer.Ordinal);
        var lastCheckedUtc = DateTimeOffset.UtcNow.AddSeconds(-15);
        var nextHeartbeatUtc = DateTimeOffset.UtcNow.Add(HeartbeatInterval);

        try
        {
            moveNextTask = enumerator.MoveNextAsync().AsTask();

            while (!streamCts.IsCancellationRequested)
            {
                var delayInterval = useDbFallbackPoll ? DbPollInterval : HeartbeatInterval;
                using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(streamCts.Token);
                var delayTask = Task.Delay(delayInterval, delayCts.Token);
                var completed = await Task.WhenAny(moveNextTask, delayTask);

                if (completed == delayTask)
                {
                    if (streamCts.IsCancellationRequested) yield break;

                    if (useDbFallbackPoll)
                    {
                        var polled = await PollNewNotificationsAsync(userId, lastCheckedUtc, streamCts.Token);
                        foreach (var dto in polled)
                        {
                            if (dto.CreatedAt > lastCheckedUtc)
                                lastCheckedUtc = dto.CreatedAt;

                            if (deliveredIds.Add(dto.Id))
                                yield return new SseItem<NotificationDto?>(dto, eventType: "notification");
                        }
                    }

                    if (DateTimeOffset.UtcNow >= nextHeartbeatUtc)
                    {
                        nextHeartbeatUtc = DateTimeOffset.UtcNow.Add(HeartbeatInterval);
                        yield return new SseItem<NotificationDto?>(null, eventType: "ping");
                    }

                    continue;
                }

                await delayCts.CancelAsync();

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

                if (deliveredIds.Add(enumerator.Current.Id))
                {
                    yield return new SseItem<NotificationDto?>(enumerator.Current, eventType: "notification");
                }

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

    private async Task<List<NotificationDto>> PollNewNotificationsAsync(
        string userId,
        DateTimeOffset sinceUtc,
        CancellationToken ct)
    {
        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

            var items = await db.Notifications.AsNoTracking()
                .Where(n => n.RecipientId == userId && n.CreatedAt >= sinceUtc)
                .OrderBy(n => n.CreatedAt)
                .Take(20)
                .ToListAsync(ct);

            if (items.Count == 0) return [];

            var actorIds = items.Where(n => !string.IsNullOrWhiteSpace(n.ActorId))
                .Select(n => n.ActorId!)
                .Distinct()
                .ToList();

            var actors = actorIds.Count == 0
                ? new Dictionary<string, (string UserName, string DisplayName, string? Picture)>()
                : await db.Users.AsNoTracking()
                    .Where(u => actorIds.Contains(u.Id))
                    .Select(u => new { u.Id, u.UserName, u.DisplayName, u.Picture })
                    .ToDictionaryAsync(u => u.Id, u => (u.UserName, u.DisplayName, u.Picture), ct);

            return items.Select(n =>
            {
                (string UserName, string DisplayName, string? Picture) actor = default;
                if (!string.IsNullOrWhiteSpace(n.ActorId))
                    actors.TryGetValue(n.ActorId, out actor);

                return new NotificationDto(
                    n.Id,
                    n.Type.ToString(),
                    n.Message,
                    n.TargetUrl,
                    n.IsRead,
                    n.CreatedAt,
                    actor.UserName,
                    actor.DisplayName,
                    actor.Picture);
            }).ToList();
        }
        catch
        {
            return [];
        }
    }
}
