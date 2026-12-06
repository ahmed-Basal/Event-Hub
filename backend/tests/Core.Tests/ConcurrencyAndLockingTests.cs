using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Payments;
using DevMeet.API.Shared.Extensions;

namespace Core.Tests;

public class ConcurrencyAndLockingTests
{
    [Fact]
    public void GetActivityLockKey_ShouldReturnCanonicalTrimmedKey()
    {
        Assert.Equal("activity:act-dotnet-cairo", DatabaseExtensions.GetActivityLockKey(" act-dotnet-cairo "));
        Assert.Throws<ArgumentException>(() => DatabaseExtensions.GetActivityLockKey("   "));
    }

    [Fact]
    public void Activity_ValidateCapacityUpdate_ShouldAccountForActivePendingCheckouts()
    {
        var activity = Activity.Create(
            "Paid Workshop",
            "Deep dive",
            "backend",
            DateTimeOffset.UtcNow.AddDays(5),
            "Cairo",
            "Smart Village",
            30.07,
            31.02,
            price: 150m,
            maxCapacity: 5);

        activity.AddAttendee("host-1", isHost: true);
        activity.AddAttendee("buyer-1", isHost: false);

        // 2 confirmed attendees + 2 active pending checkouts = 4 reserved seats
        var shrinkTooLow = activity.ValidateCapacityUpdate(newMaxCapacity: 3, activePendingOrders: 2);
        Assert.False(shrinkTooLow.Allowed);
        Assert.Contains("4", shrinkTooLow.Reason);

        var exactFit = activity.ValidateCapacityUpdate(newMaxCapacity: 4, activePendingOrders: 2);
        Assert.True(exactFit.Allowed);

        var unlimited = activity.ValidateCapacityUpdate(newMaxCapacity: null, activePendingOrders: 2);
        Assert.True(unlimited.Allowed);

        var invalidZero = activity.ValidateCapacityUpdate(newMaxCapacity: 0, activePendingOrders: 0);
        Assert.False(invalidZero.Allowed);
    }

    [Fact]
    public void Activity_ValidatePaidCheckout_ShouldPreventOverbookingWithPendingSeatHolds()
    {
        var now = DateTimeOffset.UtcNow;
        var activity = Activity.Create(
            "Limited Seats",
            "Desc",
            "ai",
            now.AddDays(2),
            "Cairo",
            "Greek Campus",
            30.04,
            31.23,
            price: 200m,
            maxCapacity: 3);

        activity.AddAttendee("host-1", isHost: true);
        activity.AddAttendee("buyer-1", isHost: false);

        // 2 confirmed + 1 active pending = 3 (sold out)
        var (allowed, reason, statusCode) = activity.ValidatePaidCheckout("buyer-2", now, activePendingOrders: 1);
        Assert.False(allowed);
        Assert.Equal(409, statusCode);
        Assert.Contains("sold out", reason, StringComparison.OrdinalIgnoreCase);

        // Once the pending hold expires, seat opens back up
        var (allowedAfterExpiry, _, okStatus) = activity.ValidatePaidCheckout("buyer-2", now, activePendingOrders: 0);
        Assert.True(allowedAfterExpiry);
        Assert.Equal(200, okStatus);
    }

    [Fact]
    public void TicketOrder_CheckInAndRefund_ShouldEnforceMutualExclusionAndIdempotency()
    {
        var order = TicketOrder.Create("act-1", "user-1", 100m, "egp");
        order.MarkPaid("pi_100");
        Assert.NotNull(order.CheckInCode);

        order.CheckIn("organizer-1");
        Assert.NotNull(order.CheckedInAtUtc);

        // Second check-in must be rejected
        Assert.Throws<InvalidOperationException>(() => order.CheckIn("organizer-2"));

        // Refunding an already checked-in ticket must be rejected
        var (canRefund, reason) = order.ValidateRefund();
        Assert.False(canRefund);
        Assert.Contains("checked in", reason, StringComparison.OrdinalIgnoreCase);

        // Refunding a paid, unchecked-in order is idempotent on repeat calls
        var refundableOrder = TicketOrder.Create("act-1", "user-2", 100m, "egp");
        refundableOrder.MarkPaid("pi_200");
        refundableOrder.MarkRefunded();
        refundableOrder.MarkRefunded();
        Assert.Equal(PaymentStatus.Refunded, refundableOrder.Status);
    }
}
