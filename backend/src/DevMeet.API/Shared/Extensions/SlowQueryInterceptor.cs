using System.Data.Common;
using System.Diagnostics;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace DevMeet.API.Shared.Extensions;

public sealed class SlowQueryDbCommandInterceptor(
    ILogger<SlowQueryDbCommandInterceptor> logger,
    DevMeetMetrics? metrics = null,
    IConfiguration? configuration = null) : DbCommandInterceptor
{
    public int ThresholdMs { get; } = Math.Max(1, configuration?.GetValue("Database:SlowQueryThresholdMs", 200) ?? 200);

    public override DbDataReader ReaderExecuted(
        DbCommand command,
        CommandExecutedEventData eventData,
        DbDataReader result)
    {
        Observe("reader", command.CommandText, eventData.Duration);
        return base.ReaderExecuted(command, eventData, result);
    }

    public override ValueTask<DbDataReader> ReaderExecutedAsync(
        DbCommand command,
        CommandExecutedEventData eventData,
        DbDataReader result,
        CancellationToken cancellationToken = default)
    {
        Observe("reader", command.CommandText, eventData.Duration);
        return base.ReaderExecutedAsync(command, eventData, result, cancellationToken);
    }

    public override object? ScalarExecuted(
        DbCommand command,
        CommandExecutedEventData eventData,
        object? result)
    {
        Observe("scalar", command.CommandText, eventData.Duration);
        return base.ScalarExecuted(command, eventData, result);
    }

    public override ValueTask<object?> ScalarExecutedAsync(
        DbCommand command,
        CommandExecutedEventData eventData,
        object? result,
        CancellationToken cancellationToken = default)
    {
        Observe("scalar", command.CommandText, eventData.Duration);
        return base.ScalarExecutedAsync(command, eventData, result, cancellationToken);
    }

    public override int NonQueryExecuted(
        DbCommand command,
        CommandExecutedEventData eventData,
        int result)
    {
        Observe("non_query", command.CommandText, eventData.Duration);
        return base.NonQueryExecuted(command, eventData, result);
    }

    public override ValueTask<int> NonQueryExecutedAsync(
        DbCommand command,
        CommandExecutedEventData eventData,
        int result,
        CancellationToken cancellationToken = default)
    {
        Observe("non_query", command.CommandText, eventData.Duration);
        return base.NonQueryExecutedAsync(command, eventData, result, cancellationToken);
    }

    private void Observe(string commandType, string commandText, TimeSpan duration)
    {
        var elapsedMs = duration.TotalMilliseconds;
        if (elapsedMs < ThresholdMs)
            return;

        metrics?.RecordSlowQuery(commandType);

        var normalized = (commandText ?? string.Empty).ReplaceLineEndings(" ").Trim();
        if (normalized.Length > 500)
            normalized = normalized[..500] + "...";

        logger.LogWarning(
            "Slow DB {CommandType} ({DurationMs:F1}ms >= {ThresholdMs}ms, TraceId={TraceId}): {Sql}",
            commandType,
            elapsedMs,
            ThresholdMs,
            Activity.Current?.TraceId.ToString() ?? "none",
            normalized);
    }
}
