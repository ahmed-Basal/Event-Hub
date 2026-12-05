using System.Net;
using System.Security.Cryptography;
using DevMeet.API.Shared;
using FastEndpoints;
using Microsoft.Extensions.Caching.Distributed;

namespace DevMeet.API.Features.Comments.Commands;

public sealed record CommentTicketResponse(string Ticket, int ExpiresInSeconds);

public sealed class CreateCommentTicketEndpoint(IDistributedCache cache)
    : EndpointWithoutRequest<ApiResponse<CommentTicketResponse>>
{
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

        var ticket = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
        await cache.SetStringAsync(
            $"comment-ticket:{ticket}",
            jwt,
            new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(30) },
            ct);

        await Send.OkAsync(ApiResponse<CommentTicketResponse>.Ok(new CommentTicketResponse(ticket, 30)), ct);
    }
}
