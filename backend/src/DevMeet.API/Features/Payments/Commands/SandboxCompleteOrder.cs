using System.Net;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Outbox;
using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
using FastEndpoints;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Payments.Commands;

public sealed class SandboxCompleteOrderRequest
{
    public string OrderId { get; init; } = string.Empty;
}

public sealed class SandboxCompleteOrderEndpoint(
    AppDbContext db,
    IPaymentService paymentService,
    ICurrentUser currentUser,
    IOutboxStager outboxStager,
    IOutboxProcessor outboxProcessor,
    IOutputCacheStore outputCache,
    IWebHostEnvironment env)
    : Endpoint<SandboxCompleteOrderRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Post("/api/payments/sandbox-complete/{orderId}");
    }

    public override async Task HandleAsync(SandboxCompleteOrderRequest req, CancellationToken ct)
    {
        if (paymentService.IsStripeConfigured)
        {
            await Send.ForbiddenAsync(ct);
            return;
        }

        var userId = currentUser.UserId;
        var preview = await db.TicketOrders.AsNoTracking()
            .Where(o => o.Id == req.OrderId && o.UserId == userId)
            .Select(o => new { o.Id, o.ActivityId, o.StripeSessionId, o.Status })
            .FirstOrDefaultAsync(ct);

        if (preview is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Order not found."), 404, ct);
            return;
        }

        // In Production (when Stripe is not configured), only allow completing orders explicitly created in sandbox mode.
        var isSandboxOrder = preview.StripeSessionId?.StartsWith("cs_sandbox_", StringComparison.Ordinal) == true;
        if (!env.IsDevelopment() && !env.IsEnvironment("Testing") && !isSandboxOrder)
        {
            await Send.ForbiddenAsync(ct);
            return;
        }

        if (preview.Status == PaymentStatus.Paid)
        {
            await Send.OkAsync(ApiResponse<string>.Ok("Order already completed."), ct);
            return;
        }

        TicketOrder? completedOrder = null;
        Activity? completedActivity = null;
        bool alreadyCompleted = false;
        bool notFound = false;
        bool concurrencyConflict = false;
        string? invalidStatusMessage = null;

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            completedOrder = null;
            completedActivity = null;
            alreadyCompleted = false;
            notFound = false;
            concurrencyConflict = false;
            invalidStatusMessage = null;

            await using var tx = db.Database.IsRelational()
                ? await db.Database.BeginTransactionAsync(ct)
                : null;

            await db.Database.AcquireActivityLockAsync(preview.ActivityId, ct);

            var order = await db.TicketOrders
                .FirstOrDefaultAsync(o => o.Id == req.OrderId && o.UserId == userId, ct);

            if (order is null)
            {
                notFound = true;
                return;
            }

            if (order.Status == PaymentStatus.Paid)
            {
                alreadyCompleted = true;
                return;
            }

            if (order.Status != PaymentStatus.Pending)
            {
                invalidStatusMessage = $"Cannot complete an order in status '{order.Status}'.";
                return;
            }

            order.MarkPaid($"pi_sandbox_{order.Id}");
            var activity = await TicketFulfillment.ApplyPaidOrderToActivityAsync(db, order, ct);
            outboxStager.Stage(
                OutboxEventTypes.TicketPaid,
                new TicketPaidOutboxPayload(
                    order.Id,
                    order.ActivityId,
                    activity?.Title ?? "DevMeet Event",
                    order.UserId,
                    order.CheckInCode));

            try
            {
                await db.SaveChangesAsync(ct);
                if (tx is not null)
                    await tx.CommitAsync(ct);
                completedOrder = order;
                completedActivity = activity;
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

        if (alreadyCompleted)
        {
            await Send.OkAsync(ApiResponse<string>.Ok("Order already completed."), ct);
            return;
        }

        if (concurrencyConflict)
        {
            await Send.ResponseAsync(
                ApiResponse<string>.Fail(HttpStatusCode.Conflict, "Order state changed concurrently. Please refresh and try again."),
                409,
                ct);
            return;
        }

        if (invalidStatusMessage is not null || completedOrder is null)
        {
            await Send.ResponseAsync(
                ApiResponse<string>.Fail(HttpStatusCode.BadRequest, invalidStatusMessage ?? "Unable to complete order."),
                400,
                ct);
            return;
        }

        await outboxProcessor.TryDispatchNowAsync(ct);
        await outputCache.EvictByTagAsync("activities", ct);

        await Send.OkAsync(ApiResponse<string>.Ok("Order completed."), ct);
    }
}
