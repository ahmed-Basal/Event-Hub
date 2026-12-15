using System.Diagnostics;
using System.Text.Json;
using System.Threading.Channels;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Features.Payments;
using DevMeet.API.Shared;
using Hangfire;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Outbox;

public sealed class OutboxSignal
{
    private readonly Channel<bool> _signal = Channel.CreateBounded<bool>(new BoundedChannelOptions(1)
    {
        FullMode = BoundedChannelFullMode.DropWrite,
        SingleReader = false,
        SingleWriter = false
    });

    public void Pulse() => _signal.Writer.TryWrite(true);

    public async Task WaitAsync(TimeSpan timeout, CancellationToken ct)
    {
        using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        delayCts.CancelAfter(timeout);

        try
        {
            await _signal.Reader.WaitToReadAsync(delayCts.Token);
            while (_signal.Reader.TryRead(out _)) { }
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            // Polling interval elapsed cleanly.
        }
    }
}

public interface IOutboxStager
{
    OutboxMessage Stage<TPayload>(string type, TPayload payload, string? correlationId = null);
}

public sealed class OutboxStager(
    AppDbContext db,
    IHttpContextAccessor? httpContextAccessor = null,
    DevMeetMetrics? metrics = null) : IOutboxStager
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public OutboxMessage Stage<TPayload>(string type, TPayload payload, string? correlationId = null)
    {
        var resolvedCorrelationId = correlationId
            ?? System.Diagnostics.Activity.Current?.TraceId.ToString()
            ?? httpContextAccessor?.HttpContext?.TraceIdentifier;

        var json = JsonSerializer.Serialize(payload, JsonOptions);
        var message = OutboxMessage.Create(type, json, resolvedCorrelationId);
        db.OutboxMessages.Add(message);
        metrics?.RecordOutboxMessage(type, "staged");
        return message;
    }
}

public interface IOutboxProcessor
{
    Task<int> ProcessBatchAsync(int batchSize = 20, CancellationToken ct = default);
    Task TryDispatchNowAsync(CancellationToken ct = default);
}

