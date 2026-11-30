using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Comments;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Features.Payments;
using DevMeet.API.Features.Profiles;
using DevMeet.API.Shared;

namespace Core.Tests;

public class RichDomainModelsTests
{
    [Fact]
    public void Activity_Create_ShouldInitializeNormalizedProperties()
    {
        var activity = Activity.Create(
            title: "  .NET 11 Conf  ",
            description: "Deep dive",
            category: "BackEnd",
            date: DateTimeOffset.UtcNow.AddDays(5),
            city: "Cairo",
            venue: "Greek Campus",
            latitude: 30.04,
            longitude: 31.23,
            price: -10m,
            currency: "USD",
            maxCapacity: 50);

        Assert.Equal(".NET 11 Conf", activity.Title);
        Assert.Equal("net-11-conf", activity.Slug);
        Assert.Equal(0m, activity.Price);
        Assert.Equal("usd", activity.Currency);
        Assert.Equal(50, activity.MaxCapacity);
        Assert.False(activity.IsCancelled);
    }

    [Fact]
    public void Activity_DomainGuards_ShouldEnforceFreeJoinAndPaidCheckoutRules()
    {
        var now = DateTimeOffset.UtcNow;
        var paidFull = Activity.Create(
            "Paid Summit", "Desc", "devops", now.AddDays(3),
            "Cairo", "Venue", 30.0, 31.0, price: 50m, maxCapacity: 1);
        paidFull.AddAttendee("host-1", isHost: true);

        Assert.False(paidFull.ValidateFreeJoin().Allowed);

        var soldOut = paidFull.ValidatePaidCheckout("buyer-2", now);
        Assert.False(soldOut.Allowed);
        Assert.Equal(409, soldOut.StatusCode);

        var openPaid = Activity.Create(
            "Open Paid", "Desc", "ai", now.AddDays(3),
            "Cairo", "Venue", 30.0, 31.0, price: 30m, maxCapacity: 5);
        Assert.True(openPaid.ValidatePaidCheckout("buyer-1", now).Allowed);

        openPaid.Cancel();
        var cancelledCheck = openPaid.ValidatePaidCheckout("buyer-1", now);
        Assert.False(cancelledCheck.Allowed);
        Assert.Equal(400, cancelledCheck.StatusCode);

        // Active pending checkout orders must count toward capacity to prevent overselling
        var limitedPaid = Activity.Create(
            "Limited Paid", "Desc", "ai", now.AddDays(3),
            "Cairo", "Venue", 30.0, 31.0, price: 30m, maxCapacity: 2);
        limitedPaid.AddAttendee("host-1", isHost: true);
        var heldSoldOut = limitedPaid.ValidatePaidCheckout("buyer-2", now, activePendingOrders: 1);
        Assert.False(heldSoldOut.Allowed);
        Assert.Equal(409, heldSoldOut.StatusCode);
    }

    [Fact]
    public void Activity_ToggleAttendance_ShouldCoverHostAttendeeAndWaitlistStates()
    {
        var future = DateTimeOffset.UtcNow.AddDays(4);
        var activity = Activity.Create(
            "State Machine Meetup", "Desc", "BackEnd", future,
            "Cairo", "Campus", 30.0, 31.0, maxCapacity: 2);
        activity.AddAttendee("host-1", isHost: true);

        // Free attendee joins open spot
        var join = activity.ToggleAttendance("user-2");
        Assert.Equal(AttendanceToggleAction.AttendeeJoined, join.Action);
        Assert.True(activity.IsFull);

        // Next user joins waitlist
        var joinWaitlist = activity.ToggleAttendance("user-3");
        Assert.Equal(AttendanceToggleAction.WaitlistJoined, joinWaitlist.Action);
        Assert.Single(activity.Waitlist);

        // Leaving waitlist removes them cleanly
        var leaveWaitlist = activity.ToggleAttendance("user-3");
        Assert.Equal(AttendanceToggleAction.WaitlistLeft, leaveWaitlist.Action);
        Assert.Empty(activity.Waitlist);

        // Re-join waitlist then confirmed attendee leaves -> waitlisted user promoted
        Assert.Equal(AttendanceToggleAction.WaitlistJoined, activity.ToggleAttendance("user-3").Action);
        var leaveAndPromote = activity.ToggleAttendance("user-2");
        Assert.Equal(AttendanceToggleAction.AttendeeLeft, leaveAndPromote.Action);
        Assert.Equal("user-3", leaveAndPromote.PromotedUserId);
        Assert.Contains(activity.Attendees, a => a.UserId == "user-3");

        // Host toggles cancel and reactivate
        Assert.Equal(AttendanceToggleAction.HostCancelled, activity.ToggleAttendance("host-1").Action);
        Assert.True(activity.IsCancelled);
        Assert.Equal(AttendanceToggleAction.Rejected, activity.ToggleAttendance("user-4").Action);

        Assert.Equal(AttendanceToggleAction.HostReactivated, activity.ToggleAttendance("host-1").Action);
        Assert.False(activity.IsCancelled);

        // Paid activity rejects free toggle
        var paid = Activity.Create("Paid", "Desc", "ai", future, "Cairo", "V", 30, 31, price: 25m);
        Assert.Equal(AttendanceToggleAction.Rejected, paid.ToggleAttendance("user-5").Action);
    }

