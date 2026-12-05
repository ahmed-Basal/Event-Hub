namespace DevMeet.API.Shared;

public static class SeedConstants
{
    public static class Users
    {
        public const string AdminId = "11111111-1111-1111-1111-111111111111";
        public const string SaraId = "22222222-2222-2222-2222-222222222222";
        public const string OmarId = "33333333-3333-3333-3333-333333333333";
        public const string BobId = "44444444-4444-4444-4444-444444444444";

        public static readonly string[] AllIds = [AdminId, SaraId, OmarId, BobId];
    }

    public static class Activities
    {
        public const string DotNetCairoId = "act-dotnet-cairo";
        public const string ReactAlexId = "act-react-alex";
        public const string AiWorkshopId = "act-ai-workshop";
        public const string CloudSummitId = "act-cloud-summit";
        public const string SecurityMeetupId = "act-security-meetup";
        public const string UpcomingReminderId = "act-upcoming-24h";
    }
}
