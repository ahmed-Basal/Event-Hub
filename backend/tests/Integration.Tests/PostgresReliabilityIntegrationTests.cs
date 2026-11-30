using DevMeet.API;
using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Payments;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Testcontainers.PostgreSql;

namespace Integration.Tests;

[Trait("Category", "Integration")]
public sealed class PostgresReliabilityIntegrationTests : IAsyncLifetime
{
    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder()
        .WithImage("postgres:17-alpine")
        .WithDatabase("devmeet_test")
        .WithUsername("postgres")
        .WithPassword("postgres")
        .Build();

    public async Task InitializeAsync()
    {
        await _postgres.StartAsync();

        await using var db = CreateDbContext();
        await db.Database.MigrateAsync();
    }

    public async Task DisposeAsync()
    {
        await _postgres.DisposeAsync();
    }

    private AppDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql(_postgres.GetConnectionString())
            .Options;
        return new AppDbContext(options);
    }

    [Fact]
    public async Task ProcessedWebhookEvents_ShouldRejectDuplicateEventId()
    {
        var eventId = $"evt_{Guid.NewGuid():N}";

        await using (var db1 = CreateDbContext())
        {
            db1.ProcessedWebhookEvents.Add(ProcessedWebhookEvent.Create(eventId, "checkout.session.completed", "ord-1"));
            await db1.SaveChangesAsync();
        }

        await using (var db2 = CreateDbContext())
        {
            db2.ProcessedWebhookEvents.Add(ProcessedWebhookEvent.Create(eventId, "checkout.session.completed", "ord-1"));
            var ex = await Assert.ThrowsAsync<DbUpdateException>(() => db2.SaveChangesAsync());
            var pgEx = Assert.IsType<PostgresException>(ex.InnerException);
            Assert.Equal("23505", pgEx.SqlState);
        }
    }

    [Fact]
    public async Task IdempotencyRecords_ShouldPersistAndRetrieveByScopeKey()
    {
        var scopeKey = $"checkout:user1:act1:{Guid.NewGuid()}";

        await using (var db1 = CreateDbContext())
        {
            db1.IdempotencyRecords.Add(IdempotencyRecord.Create(scopeKey, 200, "{\"orderId\":\"ord-1\"}", TimeSpan.FromMinutes(30)));
            await db1.SaveChangesAsync();
        }

        await using (var db2 = CreateDbContext())
        {
            var cached = await db2.IdempotencyRecords.AsNoTracking()
                .FirstOrDefaultAsync(r => r.ScopeKey == scopeKey);
            Assert.NotNull(cached);
            Assert.Equal(200, cached.StatusCode);
            Assert.Contains("ord-1", cached.ResponseJson);
        }
    }

    [Fact]
    public async Task Activity_WaitlistPromotion_ShouldPersistAcrossScopes()
    {
        var actId = $"act-{Guid.NewGuid():N}";

        await using (var db1 = CreateDbContext())
        {
            var act = Activity.Create("Capacity Event", "Desc", "backend", DateTimeOffset.UtcNow.AddDays(3), "Cairo", "Venue", 30.0, 31.0, id: actId, maxCapacity: 2);
            act.AddAttendee("host-1", isHost: true);
            act.AddAttendee("user-2", isHost: false);
            act.JoinWaitlist("user-3");
            db1.Activities.Add(act);
            await db1.SaveChangesAsync();
        }

        await using (var db2 = CreateDbContext())
        {
            var act = await db2.Activities
                .Include(a => a.Attendees)
                .Include(a => a.Waitlist)
                .SingleAsync(a => a.Id == actId);

            act.RemoveAttendee("user-2");
            var promoted = act.PopNextWaitlistedUser();
            Assert.Equal("user-3", promoted);
            await db2.SaveChangesAsync();
        }

        await using (var db3 = CreateDbContext())
        {
            var act = await db3.Activities
                .Include(a => a.Attendees)
                .Include(a => a.Waitlist)
                .SingleAsync(a => a.Id == actId);

            Assert.Contains(act.Attendees, a => a.UserId == "user-3");
            Assert.Empty(act.Waitlist);
        }
    }
}
