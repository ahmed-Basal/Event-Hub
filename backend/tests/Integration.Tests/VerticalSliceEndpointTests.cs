using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using DevMeet.API;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Features.Payments;
using DevMeet.API.Shared;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Integration.Tests;

[Trait("Category", "Integration")]
public sealed class VerticalSliceEndpointTests(DevMeetWebApplicationFactory factory)
    : IClassFixture<DevMeetWebApplicationFactory>
{
    private static readonly JsonSerializerOptions JsonOpts = new() { PropertyNameCaseInsensitive = true };

    private HttpClient CreateClientForUser(string userId, string username, string roles = "User")
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Test-UserId", userId);
        client.DefaultRequestHeaders.Add("X-Test-Username", username);
        client.DefaultRequestHeaders.Add("X-Test-Email", $"{username}@test.local");
        client.DefaultRequestHeaders.Add("X-Test-Roles", roles);
        return client;
    }

    private async Task EnsureUserInDbAsync(string userId, string username, params string[] roles)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        if (!await db.Users.AnyAsync(u => u.Id == userId))
        {
            db.Users.Add(AppUser.Create(userId, username, $"{username}@test.local", username, roles: roles));
            await db.SaveChangesAsync();
        }
    }

    [Fact]
    public async Task HealthChecks_ShouldReturnHealthy()
    {
        var client = factory.CreateClient();
        var live = await client.GetAsync("/health/live");
        var ready = await client.GetAsync("/health/ready");

        Assert.Equal(HttpStatusCode.OK, live.StatusCode);
        Assert.Equal(HttpStatusCode.OK, ready.StatusCode);
    }

    [Fact]
    public async Task ActivityLifecycle_And_WaitlistPromotion_ShouldPersistAndNotifyDirectly()
    {
        await EnsureUserInDbAsync("host-vsa", "hostvsa", AppRoles.Organizer, AppRoles.User);
        await EnsureUserInDbAsync("user-vsa-1", "uservsa1", AppRoles.User);
        await EnsureUserInDbAsync("user-vsa-2", "uservsa2", AppRoles.User);

        var hostClient = CreateClientForUser("host-vsa", "hostvsa", "Organizer,User");
        var u1Client = CreateClientForUser("user-vsa-1", "uservsa1", "User");
        var u2Client = CreateClientForUser("user-vsa-2", "uservsa2", "User");

        var createRes = await hostClient.PostAsJsonAsync("/api/activities", new
        {
            title = "VSA Capacity Meetup",
            description = "Pure Vertical Slices",
            category = "backend",
            date = DateTimeOffset.UtcNow.AddDays(5),
            city = "Cairo",
            venue = "Greek Campus",
            latitude = 30.04,
            longitude = 31.23,
            level = "All Levels",
            price = 0,
            maxCapacity = 2
        });

        Assert.Equal(HttpStatusCode.OK, createRes.StatusCode);
        var created = await createRes.Content.ReadFromJsonAsync<ApiResponse<string>>(JsonOpts);
        var activityId = created!.Data!;

        // User 1 joins (takes seat 2 of 2)
        var join1 = await u1Client.PostAsync($"/api/activities/{activityId}/attend", null);
        Assert.Equal(HttpStatusCode.OK, join1.StatusCode);

        // User 2 joins -> waitlisted
        var join2 = await u2Client.PostAsync($"/api/activities/{activityId}/attend", null);
        Assert.Equal(HttpStatusCode.OK, join2.StatusCode);
        var join2Body = await join2.Content.ReadFromJsonAsync<ApiResponse<string>>(JsonOpts);
        Assert.Contains("waitlist", join2Body!.Data!, StringComparison.OrdinalIgnoreCase);

        // User 1 leaves -> User 2 promoted + WaitlistPromoted notification persisted
        var leave1 = await u1Client.PostAsync($"/api/activities/{activityId}/attend", null);
        Assert.Equal(HttpStatusCode.OK, leave1.StatusCode);

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var promotedNotification = await db.Notifications.AsNoTracking()
            .AnyAsync(n => n.RecipientId == "user-vsa-2" && n.Type == NotificationType.WaitlistPromoted);
        Assert.True(promotedNotification);
    }

    [Fact]
    public async Task PaidActivity_CannotBeJoinedViaFreeAttendEndpoint()
    {
        await EnsureUserInDbAsync("host-paid", "hostpaid", AppRoles.Organizer, AppRoles.User);
        await EnsureUserInDbAsync("buyer-free-bypass", "buyerfree", AppRoles.User);

        var hostClient = CreateClientForUser("host-paid", "hostpaid", "Organizer,User");
        var buyerClient = CreateClientForUser("buyer-free-bypass", "buyerfree", "User");

        var createRes = await hostClient.PostAsJsonAsync("/api/activities", new
        {
            title = "Paid Workshop",
            description = "Paid",
            category = "ai",
            date = DateTimeOffset.UtcNow.AddDays(7),
            city = "Cairo",
            venue = "Smart Village",
            latitude = 30.07,
            longitude = 31.01,
            price = 50,
            currency = "usd",
            maxCapacity = 10
        });
        var created = await createRes.Content.ReadFromJsonAsync<ApiResponse<string>>(JsonOpts);

        var attendRes = await buyerClient.PostAsync($"/api/activities/{created!.Data}/attend", null);
        Assert.Equal(HttpStatusCode.BadRequest, attendRes.StatusCode);
    }

    [Fact]
    public async Task StripeWebhook_Idempotency_Checkout_Refund_And_AuditLog_ShouldWorkEndToEnd()
    {
        await EnsureUserInDbAsync("admin-vsa", "adminvsa", AppRoles.Admin, AppRoles.Organizer, AppRoles.User);
        await EnsureUserInDbAsync("buyer-vsa", "buyervsa", AppRoles.User);

        var adminClient = CreateClientForUser("admin-vsa", "adminvsa", "Admin,Organizer,User");
        var buyerClient = CreateClientForUser("buyer-vsa", "buyervsa", "User");

        var createRes = await adminClient.PostAsJsonAsync("/api/activities", new
        {
            title = "Webhook Paid Event",
            description = "Stripe Webhook Verification",
            category = "devops",
            date = DateTimeOffset.UtcNow.AddDays(6),
            city = "Giza",
            venue = "Creativa",
            latitude = 30.02,
            longitude = 31.20,
            price = 35,
            currency = "usd",
            maxCapacity = 20
        });
        var activityId = (await createRes.Content.ReadFromJsonAsync<ApiResponse<string>>(JsonOpts))!.Data!;

        // 1. Checkout with Idempotency-Key
        var idempKey = Guid.NewGuid().ToString();
        using var req1 = new HttpRequestMessage(HttpMethod.Post, $"/api/payments/checkout/{activityId}");
        req1.Headers.Add("Idempotency-Key", idempKey);
        var checkout1 = await buyerClient.SendAsync(req1);
        Assert.Equal(HttpStatusCode.OK, checkout1.StatusCode);
        var body1 = await checkout1.Content.ReadAsStringAsync();

        using var req2 = new HttpRequestMessage(HttpMethod.Post, $"/api/payments/checkout/{activityId}");
        req2.Headers.Add("Idempotency-Key", idempKey);
        var checkout2 = await buyerClient.SendAsync(req2);
        var body2 = await checkout2.Content.ReadAsStringAsync();
        Assert.True(
            System.Text.Json.Nodes.JsonNode.DeepEquals(
                System.Text.Json.Nodes.JsonNode.Parse(body1),
                System.Text.Json.Nodes.JsonNode.Parse(body2)),
            $"Idempotent checkout responses differed:\n1: {body1}\n2: {body2}");

        using var doc = JsonDocument.Parse(body1);
        var orderId = doc.RootElement.GetProperty("data").GetProperty("orderId").GetString()!;

        // 2. Invalid webhook signature -> 400
        var anonClient = factory.CreateClient();
        using var badHook = new HttpRequestMessage(HttpMethod.Post, "/api/payments/webhook")
        {
            Content = new StringContent("{}", Encoding.UTF8, "application/json")
        };
        badHook.Headers.Add("Stripe-Signature", "bad_sig");
        var badRes = await anonClient.SendAsync(badHook);
        Assert.Equal(HttpStatusCode.BadRequest, badRes.StatusCode);

        // 3. Valid checkout.session.completed webhook -> fulfills order & adds attendee
        var completedPayload = JsonSerializer.Serialize(new
        {
            id = $"evt_{Guid.NewGuid():N}",
            type = "checkout.session.completed",
            orderId,
            paymentIntentId = $"pi_{Guid.NewGuid():N}"
        });
        using var goodHook = new HttpRequestMessage(HttpMethod.Post, "/api/payments/webhook")
        {
            Content = new StringContent(completedPayload, Encoding.UTF8, "application/json")
        };
        goodHook.Headers.Add("Stripe-Signature", "valid_sig");
        var goodRes = await anonClient.SendAsync(goodHook);
        Assert.Equal(HttpStatusCode.OK, goodRes.StatusCode);

        // Duplicate webhook delivery -> 200 duplicate=true
        using var dupHook = new HttpRequestMessage(HttpMethod.Post, "/api/payments/webhook")
        {
            Content = new StringContent(completedPayload, Encoding.UTF8, "application/json")
        };
        dupHook.Headers.Add("Stripe-Signature", "valid_sig");
        var dupRes = await anonClient.SendAsync(dupHook);
        Assert.Equal(HttpStatusCode.OK, dupRes.StatusCode);
        Assert.Contains("duplicate", await dupRes.Content.ReadAsStringAsync());

        // 4. Verify attendee + CheckInCode + CheckIn endpoint + AuditLog
        string checkInCode;
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var order = await db.TicketOrders.AsNoTracking().SingleAsync(o => o.Id == orderId);
            Assert.Equal(PaymentStatus.Paid, order.Status);
            Assert.NotNull(order.CheckInCode);
            checkInCode = order.CheckInCode!;

            var isAttendee = await db.ActivityAttendees.AsNoTracking()
                .AnyAsync(a => a.ActivityId == activityId && a.UserId == "buyer-vsa");
            Assert.True(isAttendee);
        }

        var checkInRes = await adminClient.PostAsJsonAsync("/api/payments/check-in", new { checkInCode });
        Assert.Equal(HttpStatusCode.OK, checkInRes.StatusCode);

        var dupCheckInRes = await adminClient.PostAsJsonAsync("/api/payments/check-in", new { checkInCode });
        Assert.Equal(HttpStatusCode.BadRequest, dupCheckInRes.StatusCode);

        // 5. Verify AuditLogs recorded CheckIn
        var auditRes = await adminClient.GetAsync("/api/admin/audit-logs");
        Assert.Equal(HttpStatusCode.OK, auditRes.StatusCode);
        var auditBody = await auditRes.Content.ReadAsStringAsync();
        Assert.Contains("TicketCheckedIn", auditBody);
    }

    [Fact]
    public async Task FollowToggle_ShouldPersistDirectNewFollowerNotification()
    {
        await EnsureUserInDbAsync("obs-vsa", "obsvsa", AppRoles.User);
        await EnsureUserInDbAsync("tgt-vsa", "tgtvsa", AppRoles.User);

        var obsClient = CreateClientForUser("obs-vsa", "obsvsa", "User");
        var res = await obsClient.PostAsync("/api/profiles/tgtvsa/follow", null);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var exists = await db.Notifications.AsNoTracking()
            .AnyAsync(n => n.RecipientId == "tgt-vsa" && n.ActorId == "obs-vsa" && n.Type == NotificationType.NewFollower);
        Assert.True(exists);
    }
}
