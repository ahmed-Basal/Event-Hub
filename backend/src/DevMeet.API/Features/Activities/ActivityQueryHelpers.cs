using System.Globalization;
using System.Text;

namespace DevMeet.API.Features.Activities;

public static class ActivityCursor
{
    public static string Encode(DateTimeOffset date, string id)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(id, nameof(id));
        var payload = $"{date.UtcTicks}|{id.Trim()}";
        var bytes = Encoding.UTF8.GetBytes(payload);
        return Convert.ToBase64String(bytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    public static bool TryDecode(string? cursor, out DateTimeOffset date, out string id)
    {
        date = default;
        id = string.Empty;

        if (string.IsNullOrWhiteSpace(cursor))
            return false;

        try
        {
            var normalized = cursor.Trim()
                .Replace('-', '+')
                .Replace('_', '/');

            var pad = normalized.Length % 4;
            if (pad == 2) normalized += "==";
            else if (pad == 3) normalized += "=";
            else if (pad == 1) return false;

            var bytes = Convert.FromBase64String(normalized);
            var decoded = Encoding.UTF8.GetString(bytes);
            var sep = decoded.IndexOf('|');
            if (sep <= 0 || sep >= decoded.Length - 1)
                return false;

            if (!long.TryParse(decoded[..sep], NumberStyles.Integer, CultureInfo.InvariantCulture, out var ticks))
                return false;

            if (ticks < DateTimeOffset.MinValue.UtcTicks || ticks > DateTimeOffset.MaxValue.UtcTicks)
                return false;

            var parsedId = decoded[(sep + 1)..].Trim();
            if (string.IsNullOrWhiteSpace(parsedId))
                return false;

            date = new DateTimeOffset(ticks, TimeSpan.Zero);
            id = parsedId;
            return true;
        }
        catch (FormatException)
        {
            return false;
        }
    }
}

public static class ActivitySearchHelper
{
    public static string? BuildPrefixTsQuery(string? rawSearch)
    {
        if (string.IsNullOrWhiteSpace(rawSearch))
            return null;

        var tokens = new List<string>();
        var current = new StringBuilder();

        foreach (var ch in rawSearch.Trim())
        {
            if (char.IsLetterOrDigit(ch))
            {
                current.Append(ch);
            }
            else if (current.Length > 0)
            {
                tokens.Add(current.ToString());
                current.Clear();
            }
        }

        if (current.Length > 0)
            tokens.Add(current.ToString());

        if (tokens.Count == 0)
            return null;

        return string.Join(" & ", tokens.Select(t => $"{t}:*"));
    }

    public static string EscapeLikePattern(string input)
    {
        return input.Trim()
            .Replace(@"\", @"\\", StringComparison.Ordinal)
            .Replace("%", @"\%", StringComparison.Ordinal)
            .Replace("_", @"\_", StringComparison.Ordinal);
    }
}
