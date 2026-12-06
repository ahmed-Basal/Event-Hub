using System.Net;
using System.Text.Json;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
using FastEndpoints;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace DevMeet.API.Features.Payments.Commands;

public sealed class CreateCheckoutRequest
{
    public string ActivityId { get; init; } = string.Empty;
}

public sealed class CreateCheckoutEndpoint(
    AppDbContext db,
    IPaymentService paymentService,
    ICurrentUser currentUser,
    IConfiguration config,
    DevMeetMetrics? metrics = null)
    : Endpoint<CreateCheckoutRequest, ApiResponse<CheckoutSessionResult>>
{
    private static readonly JsonSerializerOptions WebJsonOptions = new(JsonSerializerDefaults.Web);

    public override void Configure()
    {
        Post("/api/payments/checkout/{activityId}");
    }

    public override async Task HandleAsync(CreateCheckoutRequest req, CancellationToken ct)
    {
        var userId = currentUser.UserId;
        var rawIdempotencyKey = HttpContext.Request.Headers["Idempotency-Key"].FirstOrDefault()?.Trim();
        if (rawIdempotencyKey is { Length: > 128 })
        {
            await Send.ResponseAsync(
                ApiResponse<CheckoutSessionResult>.Fail(HttpStatusCode.BadRequest, "Idempotency-Key header must not exceed 128 characters."),
                400,
                ct);
            return;
        }

        var scopeKey = !string.IsNullOrWhiteSpace(rawIdempotencyKey)
            ? $"checkout:{userId}:{req.ActivityId}:{rawIdempotencyKey}"
            : null;

        if (scopeKey is not null)
        {
            var cached = await db.IdempotencyRecords.AsNoTracking()
                .FirstOrDefaultAsync(r => r.ScopeKey == scopeKey && r.ExpiresAtUtc > DateTimeOffset.UtcNow, ct);
            if (cached is not null)
            {
                HttpContext.Response.ContentType = "application/json";
                HttpContext.Response.StatusCode = cached.StatusCode;
                await HttpContext.Response.WriteAsync(cached.ResponseJson, ct);
                return;
            }
        }

        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
        {
            await Send.ResponseAsync(ApiResponse<CheckoutSessionResult>.Fail(HttpStatusCode.Unauthorized, "User not found."), 401, ct);
            return;
        }

        Activity? activity = null;
        TicketOrder? order = null;
        IdempotencyRecord? cachedInsideLock = null;
        (bool Failed, string Reason, int StatusCode) failure = default;

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            activity = null;
            order = null;
            cachedInsideLock = null;
            failure = default;

            await using var tx = db.Database.IsRelational()
                ? await db.Database.BeginTransactionAsync(ct)
                : null;

            activity = await db.Activities.AsNoTracking()
                .Include(a => a.Attendees)
                .FirstOrDefaultAsync(a => a.Id == req.ActivityId || a.Slug == req.ActivityId, ct);

            if (activity is null)
            {
                failure = (true, "Activity not found.", 404);
                return;
            }

            if (db.Database.IsNpgsql() || db.Database.IsSqlServer())
            {
                await db.Database.AcquireActivityLockAsync(activity.Id, ct);

                if (scopeKey is not null)
                {
                    cachedInsideLock = await db.IdempotencyRecords.AsNoTracking()
                        .FirstOrDefaultAsync(r => r.ScopeKey == scopeKey && r.ExpiresAtUtc > DateTimeOffset.UtcNow, ct);
                    if (cachedInsideLock is not null)
                    {
                        return;
                    }
                }

                activity = await db.Activities.AsNoTracking()
                    .Include(a => a.Attendees)
                    .FirstOrDefaultAsync(a => a.Id == activity.Id, ct);

                if (activity is null)
                {
                    failure = (true, "Activity not found.", 404);
                    return;
                }
            }

            var cutoff = DateTimeOffset.UtcNow.AddMinutes(-30);
            var activePendingOrders = await db.TicketOrders.AsNoTracking()
                .CountAsync(o =>
                    o.ActivityId == activity.Id &&
                    o.Status == PaymentStatus.Pending &&
                    o.CreatedAt > cutoff &&
                    o.UserId != userId, ct);

            var (allowed, reason, statusCode) = activity.ValidatePaidCheckout(userId, DateTimeOffset.UtcNow, activePendingOrders);
            if (!allowed)
            {
                failure = (true, reason!, statusCode);
                return;
            }

            var alreadyPaid = await db.TicketOrders.AsNoTracking()
                .AnyAsync(o => o.ActivityId == activity.Id && o.UserId == userId && o.Status == PaymentStatus.Paid, ct);
            if (alreadyPaid)
            {
                failure = (true, "You already have a ticket for this activity.", 409);
                return;
            }

            var hasActivePending = await db.TicketOrders.AsNoTracking()
                .AnyAsync(o =>
                    o.ActivityId == activity.Id &&
                    o.UserId == userId &&
                    o.Status == PaymentStatus.Pending &&
                    o.CreatedAt > cutoff, ct);
            if (hasActivePending)
            {
                failure = (true, "You already have an active pending checkout for this activity.", 409);
                return;
            }

            order = TicketOrder.Create(activity.Id, userId, activity.Price, activity.Currency);
            db.TicketOrders.Add(order);
            await db.SaveChangesAsync(ct);

            if (tx is not null)
            {
                await tx.CommitAsync(ct);
            }
        });

        if (cachedInsideLock is not null)
        {
            HttpContext.Response.ContentType = "application/json";
            HttpContext.Response.StatusCode = cachedInsideLock.StatusCode;
            await HttpContext.Response.WriteAsync(cachedInsideLock.ResponseJson, ct);
            return;
        }

        if (failure.Failed || activity is null || order is null)
        {
            await Send.ResponseAsync(
                ApiResponse<CheckoutSessionResult>.Fail((HttpStatusCode)failure.StatusCode, failure.Reason ?? "Unable to create checkout session."),
                failure.StatusCode == 0 ? 400 : failure.StatusCode,
                ct);
            return;
        }

        var clientUrl = (config["ClientAppUrl"] ?? config["ClientUrl"] ?? "http://localhost:3000").TrimEnd('/');
        var successUrl = $"{clientUrl}/payment/success";
        var cancelUrl = $"{clientUrl}/activities/{activity.Id}";

        CheckoutSessionResult session;
        try
        {
            session = await paymentService.CreateCheckoutSessionAsync(order, activity, user, successUrl, cancelUrl, ct);
        }
        catch
        {
            order.MarkExpired();
            await db.SaveChangesAsync(CancellationToken.None);
            throw;
        }

        order.AttachStripeSession(session.SessionId);
        metrics?.RecordTicketOrderCreated(order.Currency);

        var response = ApiResponse<CheckoutSessionResult>.Ok(session);
        if (scopeKey is not null)
        {
            db.IdempotencyRecords.Add(IdempotencyRecord.Create(
                scopeKey,
                200,
                JsonSerializer.Serialize(response, WebJsonOptions),
                TimeSpan.FromHours(24)));
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (
            (ex.InnerException is PostgresException { SqlState: "23505" } ||
             ex.InnerException is SqlException { Number: 2601 or 2627 }) && scopeKey is not null)
        {
            db.ChangeTracker.Clear();
            var existing = await db.IdempotencyRecords.AsNoTracking()
                .FirstOrDefaultAsync(r => r.ScopeKey == scopeKey, ct);
            if (existing is not null)
            {
                HttpContext.Response.ContentType = "application/json";
                HttpContext.Response.StatusCode = existing.StatusCode;
                await HttpContext.Response.WriteAsync(existing.ResponseJson, ct);
                return;
            }
            throw;
        }

        await Send.OkAsync(response, ct);
    }
}
