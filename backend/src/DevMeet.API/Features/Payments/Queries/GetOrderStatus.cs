using System.Net;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Payments.Queries;

public sealed class GetOrderStatusRequest
{
    public string OrderId { get; init; } = string.Empty;
}

public sealed record OrderStatusDto(
    string Id,
    string OrderId,
    string ActivityId,
    string ActivityTitle,
    decimal Amount,
    string Currency,
    string Status,
    bool IsPaid,
    string? CheckInCode,
    DateTimeOffset? PaidAt);

public sealed class GetOrderStatusEndpoint(
    AppDbContext db,
    IPaymentService paymentService,
    ICurrentUser currentUser,
    INotificationService notifications,
    IEmailDispatcher emailDispatcher,
    IOutputCacheStore outputCache)
    : Endpoint<GetOrderStatusRequest, ApiResponse<OrderStatusDto>>
{
    public override void Configure()
    {
        Get("/api/payments/orders/{orderId}/status");
    }

    public override async Task HandleAsync(GetOrderStatusRequest req, CancellationToken ct)
    {
        var order = await db.TicketOrders
            .FirstOrDefaultAsync(o => o.Id == req.OrderId && o.UserId == currentUser.UserId, ct);

        if (order is null)
        {
            await Send.ResponseAsync(ApiResponse<OrderStatusDto>.Fail(HttpStatusCode.NotFound, "Order not found."), 404, ct);
            return;
        }

        if (order.Status == PaymentStatus.Pending
            && paymentService.IsStripeConfigured
            && !string.IsNullOrWhiteSpace(order.StripeSessionId))
        {
            var verified = await paymentService.VerifyCheckoutSessionAsync(order.StripeSessionId, ct);
            if (verified?.IsPaid == true)
            {
                order.MarkPaid(verified.PaymentIntentId);
                var activity = await TicketFulfillment.ApplyPaidOrderToActivityAsync(db, order, ct);
                try
                {
                    await db.SaveChangesAsync(ct);
                    await TicketFulfillment.SendPaidOrderSideEffectsAsync(db, order, activity, notifications, emailDispatcher, ct);
                    await outputCache.EvictByTagAsync("activities", ct);
                }
                catch (DbUpdateConcurrencyException)
                {
                    db.ChangeTracker.Clear();
                    order = await db.TicketOrders.AsNoTracking()
                        .FirstOrDefaultAsync(o => o.Id == req.OrderId && o.UserId == currentUser.UserId, ct)
                        ?? order;
                }
            }
            else if (verified?.IsExpired == true)
            {
                order.MarkExpired();
                try
                {
                    await db.SaveChangesAsync(ct);
                }
                catch (DbUpdateConcurrencyException)
                {
                    db.ChangeTracker.Clear();
                    order = await db.TicketOrders.AsNoTracking()
                        .FirstOrDefaultAsync(o => o.Id == req.OrderId && o.UserId == currentUser.UserId, ct)
                        ?? order;
                }
            }
        }

        var activityTitle = await db.Activities.AsNoTracking()
            .Where(a => a.Id == order.ActivityId)
            .Select(a => a.Title)
            .FirstOrDefaultAsync(ct) ?? "Event Ticket";

        await Send.OkAsync(ApiResponse<OrderStatusDto>.Ok(new OrderStatusDto(
            order.Id,
            order.Id,
            order.ActivityId,
            activityTitle,
            order.Amount,
            order.Currency,
            order.Status.ToString(),
            order.Status == PaymentStatus.Paid,
            order.CheckInCode,
            order.PaidAt)), ct);
    }
}
