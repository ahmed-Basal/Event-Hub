using DevMeet.API.Shared;

namespace Core.Tests;

public class DemoAccountsAndOwnerGuardTests
{
    [Theory]
    [InlineData("user_3NAJH2SsuBENC42I267Lo5fxtDF", null, AppRoles.Admin)]
    [InlineData("user_3NAJGzF1sgdGgBoYd1r6WQCmKdk", null, AppRoles.Organizer)]
    [InlineData("user_3NAJH44DLNz97OBS3aXET63NbZ1", null, AppRoles.Moderator)]
    [InlineData("user_3NAJH8EDUBpKUse1xjGwd60LlMT", null, AppRoles.User)]
    [InlineData(null, "admin.demo@devmeet-egypt.com", AppRoles.Admin)]
    [InlineData(null, "organizer.demo@devmeet-egypt.com", AppRoles.Organizer)]
    [InlineData(null, "moderator.demo@devmeet-egypt.com", AppRoles.Moderator)]
    [InlineData(null, "user.demo@devmeet-egypt.com", AppRoles.User)]
    public void TryGetDefaultRoles_MapsAllFourDemoRoles(string? clerkId, string? email, string expectedRole)
    {
        var roles = SeedConstants.DemoAccounts.TryGetDefaultRoles(clerkId, email);
        Assert.NotNull(roles);
        Assert.Contains(expectedRole, roles);
    }

    [Fact]
    public void TryGetDefaultRoles_ReturnsNullForUnknownUsers()
    {
        Assert.Null(SeedConstants.DemoAccounts.TryGetDefaultRoles("user_unknown_123", "stranger@example.com"));
    }

    [Theory]
    [InlineData("ahmedbassl913@gmail.com", true)]
    [InlineData("  AHMEDBASSL913@GMAIL.COM  ", true)]
    [InlineData("admin.demo@devmeet-egypt.com", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void IsProtectedOwner_ProtectsPrimaryOwnerEmailOnly(string? email, bool expected)
    {
        Assert.Equal(expected, SeedConstants.DemoAccounts.IsProtectedOwner(email));
    }

    [Fact]
    public void DemoAccounts_AllFourRolesHaveUniqueIdsEmailsAndUsernames()
    {
        Assert.Equal(4, SeedConstants.DemoAccounts.All.Length);
        Assert.Equal(4, SeedConstants.DemoAccounts.All.Select(a => a.ClerkUserId).Distinct().Count());
        Assert.Equal(4, SeedConstants.DemoAccounts.All.Select(a => a.Email.ToLowerInvariant()).Distinct().Count());
        Assert.Equal(4, SeedConstants.DemoAccounts.All.Select(a => a.Username.ToLowerInvariant()).Distinct().Count());
    }
}
