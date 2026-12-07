using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text.Json;
using System.Threading.Channels;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using StackExchange.Redis;

namespace DevMeet.API.Features.Notifications;

public sealed record NotificationDto(
    string Id,
    string Type,
    string Message,
    string? TargetUrl,
    bool IsRead,
    DateTimeOffset CreatedAt,
    string? ActorUsername,
    string? ActorDisplayName,
    string? ActorImage);

public interface INotificationService
{
    Task SendAsync(
        string recipientId,
        NotificationType type,
        string message,
        string? actorId = null,
        string? targetUrl = null,
        CancellationToken ct = default);

    Task SendToManyAsync(
        IEnumerable<string> recipientIds,
        NotificationType type,
        string message,
        string? actorId = null,
        string? targetUrl = null,
        CancellationToken ct = default);
}

public sealed class SseNotificationBroker(
    IConnectionMultiplexer? redis = null,
    ILogger<SseNotificationBroker>? logger = null,
    IDataProtectionProvider? dataProtectionProvider = null) : IDisposable
{
    private sealed record SseTicket(string UserId, DateTimeOffset ExpiresAt);

    private static readonly TimeSpan TicketLifetime = TimeSpan.FromSeconds(30);
    private const int MaxSubscriptionsPerUser = 10;
    private const int MaxInMemoryTickets = 10_000;
    private const string TicketPrefix = "devmeet:sse:ticket:";
    private const string ChannelPrefix = "devmeet:sse:user:";

    private readonly ITimeLimitedDataProtector? _ticketProtector = dataProtectionProvider?
        .CreateProtector("DevMeet.Sse.Ticket.v1")
        .ToTimeLimitedDataProtector();

    private readonly ConcurrentDictionary<string, SseTicket> _tickets = new();
    private readonly Dictionary<string, Dictionary<Guid, Channel<NotificationDto>>> _subscribers = new();
    private readonly object _subLock = new();
    private int _redisSubscribed;

    public string CreateTicket(string userId)
    {
        if (_tickets.Count > MaxInMemoryTickets / 2)
        {
            var now = DateTimeOffset.UtcNow;
            foreach (var kvp in _tickets)
            {
                if (kvp.Value.ExpiresAt < now)
                    _tickets.TryRemove(kvp.Key, out _);
            }
        }

        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        _tickets[token] = new SseTicket(userId, DateTimeOffset.UtcNow.Add(TicketLifetime));
        return token;
    }

    public string? RedeemTicket(string ticket)
    {
        if (string.IsNullOrWhiteSpace(ticket) || !_tickets.TryRemove(ticket, out var entry))
            return null;

        return entry.ExpiresAt >= DateTimeOffset.UtcNow ? entry.UserId : null;
    }

    public async Task<string> CreateTicketAsync(string userId, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();

        if (redis is { IsConnected: true })
        {
            try
            {
                var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
                await redis.GetDatabase().StringSetAsync($"{TicketPrefix}{token}", userId, TicketLifetime);
                return token;
            }
            catch (Exception ex)
            {
                logger?.LogWarning(ex, "Redis SSE ticket creation failed; falling back to in-memory ticket store.");
            }
        }

        if (_ticketProtector is not null)
        {
            return $"dp_{_ticketProtector.Protect(userId, TimeSpan.FromMinutes(2))}";
        }

        return CreateTicket(userId);
    }

    public async Task<string?> RedeemTicketAsync(string ticket, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();

        if (string.IsNullOrWhiteSpace(ticket))
            return null;

        if (ticket.StartsWith("dp_", StringComparison.Ordinal) && _ticketProtector is not null)
        {
            try
            {
                return _ticketProtector.Unprotect(ticket[3..]);
            }
            catch (CryptographicException)
            {
                return null;
            }
        }

        if (redis is { IsConnected: true })
        {
            try
            {
                var value = await redis.GetDatabase().StringGetDeleteAsync($"{TicketPrefix}{ticket}");
                if (value.HasValue)
                    return value.ToString();
            }
            catch (Exception ex)
            {
                logger?.LogWarning(ex, "Redis SSE ticket redemption failed; checking in-memory ticket store.");
            }
        }

        return RedeemTicket(ticket);
    }

    public async IAsyncEnumerable<NotificationDto> SubscribeAsync(
        string userId,
        [EnumeratorCancellation] CancellationToken ct)
    {
        EnsureRedisSubscription();

        var subscriptionId = Guid.NewGuid();
        var channel = Channel.CreateBounded<NotificationDto>(new BoundedChannelOptions(64)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true,
            SingleWriter = false
        });

        lock (_subLock)
        {
            if (!_subscribers.TryGetValue(userId, out var userSubs))
            {
                userSubs = new Dictionary<Guid, Channel<NotificationDto>>();
                _subscribers[userId] = userSubs;
            }

            if (userSubs.Count >= MaxSubscriptionsPerUser)
            {
                var oldestKey = userSubs.Keys.First();
                if (userSubs.Remove(oldestKey, out var oldestChannel))
                {
                    oldestChannel.Writer.TryComplete();
                }
            }

            userSubs[subscriptionId] = channel;
        }

        try
        {
            while (await channel.Reader.WaitToReadAsync(ct))
            {
                while (channel.Reader.TryRead(out var item))
                    yield return item;
            }
        }
        finally
        {
            lock (_subLock)
            {
                if (_subscribers.TryGetValue(userId, out var subs))
                {
                    subs.Remove(subscriptionId);
                    if (subs.Count == 0)
                        _subscribers.Remove(userId);
                }
            }
            channel.Writer.TryComplete();
        }
    }

    public async ValueTask PublishAsync(string userId, NotificationDto notification, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();

        if (redis is { IsConnected: true })
        {
            try
            {
                EnsureRedisSubscription();
                var json = JsonSerializer.Serialize(notification);
                await redis.GetSubscriber().PublishAsync(RedisChannel.Literal($"{ChannelPrefix}{userId}"), json);
                return;
            }
            catch (Exception ex)
            {
                logger?.LogWarning(ex, "Redis SSE publish failed for user {UserId}; delivering locally.", userId);
            }
        }

        DeliverLocally(userId, notification);
    }

    private void DeliverLocally(string userId, NotificationDto notification)
    {
        List<Channel<NotificationDto>>? targets = null;
        lock (_subLock)
        {
            if (_subscribers.TryGetValue(userId, out var userSubs) && userSubs.Count > 0)
                targets = [.. userSubs.Values];
        }

        if (targets is null) return;
        foreach (var channel in targets)
            channel.Writer.TryWrite(notification);
    }

    private void EnsureRedisSubscription()
    {
        if (redis is null || !redis.IsConnected)
            return;

        if (Interlocked.CompareExchange(ref _redisSubscribed, 1, 0) != 0)
            return;

        try
        {
            redis.GetSubscriber().Subscribe(RedisChannel.Pattern($"{ChannelPrefix}*"), (channel, value) =>
            {
                if (value.IsNullOrEmpty) return;

                var channelName = channel.ToString();
                if (!channelName.StartsWith(ChannelPrefix, StringComparison.Ordinal))
                    return;

                var recipientId = channelName[ChannelPrefix.Length..];
                try
                {
                    var dto = JsonSerializer.Deserialize<NotificationDto>(value.ToString());
                    if (dto is not null)
                        DeliverLocally(recipientId, dto);
                }
                catch (JsonException ex)
                {
                    logger?.LogWarning(ex, "Failed to deserialize Redis SSE notification for user {UserId}.", recipientId);
                }
            });
        }
        catch (Exception ex)
        {
            Interlocked.Exchange(ref _redisSubscribed, 0);
            logger?.LogWarning(ex, "Failed to subscribe to Redis SSE pattern channel.");
        }
    }

    public void Dispose()
    {
        if (redis is not null && Interlocked.Exchange(ref _redisSubscribed, 0) == 1)
        {
            try
            {
                redis.GetSubscriber().Unsubscribe(RedisChannel.Pattern($"{ChannelPrefix}*"));
            }
            catch
            {
                // Ignore teardown errors
            }
        }
    }
}

