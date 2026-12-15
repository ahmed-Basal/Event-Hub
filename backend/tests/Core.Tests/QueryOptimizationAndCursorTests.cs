using DevMeet.API.Features.Activities;

namespace Core.Tests;

public class QueryOptimizationAndCursorTests
{
    [Fact]
    public void ActivityCursor_EncodeAndTryDecode_ShouldRoundTripUtcDateAndId()
    {
        var date = new DateTimeOffset(2026, 12, 20, 18, 30, 0, TimeSpan.FromHours(2));
        const string id = "act-dotnet-cairo";

        var cursor = ActivityCursor.Encode(date, id);
        Assert.False(string.IsNullOrWhiteSpace(cursor));

        var ok = ActivityCursor.TryDecode(cursor, out var decodedDate, out var decodedId);
        Assert.True(ok);
        Assert.Equal(date.ToUniversalTime(), decodedDate);
        Assert.Equal(id, decodedId);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("not-valid-base64!@#")]
    [InlineData("aW52YWxpZC1ub3BpcGU")] // "invalid-nopipe"
    [InlineData("OTk5OTk5OTk5OTk5OTk5OTk5OTk5fGFjdC0x")] // overflow ticks
    public void ActivityCursor_TryDecode_ShouldRejectMalformedCursors(string? cursor)
    {
        var ok = ActivityCursor.TryDecode(cursor, out _, out _);
        Assert.False(ok);
    }

    [Theory]
    [InlineData("Cairo", "Cairo:*")]
    [InlineData("Smart Village", "Smart:* & Village:*")]
    [InlineData(".NET 11", "NET:* & 11:*")]
    [InlineData("Cairo & Giza | (test):*", "Cairo:* & Giza:* & test:*")]
    [InlineData("   ", null)]
    [InlineData("!!!---***", null)]
    public void ActivitySearchHelper_BuildPrefixTsQuery_ShouldSanitizeAndTokenize(string input, string? expected)
    {
        var actual = ActivitySearchHelper.BuildPrefixTsQuery(input);
        Assert.Equal(expected, actual);
    }
}
