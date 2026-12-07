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

    public sealed record DemoAccountSpec(
        string ClerkUserId,
        string Username,
        string Email,
        string DisplayName,
        string Bio,
        string[] Roles);

    public static class DemoAccounts
    {
        public static readonly string[] ProtectedOwnerEmails =
        [
            "ahmedbassl913@gmail.com"
        ];

        public static readonly DemoAccountSpec[] All =
        [
            new(
                ClerkUserId: "user_3NAJH2SsuBENC42I267Lo5fxtDF",
                Username: "demo_admin",
                Email: "admin.demo@devmeet-egypt.com",
                DisplayName: "Nadia Admin",
                Bio: "Platform Administrator demo account for DevMeet Egypt.",
                Roles: [AppRoles.Admin, AppRoles.Organizer, AppRoles.User]),
            new(
                ClerkUserId: "user_3NAJGzF1sgdGgBoYd1r6WQCmKdk",
                Username: "demo_organizer",
                Email: "organizer.demo@devmeet-egypt.com",
                DisplayName: "Karim Organizer",
                Bio: "Cairo & Alexandria Meetup Host demo account.",
                Roles: [AppRoles.Organizer, AppRoles.User]),
            new(
                ClerkUserId: "user_3NAJH44DLNz97OBS3aXET63NbZ1",
                Username: "demo_moderator",
                Email: "moderator.demo@devmeet-egypt.com",
                DisplayName: "Salma Moderator",
                Bio: "Community Moderator demo account for DevMeet Egypt.",
                Roles: [AppRoles.Moderator, AppRoles.User]),
            new(
                ClerkUserId: "user_3NAJH8EDUBpKUse1xjGwd60LlMT",
                Username: "demo_user",
                Email: "user.demo@devmeet-egypt.com",
                DisplayName: "Youssef Attendee",
                Bio: "Full-Stack Developer & Attendee demo account.",
                Roles: [AppRoles.User])
        ];

        public static bool IsProtectedOwner(string? email) =>
            !string.IsNullOrWhiteSpace(email) &&
            ProtectedOwnerEmails.Any(e => e.Equals(email.Trim(), StringComparison.OrdinalIgnoreCase));

        public static IReadOnlyList<string>? TryGetDefaultRoles(string? userId, string? email)
        {
            var match = All.FirstOrDefault(spec =>
                (!string.IsNullOrWhiteSpace(userId) && spec.ClerkUserId.Equals(userId.Trim(), StringComparison.Ordinal)) ||
                (!string.IsNullOrWhiteSpace(email) && spec.Email.Equals(email.Trim(), StringComparison.OrdinalIgnoreCase)));

            return match?.Roles;
        }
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
