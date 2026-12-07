using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Comments;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Features.Payments;
using DevMeet.API.Features.Profiles;
using DevMeet.API.Shared;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API;

public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext db, ILogger logger, CancellationToken ct = default)
    {
        if (!await db.Users.AnyAsync(ct))
        {
            var users = new[]
            {
                AppUser.Create(
                    id: SeedConstants.Users.AdminId,
                    userName: "admin",
                    email: "admin@test.com",
                    displayName: "Karim El-Sayed",
                    bio: "Principal Backend Engineer & DevMeet Egypt Lead.",
                    picture: null,
                    roles: [AppRoles.Admin, AppRoles.Organizer, AppRoles.User]),
                AppUser.Create(
                    id: SeedConstants.Users.SaraId,
                    userName: "sara",
                    email: "sara@test.com",
                    displayName: "Salma Abdelrahman",
                    bio: "Cloud & .NET Community Lead in Cairo.",
                    picture: null,
                    roles: [AppRoles.Organizer, AppRoles.User]),
                AppUser.Create(
                    id: SeedConstants.Users.OmarId,
                    userName: "omar",
                    email: "omar@test.com",
                    displayName: "Omar El-Shazly",
                    bio: "Frontend Architect & React Alexandria Lead.",
                    picture: null,
                    roles: [AppRoles.Organizer, AppRoles.User]),
                AppUser.Create(
                    id: SeedConstants.Users.BobId,
                    userName: "bob",
                    email: "bob@test.com",
                    displayName: "Youssef Mansour",
                    bio: "Full-Stack Software Engineer in Maadi, Cairo.",
                    picture: null,
                    roles: [AppRoles.User])
            };

            db.Users.AddRange(users);
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Seeded {Count} users.", users.Length);
        }
        else
        {
            var upgrades = new (string Id, string LegacyName, string NewName, string NewBio)[]
            {
                (SeedConstants.Users.AdminId, "Admin User", "Karim El-Sayed", "Principal Backend Engineer & DevMeet Egypt Lead."),
                (SeedConstants.Users.SaraId, "Sara Hassan", "Salma Abdelrahman", "Cloud & .NET Community Lead in Cairo."),
                (SeedConstants.Users.OmarId, "Omar Khaled", "Omar El-Shazly", "Frontend Architect & React Alexandria Lead."),
                (SeedConstants.Users.BobId, "Bob Smith", "Youssef Mansour", "Full-Stack Software Engineer in Maadi, Cairo."),
            };
            var seedIds = upgrades.Select(u => u.Id).ToArray();
            var existingSeedUsers = await db.Users.Where(u => seedIds.Contains(u.Id)).ToListAsync(ct);
            var changed = false;
            foreach (var u in existingSeedUsers)
            {
                var match = upgrades.FirstOrDefault(x => x.Id == u.Id);
                if (match.Id is not null && string.Equals(u.DisplayName, match.LegacyName, StringComparison.Ordinal))
                {
                    u.UpdateProfile(match.NewName, match.NewBio);
                    changed = true;
                }
            }
            if (changed)
            {
                await db.SaveChangesAsync(ct);
                logger.LogInformation("Upgraded legacy seeded user display names to localized Egyptian names.");
            }
        }

        // Idempotently provision live Clerk demo role accounts (Admin, Organizer, Moderator, User)
        // so UserRoleCache resolves their exact roles on first authenticated request.
        var demoIds = SeedConstants.DemoAccounts.All.Select(d => d.ClerkUserId).ToArray();
        var demoEmails = SeedConstants.DemoAccounts.All.Select(d => d.Email.ToLowerInvariant()).ToArray();
        var existingDemoUsers = await db.Users
            .Where(u => demoIds.Contains(u.Id) || demoEmails.Contains(u.Email.ToLower()))
            .ToListAsync(ct);

        var demoAdded = 0;
        foreach (var spec in SeedConstants.DemoAccounts.All)
        {
            var exists = existingDemoUsers.Any(u =>
                u.Id == spec.ClerkUserId ||
                u.Email.Equals(spec.Email, StringComparison.OrdinalIgnoreCase) ||
                u.UserName.Equals(spec.Username, StringComparison.OrdinalIgnoreCase));

            if (!exists)
            {
                db.Users.Add(AppUser.Create(
                    id: spec.ClerkUserId,
                    userName: spec.Username,
                    email: spec.Email,
                    displayName: spec.DisplayName,
                    bio: spec.Bio,
                    picture: null,
                    roles: spec.Roles));
                demoAdded++;
            }
        }

        if (demoAdded > 0)
        {
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Provisioned {Count} live Clerk demo role accounts.", demoAdded);
        }

        if (!await db.UserFollowings.AnyAsync(ct))
        {
            db.UserFollowings.AddRange(
                UserFollowing.Create(SeedConstants.Users.BobId, SeedConstants.Users.SaraId),
                UserFollowing.Create(SeedConstants.Users.BobId, SeedConstants.Users.OmarId),
                UserFollowing.Create(SeedConstants.Users.SaraId, SeedConstants.Users.OmarId));
            await db.SaveChangesAsync(ct);
        }

        if (!await db.Activities.AnyAsync(ct))
        {
            var now = DateTimeOffset.UtcNow;

            var dotnetCairo = Activity.Create(
                title: ".NET 11 & Vertical Slices Cairo",
                description: "Deep dive into Vertical Slice Architecture, FastEndpoints, and Hangfire background workers in production.",
                category: "backend",
                date: now.AddDays(5),
                city: "Cairo",
                venue: "The Greek Campus, Downtown",
                latitude: 30.0444,
                longitude: 31.2357,
                image: "/images/categoryImages/backend.jpg",
                level: "Intermediate",
                tags: ["dotnet", "vsa", "hangfire"],
                id: SeedConstants.Activities.DotNetCairoId,
                maxCapacity: 2);
            dotnetCairo.AddAttendee(SeedConstants.Users.SaraId, isHost: true);
            dotnetCairo.AddAttendee(SeedConstants.Users.BobId, isHost: false);
            dotnetCairo.JoinWaitlist(SeedConstants.Users.OmarId, now.AddMinutes(-15));

            var reactAlex = Activity.Create(
                title: "Next.js 15 & React 19 Patterns",
                description: "Building clean frontend feature slices with BFF OIDC authentication and TanStack Query.",
                category: "frontend",
                date: now.AddDays(10),
                city: "Alexandria",
                venue: "Bibliotheca Alexandrina Conference Center",
                latitude: 31.2089,
                longitude: 29.9092,
                image: "/images/categoryImages/frontend.jpg",
                level: "All Levels",
                tags: ["react", "nextjs", "typescript"],
                id: SeedConstants.Activities.ReactAlexId,
                maxCapacity: 60);
            reactAlex.AddAttendee(SeedConstants.Users.OmarId, isHost: true);
            reactAlex.AddAttendee(SeedConstants.Users.SaraId, isHost: false);

            var aiWorkshop = Activity.Create(
                title: "Applied AI Engineering Bootcamp",
                description: "Hands-on full-day workshop on RAG pipelines, evaluation harnesses, and scalable inference.",
                category: "ai",
                date: now.AddDays(14),
                city: "Cairo",
                venue: "Smart Village Tech Hub",
                latitude: 30.0715,
                longitude: 31.0169,
                image: "/images/categoryImages/dataanalysis.jpg",
                level: "Advanced",
                tags: ["ai", "llm", "python"],
                id: SeedConstants.Activities.AiWorkshopId,
                price: 49.00m,
                currency: "usd",
                maxCapacity: 40);
            aiWorkshop.AddAttendee(SeedConstants.Users.SaraId, isHost: true);
            aiWorkshop.AddAttendee(SeedConstants.Users.BobId, isHost: false);

            var cloudSummit = Activity.Create(
                title: "Cloud Native & Observability Summit",
                description: "OpenTelemetry tracing, Prometheus alerting, Grafana dashboards, and Keycloak zero-trust auth.",
                category: "devops",
                date: now.AddDays(21),
                city: "Giza",
                venue: "Creativa Innovation Hub",
                latitude: 30.0296,
                longitude: 31.2088,
                image: "/images/categoryImages/devops.jpg",
                level: "Intermediate",
                tags: ["otel", "docker", "kubernetes"],
                id: SeedConstants.Activities.CloudSummitId,
                price: 25.00m,
                currency: "usd",
                maxCapacity: 100);
            cloudSummit.AddAttendee(SeedConstants.Users.AdminId, isHost: true);

            var securityMeetup = Activity.Create(
                title: "OAuth 2.1, PKCE & TOTP Hardening",
                description: "Practical security walkthrough for modern SPAs and microservices using Keycloak 26.",
                category: "security",
                date: now.AddDays(-7),
                city: "Cairo",
                venue: "Maadi Tech Loft",
                latitude: 29.9602,
                longitude: 31.2569,
                image: "/images/categoryImages/cybersecurity.jpg",
                level: "All Levels",
                tags: ["security", "keycloak", "oauth"],
                id: SeedConstants.Activities.SecurityMeetupId,
                maxCapacity: 35);
            securityMeetup.AddAttendee(SeedConstants.Users.OmarId, isHost: true);
            securityMeetup.AddAttendee(SeedConstants.Users.BobId, isHost: false);

            var upcomingReminder = Activity.Create(
                title: "Cairo Architecture Coffee & Code",
                description: "Morning architectural roundtable starting within 24 hours — verifies Hangfire reminder dispatch.",
                category: "backend",
                date: now.AddHours(23),
                city: "Cairo",
                venue: "Zamalek Coworking Space",
                latitude: 30.0609,
                longitude: 31.2197,
                image: "/images/categoryImages/culture.jpg",
                level: "All Levels",
                tags: ["architecture", "coffee", "networking"],
                id: SeedConstants.Activities.UpcomingReminderId,
                maxCapacity: 15);
            upcomingReminder.AddAttendee(SeedConstants.Users.SaraId, isHost: true);
            upcomingReminder.AddAttendee(SeedConstants.Users.BobId, isHost: false);

            db.Activities.AddRange(dotnetCairo, reactAlex, aiWorkshop, cloudSummit, securityMeetup, upcomingReminder);
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Seeded 6 DevMeet activities.");
        }

        if (!await db.Comments.AnyAsync(ct))
        {
            var now = DateTimeOffset.UtcNow;
            db.Comments.AddRange(
                Comment.Create(
                    SeedConstants.Activities.DotNetCairoId,
                    SeedConstants.Users.BobId,
                    "Excited for the Hangfire & Vertical Slices deep dive!",
                    now.AddHours(-6),
                    "cmt-seed-001"),
                Comment.Create(
                    SeedConstants.Activities.DotNetCairoId,
                    SeedConstants.Users.OmarId,
                    "On the waitlist — hope a seat opens up!",
                    now.AddHours(-2),
                    "cmt-seed-002"));
            await db.SaveChangesAsync(ct);
        }

        if (!await db.TicketOrders.AnyAsync(ct))
        {
            var paidOrder = TicketOrder.Create(
                activityId: SeedConstants.Activities.AiWorkshopId,
                userId: SeedConstants.Users.BobId,
                amount: 49.00m,
                currency: "usd",
                id: "ord-seed-paid-001",
                createdAt: DateTimeOffset.UtcNow.AddDays(-2));
            paidOrder.AttachStripeSession("cs_seed_paid_001");
            paidOrder.MarkPaid("pi_seed_paid_001");

            var stalePendingOrder = TicketOrder.Create(
                activityId: SeedConstants.Activities.CloudSummitId,
                userId: SeedConstants.Users.BobId,
                amount: 25.00m,
                currency: "usd",
                id: "ord-seed-stale-002",
                createdAt: DateTimeOffset.UtcNow.AddHours(-2));
            stalePendingOrder.AttachStripeSession("cs_seed_stale_002");

            db.TicketOrders.AddRange(paidOrder, stalePendingOrder);
            await db.SaveChangesAsync(ct);
        }

        if (!await db.Notifications.AnyAsync(ct))
        {
            db.Notifications.AddRange(
                Notification.Create(
                    recipientId: SeedConstants.Users.BobId,
                    type: NotificationType.TicketPurchased,
                    message: "Your ticket for Applied AI Engineering Bootcamp is confirmed!",
                    targetUrl: $"/activities/{SeedConstants.Activities.AiWorkshopId}",
                    id: "notif-seed-001"),
                Notification.Create(
                    recipientId: SeedConstants.Users.SaraId,
                    type: NotificationType.ActivityJoined,
                    message: "Youssef Mansour joined '.NET 11 & Vertical Slices Cairo'.",
                    actorId: SeedConstants.Users.BobId,
                    targetUrl: $"/activities/{SeedConstants.Activities.DotNetCairoId}",
                    id: "notif-seed-002"),
                Notification.Create(
                    recipientId: SeedConstants.Users.OmarId,
                    type: NotificationType.NewFollower,
                    message: "Youssef Mansour started following you.",
                    actorId: SeedConstants.Users.BobId,
                    targetUrl: "/profiles/bob",
                    id: "notif-seed-003"));
            await db.SaveChangesAsync(ct);
        }
    }
}
