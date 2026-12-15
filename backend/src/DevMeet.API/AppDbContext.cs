using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Audit;
using DevMeet.API.Features.Comments;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Features.Outbox;
using DevMeet.API.Features.Payments;
using DevMeet.API.Features.Profiles;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options)
    : DbContext(options), IDataProtectionKeyContext
{
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();
    public DbSet<Activity> Activities => Set<Activity>();
    public DbSet<ActivityAttendee> ActivityAttendees => Set<ActivityAttendee>();
    public DbSet<ActivityWaitlistEntry> ActivityWaitlistEntries => Set<ActivityWaitlistEntry>();
    public DbSet<Comment> Comments => Set<Comment>();
    public DbSet<Photo> Photos => Set<Photo>();
    public DbSet<StoredPhoto> StoredPhotos => Set<StoredPhoto>();
    public DbSet<UserFollowing> UserFollowings => Set<UserFollowing>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<UserPushToken> UserPushTokens => Set<UserPushToken>();
    public DbSet<TicketOrder> TicketOrders => Set<TicketOrder>();
    public DbSet<ProcessedWebhookEvent> ProcessedWebhookEvents => Set<ProcessedWebhookEvent>();
    public DbSet<IdempotencyRecord> IdempotencyRecords => Set<IdempotencyRecord>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

        if (Database.IsSqlServer())
        {
            // Replace PostgreSQL xmin concurrency token with SQL Server rowversion
            modelBuilder.Entity<Activity>().Ignore("xmin");
            modelBuilder.Entity<Activity>().Property<byte[]>("RowVersion").IsRowVersion();

            modelBuilder.Entity<TicketOrder>().Ignore("xmin");
            modelBuilder.Entity<TicketOrder>().Property<byte[]>("RowVersion").IsRowVersion();
            modelBuilder.Entity<TicketOrder>().Property(o => o.StripeSessionId).HasMaxLength(255);
            modelBuilder.Entity<TicketOrder>().Property(o => o.StripePaymentIntentId).HasMaxLength(255);

            // SQL Server cannot index nvarchar(max) and forbids multiple cascade paths to the same table
            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                foreach (var fk in entityType.GetForeignKeys())
                {
                    if (fk.DeleteBehavior == DeleteBehavior.Cascade && fk.PrincipalEntityType.ClrType == typeof(AppUser))
                    {
                        fk.DeleteBehavior = DeleteBehavior.NoAction;
                    }
                }

                foreach (var index in entityType.GetIndexes())
                {
                    foreach (var prop in index.Properties)
                    {
                        if (prop.ClrType == typeof(string) && prop.GetMaxLength() is null)
                        {
                            prop.SetMaxLength(450);
                        }
                    }
                }
            }
        }
    }
}