    [Fact]
    public void Activity_CapacityAndWaitlist_ShouldPromoteNextUserWhenSpotOpens()
    {
        var activity = Activity.Create(
            "Meetup", "Desc", "BackEnd", DateTimeOffset.UtcNow.AddDays(2),
            "Cairo", "Venue", 30.0, 31.0, maxCapacity: 2);
        activity.AddAttendee("host-1", isHost: true);
        activity.AddAttendee("user-2", isHost: false);

        Assert.True(activity.IsFull);
        Assert.True(activity.JoinWaitlist("user-3", DateTimeOffset.UtcNow.AddMinutes(-10)));
        Assert.True(activity.JoinWaitlist("user-4", DateTimeOffset.UtcNow.AddMinutes(-5)));
        Assert.False(activity.JoinWaitlist("user-3"));
        Assert.Equal(2, activity.Waitlist.Count);

        Assert.True(activity.RemoveAttendee("user-2"));
        var promotedId = activity.PopNextWaitlistedUser();

        Assert.Equal("user-3", promotedId);
        Assert.Contains(activity.Attendees, a => a.UserId == "user-3");
        Assert.Single(activity.Waitlist);
    }

    [Fact]
    public void Activity_MarkReminderSent_ShouldSetTimestampOnce()
    {
        var activity = Activity.Create(
            "Meetup", "Desc", "BackEnd", DateTimeOffset.UtcNow.AddHours(12),
            "Cairo", "Venue", 30.0, 31.0);

        Assert.Null(activity.ReminderSentAtUtc);
        activity.MarkReminderSent();
        var first = activity.ReminderSentAtUtc;
        Assert.NotNull(first);

        activity.MarkReminderSent();
        Assert.Equal(first, activity.ReminderSentAtUtc);
    }

    [Fact]
    public void Activity_CancelAndReactivate_ShouldBeIdempotent()
    {
        var activity = Activity.Create(
            "Meetup", "Desc", "BackEnd", DateTimeOffset.UtcNow.AddDays(2),
            "Cairo", "Venue", 30.0, 31.0);

        activity.Cancel();
        activity.Cancel();
        Assert.True(activity.IsCancelled);

        activity.Reactivate();
        activity.Reactivate();
        Assert.False(activity.IsCancelled);
    }

    [Fact]
    public void Comment_Create_ShouldTrimBody()
    {
        var comment = Comment.Create("act-1", "user-1", "  Great session!  ");

        Assert.Equal("Great session!", comment.Body);
        Assert.Equal("act-1", comment.ActivityId);
        Assert.Equal("user-1", comment.UserId);
    }

    [Fact]
    public void TicketOrder_LifecycleAndCheckIn_ShouldEnforceInvariantsAndRefundGuard()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            TicketOrder.Create("act-1", "user-1", 0m));

        var order = TicketOrder.Create("act-1", "user-1", 50m, "USD");
        Assert.Equal(PaymentStatus.Pending, order.Status);
        Assert.Equal("usd", order.Currency);
        Assert.False(order.ValidateRefund().Allowed);
        Assert.Throws<InvalidOperationException>(() => order.MarkRefunded());
        Assert.Throws<InvalidOperationException>(() => order.CheckIn("host-1"));

        order.AttachStripeSession("cs_test_123");
        Assert.Equal("cs_test_123", order.StripeSessionId);

        order.MarkPaid("pi_123");
        order.MarkPaid("pi_123");
        Assert.Equal(PaymentStatus.Paid, order.Status);
        Assert.StartsWith("DEVMEET-", order.CheckInCode);
        Assert.True(order.ValidateRefund().Allowed);

        order.CheckIn("organizer-1");
        Assert.NotNull(order.CheckedInAtUtc);
        Assert.Equal("organizer-1", order.CheckedInByUserId);
        Assert.False(order.ValidateRefund().Allowed);
        Assert.Throws<InvalidOperationException>(() => order.CheckIn("organizer-1"));

        order.MarkRefunded();
        Assert.Equal(PaymentStatus.Refunded, order.Status);
    }

    [Fact]
    public void UserFollowing_Create_ShouldPreventSelfFollow()
    {
        Assert.Throws<InvalidOperationException>(() =>
            UserFollowing.Create("user-1", "user-1"));

        var following = UserFollowing.Create("user-1", "user-2");
        Assert.Equal("user-1", following.ObserverId);
        Assert.Equal("user-2", following.TargetId);
    }

    [Fact]
    public void AppUser_CreateSyncAndRoles_ShouldPreserveAdminRoles()
    {
        var user = AppUser.Create(
            id: "kc-sub-1",
            userName: "sara",
            email: "sara@devmeet.eg",
            roles: [AppRoles.Organizer, "invalid-role"]);

        Assert.Equal("kc-sub-1", user.Id);
        Assert.Single(user.Roles);
        Assert.Contains(AppRoles.Organizer, user.Roles);

        user.SetRoles([AppRoles.Admin, AppRoles.User]);
        user.SyncFromKeycloak("sara", "sara@devmeet.eg", "Sara", [AppRoles.User]);
        Assert.Contains(AppRoles.Admin, user.Roles);

        user.UpdateProfile("Sara Hassan", "Cloud Architect");
        Assert.Equal("Sara Hassan", user.DisplayName);
        Assert.Equal("Cloud Architect", user.Bio);

        user.UpdatePicture("https://img/avatar.png");
        Assert.Equal("https://img/avatar.png", user.Picture);

        user.SetRoles([]);
        Assert.Contains(AppRoles.User, user.Roles);
    }

    [Fact]
    public void Notification_CreateAndMarkAsRead_ShouldWork()
    {
        var notification = Notification.Create(
            recipientId: "user-1",
            type: NotificationType.WaitlistPromoted,
            message: "  Spot confirmed  ",
            actorId: "user-2",
            targetUrl: "/activities/act-1");

        Assert.False(notification.IsRead);
        Assert.Equal("Spot confirmed", notification.Message);

        notification.MarkAsRead();
        Assert.True(notification.IsRead);
    }
}
