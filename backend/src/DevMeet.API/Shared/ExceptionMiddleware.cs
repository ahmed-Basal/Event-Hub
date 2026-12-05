using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Shared;

public sealed class ExceptionMiddleware(ILogger<ExceptionMiddleware> logger, IHostEnvironment env) : IMiddleware
{
    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    public async Task InvokeAsync(HttpContext context, RequestDelegate next)
    {
        try
        {
            await next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            // Client disconnected (e.g., SSE or aborted fetch)
        }
        catch (Exception ex)
        {
            if (context.Response.HasStarted)
            {
                logger.LogWarning(ex, "Exception occurred after response started for [{Method}] {Path}", context.Request.Method, context.Request.Path.Value);
                throw;
            }

            var (statusCode, title, detail) = ex switch
            {
                UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, "Unauthorized", env.IsDevelopment() ? ex.Message : "Unauthorized."),
                KeyNotFoundException => (StatusCodes.Status404NotFound, "Not Found", env.IsDevelopment() ? ex.Message : "Resource not found."),
                ArgumentException => (StatusCodes.Status400BadRequest, "Bad Request", ex.Message),
                DbUpdateConcurrencyException => (StatusCodes.Status409Conflict, "Concurrency Conflict", "The resource was modified concurrently. Please retry."),
                InvalidOperationException => (StatusCodes.Status409Conflict, "Conflict", ex.Message),
                _ => (StatusCodes.Status500InternalServerError, "Internal Server Error", env.IsDevelopment() ? ex.Message : "An unexpected error occurred.")
            };

            if (statusCode >= 500)
                logger.LogError(ex, "Unhandled exception: [{Method}] {Path}", context.Request.Method, context.Request.Path.Value);
            else
                logger.LogWarning(ex, "{Title}: [{Method}] {Path} | {ErrorMessage}", title, context.Request.Method, context.Request.Path.Value, ex.Message);

            context.Response.ContentType = "application/problem+json";
            context.Response.StatusCode = statusCode;

            var payload = new
            {
                type = $"https://httpstatuses.com/{statusCode}",
                title,
                status = statusCode,
                statusCode,
                detail,
                message = detail,
                details = statusCode >= 500 && env.IsDevelopment() ? ex.StackTrace : null,
                traceId = context.TraceIdentifier
            };

            await context.Response.WriteAsync(JsonSerializer.Serialize(payload, JsonOptions));
        }
    }
}
