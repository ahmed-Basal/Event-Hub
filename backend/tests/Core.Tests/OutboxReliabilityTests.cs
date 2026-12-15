using DevMeet.API.Features.Outbox;

namespace Core.Tests;

public class OutboxReliabilityTests
{
    [Fact]
    public void OutboxMessage_Lifecycle_ShouldHandleProcessingBackoffAndDeadLettering()
    {
        var t0 = new DateTimeOffset(2026, 12, 14, 12, 0, 0, TimeSpan.Zero);
        var msg = OutboxMessage.Create(OutboxEventTypes.TicketPaid, "{\"orderId\":\"ord-1\"}", "trace-123", t0);

        Assert.False(msg.IsProcessed);
        Assert.False(msg.IsDeadLettered);
        Assert.Equal(0, msg.RetryCount);
        Assert.Equal("trace-123", msg.CorrelationId);

        // Retry 1..4 use exponential backoff (20s, 40s, 80s, 160s)
        var dead1 = msg.RecordFailure("Transient 503", t0.AddSeconds(1), maxRetries: 5);
        Assert.False(dead1);
        Assert.Equal(1, msg.RetryCount);
        Assert.Equal(t0.AddSeconds(1 + 20), msg.NextRetryAtUtc);
        Assert.False(msg.IsDeadLettered);

        var dead2 = msg.RecordFailure("Transient 503", t0.AddSeconds(30), maxRetries: 5);
        Assert.False(dead2);
        Assert.Equal(2, msg.RetryCount);
        Assert.Equal(t0.AddSeconds(30 + 40), msg.NextRetryAtUtc);

        msg.RecordFailure("Err 3", t0.AddMinutes(2), maxRetries: 5);
        msg.RecordFailure("Err 4", t0.AddMinutes(5), maxRetries: 5);

        // 5th failure transitions to Dead-Letter
        var dead5 = msg.RecordFailure("Permanent failure", t0.AddMinutes(10), maxRetries: 5);
        Assert.True(dead5);
        Assert.True(msg.IsDeadLettered);
        Assert.Equal(5, msg.RetryCount);
        Assert.Null(msg.NextRetryAtUtc);

        // Admin replay resets retry counter & clears dead-letter timestamp
        var replayAt = t0.AddMinutes(20);
        msg.RequeueForReplay(replayAt);
        Assert.False(msg.IsDeadLettered);
        Assert.False(msg.IsProcessed);
        Assert.Equal(0, msg.RetryCount);
        Assert.Equal(replayAt, msg.NextRetryAtUtc);
        Assert.Null(msg.LastError);

        // Marking processed clears lock/error/retry schedule
        msg.MarkProcessed(replayAt.AddSeconds(2));
        Assert.True(msg.IsProcessed);
        Assert.Null(msg.LockedUntilUtc);
        Assert.Null(msg.NextRetryAtUtc);
    }

    [Fact]
    public void OutboxMessage_RecordFailure_ShouldTruncateOverlongErrorMessages()
    {
        var longError = new string('x', 5000);
        var msg = OutboxMessage.Create(OutboxEventTypes.WaitlistPromoted, "{}");
        msg.RecordFailure(longError, DateTimeOffset.UtcNow);

        Assert.NotNull(msg.LastError);
        Assert.Equal(2000, msg.LastError!.Length);
    }
}