public sealed class OutboxProcessor(
    AppDbContext db,
    INotificationService notifications,
    IEmailDispatcher emailDispatcher,
    IWaitlistPromotionNotifier waitlistNotifier,
    OutboxSignal signal,
    ILogger<OutboxProcessor> logger,
    DevMeetMetrics? metrics = null) : IOutboxProcessor
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly TimeSpan ClaimLockDuration = TimeSpan.FromSeconds(60);

    public async Task TryDispatchNowAsync(CancellationToken ct = default)
    {
        signal.Pulse();
        try
        {
            await ProcessBatchAsync(10, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Immediate outbox dispatch encountered an error; background worker will retry.");
        }
    }

    public async Task<int> ProcessBatchAsync(int batchSize = 20, CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var claimed = await ClaimBatchAsync(batchSize, now, ct);
        if (claimed.Count == 0)
            return 0;

        var processedCount = 0;

        foreach (var message in claimed)
        {
            try
            {
                await DispatchMessageAsync(message, ct);
                message.MarkProcessed(DateTimeOffset.UtcNow);
                await db.SaveChangesAsync(ct);
                metrics?.RecordOutboxMessage(message.Type, "processed");
                processedCount++;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                db.ChangeTracker.Clear();
                var tracked = await db.OutboxMessages.FirstOrDefaultAsync(m => m.Id == message.Id, ct);
                if (tracked is not null)
                {
                    var deadLettered = tracked.RecordFailure(ex.Message, DateTimeOffset.UtcNow);
                    await db.SaveChangesAsync(ct);
                    metrics?.RecordOutboxMessage(tracked.Type, deadLettered ? "dead_lettered" : "retry");

                    if (deadLettered)
                    {
                        logger.LogError(
                            ex,
                            "Outbox message {MessageId} ({EventType}, CorrelationId={CorrelationId}) moved to dead-letter after {RetryCount} retries.",
                            tracked.Id,
                            tracked.Type,
                            tracked.CorrelationId,
                            tracked.RetryCount);
                    }
                    else
                    {
                        logger.LogWarning(
                            ex,
                            "Outbox message {MessageId} ({EventType}) failed (attempt {RetryCount}); scheduled retry at {NextRetryAtUtc}.",
                            tracked.Id,
                            tracked.Type,
                            tracked.RetryCount,
                            tracked.NextRetryAtUtc);
                    }
                }
            }
        }

        return processedCount;
    }

    private async Task<List<OutboxMessage>> ClaimBatchAsync(int batchSize, DateTimeOffset utcNow, CancellationToken ct)
    {
        var clampedSize = Math.Clamp(batchSize, 1, 100);
        List<OutboxMessage> claimed = [];

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            claimed = [];

            await using var tx = db.Database.IsRelational()
                ? await db.Database.BeginTransactionAsync(ct)
                : null;

            if (db.Database.IsNpgsql())
            {
                claimed = await db.OutboxMessages
                    .FromSqlInterpolated($"""
                        SELECT * FROM "OutboxMessages"
                        WHERE "ProcessedAtUtc" IS NULL
                          AND "DeadLetteredAtUtc" IS NULL
                          AND ("NextRetryAtUtc" IS NULL OR "NextRetryAtUtc" <= {utcNow})
                          AND ("LockedUntilUtc" IS NULL OR "LockedUntilUtc" <= {utcNow})
                        ORDER BY "OccurredAtUtc" ASC
                        LIMIT {clampedSize}
                        FOR UPDATE SKIP LOCKED
                        """)
                    .ToListAsync(ct);
            }
            else if (db.Database.IsSqlServer())
            {
                claimed = await db.OutboxMessages
                    .FromSqlInterpolated($"""
                        SELECT TOP ({clampedSize}) * FROM [dbo].[OutboxMessages] WITH (UPDLOCK, READPAST, ROWLOCK)
                        WHERE [ProcessedAtUtc] IS NULL
                          AND [DeadLetteredAtUtc] IS NULL
                          AND ([NextRetryAtUtc] IS NULL OR [NextRetryAtUtc] <= {utcNow})
                          AND ([LockedUntilUtc] IS NULL OR [LockedUntilUtc] <= {utcNow})
                        ORDER BY [OccurredAtUtc] ASC
                        """)
                    .ToListAsync(ct);
            }
            else
            {
                claimed = await db.OutboxMessages
                    .Where(m =>
                        m.ProcessedAtUtc == null &&
                        m.DeadLetteredAtUtc == null &&
                        (m.NextRetryAtUtc == null || m.NextRetryAtUtc <= utcNow) &&
                        (m.LockedUntilUtc == null || m.LockedUntilUtc <= utcNow))
                    .OrderBy(m => m.OccurredAtUtc)
                    .Take(clampedSize)
                    .ToListAsync(ct);
            }

            if (claimed.Count == 0)
                return;

            foreach (var msg in claimed)
            {
                msg.AcquireLock(utcNow, ClaimLockDuration);
            }

            await db.SaveChangesAsync(ct);
            if (tx is not null)
                await tx.CommitAsync(ct);
        });

        return claimed;
    }

    private async Task DispatchMessageAsync(OutboxMessage message, CancellationToken ct)
    {
        switch (message.Type)
        {
            case OutboxEventTypes.TicketPaid:
            {
                var payload = Deserialize<TicketPaidOutboxPayload>(message.PayloadJson);
                await TicketFulfillment.SendPaidOrderSideEffectsAsync(
                    db,
                    payload.OrderId,
                    payload.ActivityId,
                    payload.ActivityTitle,
                    payload.UserId,
                    payload.CheckInCode,
                    notifications,
                    emailDispatcher,
                    ct);
                break;
            }
            case OutboxEventTypes.TicketRefunded:
            {
                var payload = Deserialize<TicketRefundedOutboxPayload>(message.PayloadJson);
                await TicketFulfillment.SendRefundedOrderSideEffectsAsync(
                    payload.ActivityId,
                    payload.ActivityTitle,
                    payload.UserId,
                    payload.PromotedUserId,
                    notifications,
                    waitlistNotifier,
                    ct);
                break;
            }
            case OutboxEventTypes.WaitlistPromoted:
            {
                var payload = Deserialize<WaitlistPromotedOutboxPayload>(message.PayloadJson);
                await waitlistNotifier.NotifyPromotedUserAsync(
                    payload.ActivityId,
                    payload.ActivityTitle,
                    payload.PromotedUserId,
                    ct);
                break;
            }
            case OutboxEventTypes.ActivityStatusChanged:
            {
                var payload = Deserialize<ActivityStatusChangedOutboxPayload>(message.PayloadJson);
                var type = payload.IsCancelled
                    ? NotificationType.ActivityCancelled
                    : NotificationType.ActivityReactivated;
                var text = payload.IsCancelled
                    ? $"Activity '{payload.ActivityTitle}' has been cancelled."
                    : $"Activity '{payload.ActivityTitle}' has been reactivated.";

                await notifications.SendToManyAsync(
                    payload.RecipientUserIds,
                    type,
                    text,
                    payload.ActorUserId,
                    $"/activities/{payload.ActivityId}",
                    ct);
                break;
            }
            case OutboxEventTypes.AttendanceChanged:
            {
                var payload = Deserialize<AttendanceChangedOutboxPayload>(message.PayloadJson);
                if (string.IsNullOrWhiteSpace(payload.HostUserId) || payload.HostUserId == payload.ActorUserId)
                    break;

                var type = payload.Joined ? NotificationType.ActivityJoined : NotificationType.ActivityLeft;
                var text = payload.Joined
                    ? $"Someone joined your activity '{payload.ActivityTitle}'."
                    : $"An attendee left '{payload.ActivityTitle}'.";

                await notifications.SendAsync(
                    payload.HostUserId,
                    type,
                    text,
                    payload.ActorUserId,
                    $"/activities/{payload.ActivityId}",
                    ct);
                break;
            }
            default:
                throw new InvalidOperationException($"Unsupported outbox event type '{message.Type}'.");
        }
    }

    private static T Deserialize<T>(string json)
    {
        return JsonSerializer.Deserialize<T>(json, JsonOptions)
            ?? throw new InvalidOperationException($"Failed to deserialize outbox payload as {typeof(T).Name}.");
    }
}