public sealed class NotificationService(
    AppDbContext db,
    SseNotificationBroker broker,
    ILogger<NotificationService>? logger = null,
    IExpoPushSender? pushSender = null) : INotificationService
{
    public Task SendAsync(
        string recipientId,
        NotificationType type,
        string message,
        string? actorId = null,
        string? targetUrl = null,
        CancellationToken ct = default)
        => SendToManyAsync([recipientId], type, message, actorId, targetUrl, ct);

    public async Task SendToManyAsync(
        IEnumerable<string> recipientIds,
        NotificationType type,
        string message,
        string? actorId = null,
        string? targetUrl = null,
        CancellationToken ct = default)
    {
        var distinct = recipientIds.Where(id => !string.IsNullOrWhiteSpace(id) && id != actorId).Distinct().ToList();
        if (distinct.Count == 0) return;

        var actor = string.IsNullOrWhiteSpace(actorId)
            ? null
            : await db.Users.AsNoTracking()
                .Where(u => u.Id == actorId)
                .Select(u => new { u.UserName, u.DisplayName, u.Picture })
                .FirstOrDefaultAsync(ct);

        var entities = distinct.Select(rid => Notification.Create(rid, type, message, actorId, targetUrl)).ToList();
        db.Notifications.AddRange(entities);
        await db.SaveChangesAsync(ct);

        foreach (var entity in entities)
        {
            var dto = new NotificationDto(
                entity.Id,
                entity.Type.ToString(),
                entity.Message,
                entity.TargetUrl,
                entity.IsRead,
                entity.CreatedAt,
                actor?.UserName,
                actor?.DisplayName,
                actor?.Picture);

            try
            {
                await broker.PublishAsync(entity.RecipientId, dto, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger?.LogWarning(ex, "Real-time SSE publish failed for notification {NotificationId}.", entity.Id);
            }
        }

        if (pushSender is not null)
        {
            await DispatchExpoPushAsync(distinct, type, message, targetUrl, ct);
        }
    }

    private async Task DispatchExpoPushAsync(
        List<string> recipientIds,
        NotificationType type,
        string message,
        string? targetUrl,
        CancellationToken ct)
    {
        try
        {
            var tokens = await db.UserPushTokens.AsNoTracking()
                .Where(t => recipientIds.Contains(t.UserId))
                .Select(t => t.Token)
                .ToListAsync(ct);

            if (tokens.Count == 0)
                return;

            var title = GetPushTitle(type);
            var data = new Dictionary<string, string>
            {
                ["type"] = type.ToString(),
                ["targetUrl"] = targetUrl ?? string.Empty
            };

            var pushMessages = tokens
                .Distinct(StringComparer.Ordinal)
                .Select(token => new ExpoPushMessage(token, title, message, data))
                .ToList();

            var invalidTokens = await pushSender!.SendAsync(pushMessages, ct);
            if (invalidTokens.Count > 0)
            {
                var staleRows = await db.UserPushTokens
                    .Where(t => invalidTokens.Contains(t.Token))
                    .ToListAsync(ct);
                if (staleRows.Count > 0)
                {
                    db.UserPushTokens.RemoveRange(staleRows);
                    await db.SaveChangesAsync(ct);
                }
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger?.LogWarning(ex, "Expo push dispatch failed for notification type {NotificationType}.", type);
        }
    }

    private static string GetPushTitle(NotificationType type) => type switch
    {
        NotificationType.WaitlistPromoted => "You're off the waitlist!",
        NotificationType.ActivityReminder => "Event Reminder",
        NotificationType.ActivityCancelled => "Event Cancelled",
        NotificationType.ActivityReactivated => "Event Reactivated",
        NotificationType.TicketPurchased => "Ticket Confirmed",
        NotificationType.TicketRefunded => "Ticket Refunded",
        NotificationType.NewComment => "New Event Message",
        NotificationType.NewFollower => "New Follower",
        _ => "DevMeet Egypt"
    };
}
