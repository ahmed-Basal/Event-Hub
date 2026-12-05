using Hangfire;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Payments;

[Queue("default")]
[AutomaticRetry(Attempts = 2)]
public sealed class ExpireStalePendingOrdersJob(
    AppDbContext db,
    ILogger<ExpireStalePendingOrdersJob> logger)
{
    public async Task ExecuteAsync(CancellationToken ct = default)
    {
        var cutoff = DateTimeOffset.UtcNow.AddMinutes(-35);

        var updated = await db.TicketOrders
            .Where(o => o.Status == PaymentStatus.Pending && o.CreatedAt < cutoff)
            .ExecuteUpdateAsync(s => s.SetProperty(o => o.Status, PaymentStatus.Failed), ct);

        if (updated > 0)
        {
            logger.LogInformation("Marked {Count} stale pending ticket orders as Failed.", updated);
        }
    }
}

[Queue("maintenance")]
[AutomaticRetry(Attempts = 2)]
public sealed class CleanupPaymentRecordsJob(
    AppDbContext db,
    ILogger<CleanupPaymentRecordsJob> logger)
{
    public async Task ExecuteAsync(CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var webhookCutoff = now.AddDays(-90);

        var deletedIdempotency = await db.IdempotencyRecords
            .Where(r => r.ExpiresAtUtc < now)
            .ExecuteDeleteAsync(ct);

        var deletedWebhooks = await db.ProcessedWebhookEvents
            .Where(e => e.ProcessedAtUtc < webhookCutoff)
            .ExecuteDeleteAsync(ct);

        if (deletedIdempotency > 0 || deletedWebhooks > 0)
        {
            logger.LogInformation(
                "Cleaned up {IdempotencyCount} expired idempotency records and {WebhookCount} old processed webhook events.",
                deletedIdempotency,
                deletedWebhooks);
        }
    }
}