public sealed class OutboxBackgroundService(
    IServiceScopeFactory scopeFactory,
    OutboxSignal signal,
    ILogger<OutboxBackgroundService> logger) : BackgroundService
{
    private static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(5);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Allow startup migrations and seeding to complete first.
        await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var processor = scope.ServiceProvider.GetRequiredService<IOutboxProcessor>();
                var processed = await processor.ProcessBatchAsync(20, stoppingToken);

                if (processed >= 20)
                {
                    // More messages may be waiting; drain immediately without waiting for poll interval.
                    continue;
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Outbox background polling cycle failed; retrying after interval.");
            }

            await signal.WaitAsync(PollInterval, stoppingToken);
        }
    }
}

[Queue("maintenance")]
public sealed class CleanupOutboxMessagesJob(
    AppDbContext db,
    ILogger<CleanupOutboxMessagesJob> logger)
{
    public async Task ExecuteAsync(CancellationToken ct = default)
    {
        var cutoff = DateTimeOffset.UtcNow.AddDays(-14);
        var deleted = await db.OutboxMessages
            .Where(m => m.ProcessedAtUtc != null && m.ProcessedAtUtc < cutoff)
            .ExecuteDeleteAsync(ct);

        if (deleted > 0)
        {
            logger.LogInformation("Purged {Count} processed outbox messages older than 14 days.", deleted);
        }
    }
}
