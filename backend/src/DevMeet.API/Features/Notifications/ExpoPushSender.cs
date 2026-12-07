using System.Net.Http.Json;
using System.Text.Json;

namespace DevMeet.API.Features.Notifications;

public sealed record ExpoPushMessage(
    string To,
    string Title,
    string Body,
    Dictionary<string, string>? Data = null);

public interface IExpoPushSender
{
    Task<IReadOnlyList<string>> SendAsync(IReadOnlyList<ExpoPushMessage> messages, CancellationToken ct = default);
}

public sealed class ExpoPushSender(
    IHttpClientFactory httpClientFactory,
    ILogger<ExpoPushSender> logger) : IExpoPushSender
{
    private const string ExpoPushEndpoint = "https://exp.host/--/api/v2/push/send";
    private const int MaxBatchSize = 100;

    public async Task<IReadOnlyList<string>> SendAsync(IReadOnlyList<ExpoPushMessage> messages, CancellationToken ct = default)
    {
        if (messages.Count == 0)
            return [];

        var invalidTokens = new List<string>();
        var client = httpClientFactory.CreateClient("ExpoPush");

        foreach (var batch in messages.Chunk(MaxBatchSize))
        {
            try
            {
                var payload = batch.Select(m => new
                {
                    to = m.To,
                    title = m.Title,
                    body = m.Body,
                    sound = "default",
                    data = m.Data ?? []
                });

                using var response = await client.PostAsJsonAsync(ExpoPushEndpoint, payload, ct);
                if (!response.IsSuccessStatusCode)
                {
                    logger.LogWarning("Expo push API returned HTTP {StatusCode}.", (int)response.StatusCode);
                    continue;
                }

                await using var stream = await response.Content.ReadAsStreamAsync(ct);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
                if (!doc.RootElement.TryGetProperty("data", out var dataArray) || dataArray.ValueKind != JsonValueKind.Array)
                    continue;

                var idx = 0;
                foreach (var ticket in dataArray.EnumerateArray())
                {
                    if (idx >= batch.Length) break;
                    var status = ticket.TryGetProperty("status", out var statusEl) ? statusEl.GetString() : null;
                    if (string.Equals(status, "error", StringComparison.OrdinalIgnoreCase) &&
                        ticket.TryGetProperty("details", out var detailsEl) &&
                        detailsEl.TryGetProperty("error", out var errorEl) &&
                        string.Equals(errorEl.GetString(), "DeviceNotRegistered", StringComparison.OrdinalIgnoreCase))
                    {
                        invalidTokens.Add(batch[idx].To);
                    }
                    idx++;
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "Expo push batch send failed.");
            }
        }

        return invalidTokens;
    }
}
