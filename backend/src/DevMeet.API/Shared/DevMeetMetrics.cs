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
    private readonly Counter<long> _outboxMessages;
    private readonly Counter<long> _slowQueries;
    private readonly Counter<long> _circuitBreakerEvents;
    private readonly Counter<long> _rateLimitRejections;

    public DevMeetMetrics()
    {
        _ticketOrdersCreated = _meter.CreateCounter<long>("devmeet.ticket_orders.created", description: "Total ticket orders created");
        _activitiesCreated = _meter.CreateCounter<long>("devmeet.activities.created", description: "Total activities created");
        _activitiesCancelled = _meter.CreateCounter<long>("devmeet.activities.cancelled", description: "Total activities cancelled");
        _payments = _meter.CreateCounter<long>("devmeet.payments", description: "Total payment outcomes");
        _notificationsDelivered = _meter.CreateCounter<long>("devmeet.notifications.delivered", description: "Total notifications delivered");
        _dependencyCalls = _meter.CreateCounter<long>("devmeet.dependency.calls", description: "Total external dependency calls");
        _outboxMessages = _meter.CreateCounter<long>("devmeet.outbox.messages", description: "Total transactional outbox message lifecycle events");
        _slowQueries = _meter.CreateCounter<long>("devmeet.db.slow_queries", description: "Total database commands exceeding slow query threshold");
        _circuitBreakerEvents = _meter.CreateCounter<long>("devmeet.resilience.circuit_breaker", description: "Total HTTP circuit breaker state transitions");
        _rateLimitRejections = _meter.CreateCounter<long>("devmeet.ratelimit.rejections", description: "Total requests rejected by rate limiting");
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

    public void RecordOutboxMessage(string eventType, string outcome) =>
        _outboxMessages.Add(1,
            new KeyValuePair<string, object?>("event_type", eventType),
            new KeyValuePair<string, object?>("outcome", outcome));

    public void RecordSlowQuery(string commandType) =>
        _slowQueries.Add(1, new KeyValuePair<string, object?>("command_type", commandType));

    public void RecordCircuitBreakerEvent(string dependency, string state) =>
        _circuitBreakerEvents.Add(1,
            new KeyValuePair<string, object?>("dependency", dependency),
            new KeyValuePair<string, object?>("state", state));

    public void RecordRateLimitRejection(string policy) =>
        _rateLimitRejections.Add(1, new KeyValuePair<string, object?>("policy", policy));

    public void Dispose() => _meter.Dispose();
}
