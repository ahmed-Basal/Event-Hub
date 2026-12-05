using System.Diagnostics.Metrics;

namespace DevMeet.API.Shared;

public sealed class DevMeetMetrics : IDisposable
{
    private readonly Meter _meter = new("DevMeet", "1.0.0");

    private readonly Counter<long> _ticketOrdersCreated;
    private readonly Counter<long> _activitiesCreated;
    private readonly Counter<long> _activitiesCancelled;
    private readonly Counter<long> _payments;
    private readonly Counter<long> _notificationsDelivered;
    private readonly Counter<long> _dependencyCalls;

    public DevMeetMetrics()
    {
        _ticketOrdersCreated = _meter.CreateCounter<long>("devmeet.ticket_orders.created", description: "Total ticket orders created");
        _activitiesCreated = _meter.CreateCounter<long>("devmeet.activities.created", description: "Total activities created");
        _activitiesCancelled = _meter.CreateCounter<long>("devmeet.activities.cancelled", description: "Total activities cancelled");
        _payments = _meter.CreateCounter<long>("devmeet.payments", description: "Total payment outcomes");
        _notificationsDelivered = _meter.CreateCounter<long>("devmeet.notifications.delivered", description: "Total notifications delivered");
        _dependencyCalls = _meter.CreateCounter<long>("devmeet.dependency.calls", description: "Total external dependency calls");
    }

    public void RecordTicketOrderCreated(string currency) =>
        _ticketOrdersCreated.Add(1, new KeyValuePair<string, object?>("currency", currency));

    public void RecordActivityCreated(string category) =>
        _activitiesCreated.Add(1, new KeyValuePair<string, object?>("category", category));

    public void RecordActivityCancelled(string category) =>
        _activitiesCancelled.Add(1, new KeyValuePair<string, object?>("category", category));

    public void RecordPaymentOutcome(string outcome) =>
        _payments.Add(1, new KeyValuePair<string, object?>("outcome", outcome));

    public void RecordNotificationDelivered(int count = 1) =>
        _notificationsDelivered.Add(count);

    public void RecordDependencyCall(string dependency, string outcome) =>
        _dependencyCalls.Add(1,
            new KeyValuePair<string, object?>("dependency", dependency),
            new KeyValuePair<string, object?>("outcome", outcome));

    public void Dispose() => _meter.Dispose();
}
