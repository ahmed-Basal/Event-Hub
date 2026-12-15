using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Outbox;
using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
using FastEndpoints;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace DevMeet.API.Features.Payments.Commands;

public sealed record StripeWebhookResponse(bool Received, bool Duplicate = false);

public sealed class ProcessStripeWebhookEndpoint(
    AppDbContext db,
    IPaymentService paymentService,
    IOutboxStager outboxStager,
    IOutboxProcessor outboxProcessor,
    IOutputCacheStore outputCache,
    ILogger<ProcessStripeWebhookEndpoint> logger,
    DevMeetMetrics? metrics = null)
    : EndpointWithoutRequest<StripeWebhookResponse>
{
    public override void Configure()
    {
        Post("/api/payments/webhook");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        using var reader = new StreamReader(HttpContext.Request.Body);
        var payload = await reader.ReadToEndAsync(ct);
        var sigHeader = HttpContext.Request.Headers["Stripe-Signature"].ToString();

        var parsed = paymentService.ParseWebhook(payload, sigHeader);
        if (!parsed.IsValid)
        {
            HttpContext.Response.StatusCode = 400;
            await HttpContext.Response.WriteAsJsonAsync(new { message = "Invalid webhook signature." }, ct);
            return;
        }

        if (await db.ProcessedWebhookEvents.AsNoTracking().AnyAsync(e => e.EventId == parsed.EventId, ct))
        {
            await Send.OkAsync(new StripeWebhookResponse(Received: true, Duplicate: true), ct);
            return;
        }

        TicketOrder? fulfilledOrder = null;
        Activity? fulfilledActivity = null;
        TicketOrder? refundedOrder = null;
        Activity? refundedActivity = null;
        string? promotedUserId = null;
        string? latePaymentIntentToRefund = null;
        string? lateExpiredOrderId = null;
        bool isDuplicate = false;

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            fulfilledOrder = null;
            fulfilledActivity = null;
            refundedOrder = null;
            refundedActivity = null;
            promotedUserId = null;
            latePaymentIntentToRefund = null;
            lateExpiredOrderId = null;
            isDuplicate = false;

            await using var tx = db.Database.IsRelational()
                ? await db.Database.BeginTransactionAsync(ct)
                : null;

            var targetActivityId = await ResolveActivityIdForWebhookAsync(parsed, ct);
            if (!string.IsNullOrWhiteSpace(targetActivityId))
            {
                await db.Database.AcquireActivityLockAsync(targetActivityId, ct);
            }

            if (await db.ProcessedWebhookEvents.AsNoTracking().AnyAsync(e => e.EventId == parsed.EventId, ct))
            {
                isDuplicate = true;
                return;
            }

            db.ProcessedWebhookEvents.Add(ProcessedWebhookEvent.Create(parsed.EventId, parsed.EventType, parsed.OrderId));

            switch (parsed.EventType)
            {
                case "checkout.session.completed":
                case "checkout.session.async_payment_succeeded":
                case "payment_intent.succeeded":
                {
                    if (parsed.EventType != "payment_intent.succeeded" &&
                        !string.IsNullOrWhiteSpace(parsed.PaymentStatus) &&
                        !string.Equals(parsed.PaymentStatus, "paid", StringComparison.OrdinalIgnoreCase))
                    {
                        logger.LogInformation(
                            "Deferring fulfillment for session {SessionId} with payment_status={PaymentStatus}.",
                            parsed.SessionId,
                            parsed.PaymentStatus);
                        break;
                    }

                    var order = await FindOrderAsync(parsed, ct);
                    if (order is not null && order.Status == PaymentStatus.Pending)
                    {
                        order.MarkPaid(parsed.PaymentIntentId);
                        fulfilledOrder = order;
                        fulfilledActivity = await TicketFulfillment.ApplyPaidOrderToActivityAsync(db, order, ct);
                        outboxStager.Stage(
                            OutboxEventTypes.TicketPaid,
                            new TicketPaidOutboxPayload(
                                order.Id,
                                order.ActivityId,
                                fulfilledActivity?.Title ?? "DevMeet Event",
                                order.UserId,
                                order.CheckInCode));
                    }
                    else if (order is not null && order.Status == PaymentStatus.Failed)
                    {
                        lateExpiredOrderId = order.Id;
                        latePaymentIntentToRefund = parsed.PaymentIntentId;
                    }
                    break;
                }
                case "checkout.session.expired":
                case "payment_intent.payment_failed":
                case "payment_intent.canceled":
                {
                    var order = await FindOrderAsync(parsed, ct);
                    if (order is not null && order.Status == PaymentStatus.Pending)
                    {
                        order.MarkExpired();
                    }
                    break;
                }
                case "charge.refunded":
                {
                    if (!parsed.IsFullRefund)
                    {
                        logger.LogInformation("Ignoring partial refund webhook {EventId}.", parsed.EventId);
                        break;
                    }

                    var order = await FindOrderForRefundAsync(parsed, ct);
                    if (order is not null && order.Status == PaymentStatus.Paid)
                    {
                        order.MarkRefunded();
                        refundedOrder = order;
                        (refundedActivity, promotedUserId) = await TicketFulfillment.ApplyRefundedOrderToActivityAsync(db, order, ct);
                        outboxStager.Stage(
                            OutboxEventTypes.TicketRefunded,
                            new TicketRefundedOutboxPayload(
                                order.Id,
                                order.ActivityId,
                                refundedActivity?.Title ?? "DevMeet Event",
                                order.UserId,
                                promotedUserId));
                    }
                    break;
                }
                default:
                    logger.LogDebug("Ignoring unhandled Stripe webhook event {EventType} ({EventId}).", parsed.EventType, parsed.EventId);
                    break;
            }

            try
            {
                await db.SaveChangesAsync(ct);
                if (tx is not null)
                    await tx.CommitAsync(ct);
            }
            catch (DbUpdateException ex) when (
                (ex.InnerException is PostgresException { SqlState: "23505" } pgEx &&
                 (pgEx.ConstraintName is null || pgEx.ConstraintName.Contains("ProcessedWebhookEvents", StringComparison.OrdinalIgnoreCase))) ||
                (ex.InnerException is SqlException { Number: 2601 or 2627 } sqlEx &&
                 sqlEx.Message.Contains("ProcessedWebhookEvents", StringComparison.OrdinalIgnoreCase)))
            {
                isDuplicate = true;
            }
            catch (DbUpdateConcurrencyException)
            {
                isDuplicate = true;
            }
        });

        if (isDuplicate)
        {
            await Send.OkAsync(new StripeWebhookResponse(Received: true, Duplicate: true), ct);
            return;
        }

        if (!string.IsNullOrWhiteSpace(lateExpiredOrderId))
        {
            logger.LogCritical(
                "Paid checkout.session.completed received for expired/failed order {OrderId} (PaymentIntent={PaymentIntentId}). Initiating automatic refund.",
                lateExpiredOrderId,
                latePaymentIntentToRefund);
            if (!string.IsNullOrWhiteSpace(latePaymentIntentToRefund))
            {
                await paymentService.RefundPaymentAsync(latePaymentIntentToRefund, ct);
            }
        }

        if (fulfilledOrder is not null)
        {
            metrics?.RecordPaymentOutcome("paid");
            await outboxProcessor.TryDispatchNowAsync(ct);
            await outputCache.EvictByTagAsync("activities", ct);
        }
        else if (refundedOrder is not null)
        {
            metrics?.RecordPaymentOutcome("refunded");
            await outboxProcessor.TryDispatchNowAsync(ct);
            await outputCache.EvictByTagAsync("activities", ct);
        }

        await Send.OkAsync(new StripeWebhookResponse(Received: true), ct);
    }

    private async Task<string?> ResolveActivityIdForWebhookAsync(WebhookParseResult parsed, CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(parsed.OrderId))
        {
            var activityId = await db.TicketOrders.AsNoTracking()
                .Where(o => o.Id == parsed.OrderId)
                .Select(o => o.ActivityId)
                .FirstOrDefaultAsync(ct);
            if (!string.IsNullOrWhiteSpace(activityId)) return activityId;
        }

        if (!string.IsNullOrWhiteSpace(parsed.PaymentIntentId))
        {
            var activityId = await db.TicketOrders.AsNoTracking()
                .Where(o => o.StripePaymentIntentId == parsed.PaymentIntentId)
                .Select(o => o.ActivityId)
                .FirstOrDefaultAsync(ct);
            if (!string.IsNullOrWhiteSpace(activityId)) return activityId;
        }

        if (!string.IsNullOrWhiteSpace(parsed.SessionId))
        {
            return await db.TicketOrders.AsNoTracking()
                .Where(o => o.StripeSessionId == parsed.SessionId)
                .Select(o => o.ActivityId)
                .FirstOrDefaultAsync(ct);
        }

        return null;
    }

    private async Task<TicketOrder?> FindOrderForRefundAsync(WebhookParseResult parsed, CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(parsed.PaymentIntentId))
        {
            var byIntent = await db.TicketOrders.FirstOrDefaultAsync(
                o => o.StripePaymentIntentId == parsed.PaymentIntentId, ct);
            if (byIntent is not null) return byIntent;
        }

        return await FindOrderAsync(parsed, ct);
    }

    private async Task<TicketOrder?> FindOrderAsync(WebhookParseResult parsed, CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(parsed.OrderId))
        {
            var byId = await db.TicketOrders.FirstOrDefaultAsync(o => o.Id == parsed.OrderId, ct);
            if (byId is not null) return byId;
        }

        if (!string.IsNullOrWhiteSpace(parsed.SessionId))
        {
            var bySession = await db.TicketOrders.FirstOrDefaultAsync(o => o.StripeSessionId == parsed.SessionId, ct);
            if (bySession is not null) return bySession;
        }

        if (!string.IsNullOrWhiteSpace(parsed.PaymentIntentId))
        {
            return await db.TicketOrders.FirstOrDefaultAsync(o => o.StripePaymentIntentId == parsed.PaymentIntentId, ct);
        }

        return null;
    }
}
