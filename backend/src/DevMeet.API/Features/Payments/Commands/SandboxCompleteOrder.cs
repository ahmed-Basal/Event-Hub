using System.Net;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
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
    INotificationService notifications,
    IEmailDispatcher emailDispatcher,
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

        var order = await db.TicketOrders
            .FirstOrDefaultAsync(o => o.Id == req.OrderId && o.UserId == currentUser.UserId, ct);

        if (order is null)
        {
            await Send.ResponseAsync(ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Order not found."), 404, ct);
            return;
        }

        // In Production (when Stripe is not configured), only allow completing orders explicitly created in sandbox mode.
        var isSandboxOrder = order.StripeSessionId?.StartsWith("cs_sandbox_", StringComparison.Ordinal) == true;
        if (!env.IsDevelopment() && !env.IsEnvironment("Testing") && !isSandboxOrder)
        {
            await Send.ForbiddenAsync(ct);
            return;
        }

        if (order.Status == PaymentStatus.Paid)
        {
            await Send.OkAsync(ApiResponse<string>.Ok("Order already completed."), ct);
            return;
        }

        if (order.Status != PaymentStatus.Pending)
        {
            await Send.ResponseAsync(
                ApiResponse<string>.Fail(HttpStatusCode.BadRequest, $"Cannot complete an order in status '{order.Status}'."),
                400,
                ct);
            return;
        }

        order.MarkPaid($"pi_sandbox_{order.Id}");
        var activity = await TicketFulfillment.ApplyPaidOrderToActivityAsync(db, order, ct);
        await db.SaveChangesAsync(ct);

        await TicketFulfillment.SendPaidOrderSideEffectsAsync(db, order, activity, notifications, emailDispatcher, ct);
        await outputCache.EvictByTagAsync("activities", ct);

        await Send.OkAsync(ApiResponse<string>.Ok("Order completed."), ct);
    }
}
