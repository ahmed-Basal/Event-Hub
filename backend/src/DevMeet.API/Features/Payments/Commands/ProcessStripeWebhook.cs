using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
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
    INotificationService notifications,
    IEmailDispatcher emailDispatcher,
    IWaitlistPromotionNotifier waitlistNotifier,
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

        if (await db.ProcessedWebhookEvents.AnyAsync(e => e.EventId == parsed.EventId, ct))
        {
            await Send.OkAsync(new StripeWebhookResponse(Received: true, Duplicate: true), ct);
            return;
        }

        db.ProcessedWebhookEvents.Add(ProcessedWebhookEvent.Create(parsed.EventId, parsed.EventType, parsed.OrderId));

        TicketOrder? fulfilledOrder = null;
        Activity? fulfilledActivity = null;
        TicketOrder? refundedOrder = null;
        Activity? refundedActivity = null;
        string? promotedUserId = null;

        switch (parsed.EventType)
        {
            case "checkout.session.completed":
            case "checkout.session.async_payment_succeeded":
            {
                if (!string.IsNullOrWhiteSpace(parsed.PaymentStatus) &&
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
                }
                else if (order is not null && order.Status == PaymentStatus.Failed)
                {
                    logger.LogCritical(
                        "Paid checkout.session.completed received for expired/failed order {OrderId} (PaymentIntent={PaymentIntentId}). Initiating automatic refund.",
                        order.Id,
                        parsed.PaymentIntentId);
                    if (!string.IsNullOrWhiteSpace(parsed.PaymentIntentId))
                    {
                        await paymentService.RefundPaymentAsync(parsed.PaymentIntentId, ct);
                    }
                }
                break;
            }
            case "checkout.session.expired":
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

                TicketOrder? order = null;
                if (!string.IsNullOrWhiteSpace(parsed.PaymentIntentId))
                {
                    order = await db.TicketOrders.FirstOrDefaultAsync(
                        o => o.StripePaymentIntentId == parsed.PaymentIntentId, ct);
                }
                order ??= await FindOrderAsync(parsed, ct);

                if (order is not null && order.Status == PaymentStatus.Paid)
                {
                    order.MarkRefunded();
                    refundedOrder = order;
                    (refundedActivity, promotedUserId) = await TicketFulfillment.ApplyRefundedOrderToActivityAsync(db, order, ct);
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
        }
        catch (DbUpdateException ex) when (
            (ex.InnerException is PostgresException { SqlState: "23505" } pgEx &&
             (pgEx.ConstraintName is null || pgEx.ConstraintName.Contains("ProcessedWebhookEvents", StringComparison.OrdinalIgnoreCase))) ||
            (ex.InnerException is SqlException { Number: 2601 or 2627 } sqlEx &&
             sqlEx.Message.Contains("ProcessedWebhookEvents", StringComparison.OrdinalIgnoreCase)))
        {
            await Send.OkAsync(new StripeWebhookResponse(Received: true, Duplicate: true), ct);
            return;
        }
        catch (DbUpdateConcurrencyException)
        {
            await Send.OkAsync(new StripeWebhookResponse(Received: true, Duplicate: true), ct);
            return;
        }

        if (fulfilledOrder is not null)
        {
            metrics?.RecordPaymentOutcome("paid");
            await TicketFulfillment.SendPaidOrderSideEffectsAsync(
                db, fulfilledOrder, fulfilledActivity, notifications, emailDispatcher, ct);
            await outputCache.EvictByTagAsync("activities", ct);
        }
        else if (refundedOrder is not null)
        {
            metrics?.RecordPaymentOutcome("refunded");
            await TicketFulfillment.SendRefundedOrderSideEffectsAsync(
                refundedOrder, refundedActivity, promotedUserId, notifications, waitlistNotifier, ct);
            await outputCache.EvictByTagAsync("activities", ct);
        }

        await Send.OkAsync(new StripeWebhookResponse(Received: true), ct);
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
            return await db.TicketOrders.FirstOrDefaultAsync(o => o.StripeSessionId == parsed.SessionId, ct);
        }

        return null;
    }
}
