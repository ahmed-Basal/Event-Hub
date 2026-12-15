using System.Net;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Audit;
using DevMeet.API.Features.Outbox;
using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
using FastEndpoints;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Payments.Commands;

public sealed class RefundOrderRequest
{
    public string OrderId { get; init; } = string.Empty;
}

public sealed class RefundOrderEndpoint(
    AppDbContext db,
    IPaymentService paymentService,
    IOutboxStager outboxStager,
    IOutboxProcessor outboxProcessor,
    IAuditLogger auditLogger,
    IOutputCacheStore outputCache)
    : Endpoint<RefundOrderRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Post("/api/admin/orders/{orderId}/refund");
        Roles(AppRoles.Admin);
    }

    public override async Task HandleAsync(RefundOrderRequest req, CancellationToken ct)
    {
        var preview = await db.TicketOrders.AsNoTracking().FirstOrDefaultAsync(o => o.Id == req.OrderId, ct);
        if (preview is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Order not found."), 404, ct);
            return;
        }

        if (preview.Status == PaymentStatus.Refunded)
        {
            await Send.OkAsync(ApiResponse<string>.Ok("Order already refunded."), ct);
            return;
        }

        var (allowed, reason) = preview.ValidateRefund();
        if (!allowed)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.BadRequest, reason!), 400, ct);
            return;
        }

        // Stripe refund uses a deterministic IdempotencyKey ("refund:{paymentIntentId}") so concurrent calls are idempotent.
        if (!string.IsNullOrWhiteSpace(preview.StripePaymentIntentId))
        {
            var refunded = await paymentService.RefundPaymentAsync(preview.StripePaymentIntentId, ct);
            if (!refunded)
            {
                await Send.ResponseAsync(
                    ApiResponse<string>.Fail(HttpStatusCode.BadGateway, "Stripe refund failed. Order was not marked refunded."),
                    502,
                    ct);
                return;
            }
        }

        TicketOrder? refundedOrder = null;
        Activity? refundedActivity = null;
        string? promotedUserId = null;
        bool alreadyRefunded = false;
        bool notFound = false;
        bool concurrencyConflict = false;
        string? conflictReason = null;

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            refundedOrder = null;
            refundedActivity = null;
            promotedUserId = null;
            alreadyRefunded = false;
            notFound = false;
            concurrencyConflict = false;
            conflictReason = null;

            await using var tx = db.Database.IsRelational()
                ? await db.Database.BeginTransactionAsync(ct)
                : null;

            await db.Database.AcquireActivityLockAsync(preview.ActivityId, ct);

            var order = await db.TicketOrders.FirstOrDefaultAsync(o => o.Id == req.OrderId, ct);
            if (order is null)
            {
                notFound = true;
                return;
            }

            if (order.Status == PaymentStatus.Refunded)
            {
                alreadyRefunded = true;
                return;
            }

            var (canRefundNow, validationReason) = order.ValidateRefund();
            if (!canRefundNow)
            {
                concurrencyConflict = true;
                conflictReason = validationReason;
                return;
            }

            order.MarkRefunded();
            var (activity, promoted) = await TicketFulfillment.ApplyRefundedOrderToActivityAsync(db, order, ct);
            outboxStager.Stage(
                OutboxEventTypes.TicketRefunded,
                new TicketRefundedOutboxPayload(
                    order.Id,
                    order.ActivityId,
                    activity?.Title ?? "DevMeet Event",
                    order.UserId,
                    promoted));
            auditLogger.Stage(
                "OrderRefunded",
                "TicketOrder",
                order.Id,
                new { order.ActivityId, order.UserId, order.Amount, order.Currency });

            try
            {
                await db.SaveChangesAsync(ct);
                if (tx is not null)
                    await tx.CommitAsync(ct);
                refundedOrder = order;
                refundedActivity = activity;
                promotedUserId = promoted;
            }
            catch (DbUpdateConcurrencyException)
            {
                concurrencyConflict = true;
            }
        });

        if (notFound)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Order not found."), 404, ct);
            return;
        }

        if (alreadyRefunded)
        {
            await Send.OkAsync(ApiResponse<string>.Ok("Order already refunded."), ct);
            return;
        }

        if (concurrencyConflict || refundedOrder is null)
        {
            await Send.ResponseAsync(
                ApiResponse<string>.Fail(HttpStatusCode.Conflict, conflictReason ?? "Order state changed concurrently. Please refresh and retry."),
                409,
                ct);
            return;
        }

        await outboxProcessor.TryDispatchNowAsync(ct);

        await outputCache.EvictByTagAsync("activities", ct);
        await Send.OkAsync(ApiResponse<string>.Ok("Order refunded."), ct);
    }
}
