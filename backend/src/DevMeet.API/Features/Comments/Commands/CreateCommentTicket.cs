using System.Net;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.AspNetCore.DataProtection;

namespace DevMeet.API.Features.Comments.Commands;

public sealed record CommentTicketResponse(string Ticket, int ExpiresInSeconds);

public sealed class CreateCommentTicketEndpoint(IDataProtectionProvider dataProtectionProvider)
    : EndpointWithoutRequest<ApiResponse<CommentTicketResponse>>
{
    private readonly ITimeLimitedDataProtector _protector = dataProtectionProvider
        .CreateProtector("DevMeet.CommentHub.Ticket.v1")
        .ToTimeLimitedDataProtector();

    public override void Configure()
    {
        Post("/api/comments/ticket");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var authHeader = HttpContext.Request.Headers.Authorization.ToString();
        if (!authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            await Send.ResponseAsync(
                ApiResponse<CommentTicketResponse>.Fail(HttpStatusCode.Unauthorized, "Missing Bearer token."),
                401,
                ct);
            return;
        }

        var jwt = authHeader["Bearer ".Length..].Trim();
        if (string.IsNullOrWhiteSpace(jwt))
        {
            await Send.ResponseAsync(
                ApiResponse<CommentTicketResponse>.Fail(HttpStatusCode.Unauthorized, "Empty Bearer token."),
                401,
                ct);
            return;
        }

        var ticket = $"dp_{_protector.Protect(jwt, TimeSpan.FromSeconds(60))}";
        await Send.OkAsync(ApiResponse<CommentTicketResponse>.Ok(new CommentTicketResponse(ticket, 60)), ct);
    }
}
