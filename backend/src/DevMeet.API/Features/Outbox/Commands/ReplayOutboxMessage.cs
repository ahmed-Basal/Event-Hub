using System.Net;
using DevMeet.API.Features.Audit;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Features.Outbox.Commands;

public sealed class ReplayOutboxMessageRequest
{
    public string Id { get; init; } = string.Empty;
}

public sealed class ReplayOutboxMessageEndpoint(
    AppDbContext db,
    IOutboxProcessor outboxProcessor,
    IAuditLogger auditLogger,
    DevMeetMetrics? metrics = null)
    : Endpoint<ReplayOutboxMessageRequest, ApiResponse<string>>
{
    public override void Configure()
    {
        Post("/api/admin/outbox/{id}/replay");
        Roles(AppRoles.Admin);
    }

    public override async Task HandleAsync(ReplayOutboxMessageRequest req, CancellationToken ct)
    {
        var message = await db.OutboxMessages.FirstOrDefaultAsync(m => m.Id == req.Id, ct);
        if (message is null)
        {
            await Send.ResponseAsync(
                ApiResponse<string>.Fail(HttpStatusCode.NotFound, "Outbox message not found."),
                404,
                ct);
            return;
        }

        message.RequeueForReplay(DateTimeOffset.UtcNow);
        auditLogger.Stage("OutboxMessageReplayed", "OutboxMessage", message.Id, new { message.Type, message.CorrelationId });
        await db.SaveChangesAsync(ct);

        metrics?.RecordOutboxMessage(message.Type, "replayed");
        await outboxProcessor.TryDispatchNowAsync(ct);

        await Send.OkAsync(ApiResponse<string>.Ok("Outbox message requeued for dispatch."), ct);
    }
}
