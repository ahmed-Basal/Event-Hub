using DevMeet.API.Features.Activities;
using DevMeet.API.Features.Audit;
using DevMeet.API.Features.Comments;
using DevMeet.API.Features.Identity;
using DevMeet.API.Features.Notifications;
using DevMeet.API.Features.Payments;
using DevMeet.API.Features.Profiles;
using DevMeet.API.Shared;
using FastEndpoints;

namespace Core.Tests;

public class ArchitectureFitnessTests
{
    private static readonly System.Reflection.Assembly ApiAssembly = typeof(DevMeet.API.AppDbContext).Assembly;

    private static readonly HashSet<Type> DomainEntityTypes =
    [
        typeof(Activity),
        typeof(ActivityAttendee),
        typeof(ActivityWaitlistEntry),
        typeof(AppUser),
        typeof(TicketOrder),
        typeof(Comment),
        typeof(Notification),
        typeof(Photo),
        typeof(AuditLog)
    ];

    [Fact]
    public void Endpoints_ShouldLiveUnderFeaturesCommandsOrQueriesNamespaces()
    {
        var endpoints = ApiAssembly.GetTypes()
            .Where(t => !t.IsAbstract && !t.IsInterface && typeof(IEndpoint).IsAssignableFrom(t))
            .ToList();

        Assert.NotEmpty(endpoints);

        foreach (var endpoint in endpoints)
        {
            var ns = endpoint.Namespace ?? string.Empty;
            var valid = ns.StartsWith("DevMeet.API.Features.", StringComparison.Ordinal) &&
                        (ns.EndsWith(".Commands", StringComparison.Ordinal) ||
                         ns.EndsWith(".Queries", StringComparison.Ordinal));

            Assert.True(
                valid,
                $"Endpoint '{endpoint.FullName}' must reside under DevMeet.API.Features.<Area>.Commands or .Queries.");
        }
    }

    [Fact]
    public void ApiAssembly_ShouldNotContainLegacyHorizontalLayerNamespaces()
    {
        var bannedPrefixes = new[]
        {
            "DevMeet.API.Entities",
            "DevMeet.API.Infrastructure",
            "DevMeet.API.Data",
            "DevMeet.API.Middleware",
            "DevMeet.API.Common"
        };

        var violatingTypes = ApiAssembly.GetTypes()
            .Where(t => t.Namespace is not null &&
                        bannedPrefixes.Any(p => t.Namespace == p || t.Namespace.StartsWith(p + ".", StringComparison.Ordinal)))
            .Select(t => t.FullName)
            .ToList();

        Assert.Empty(violatingTypes);
    }

    [Fact]
    public void Endpoints_ShouldNotExposeEfEntitiesDirectlyAsResponseDtos()
    {
        var endpoints = ApiAssembly.GetTypes()
            .Where(t => !t.IsAbstract && !t.IsInterface && typeof(IEndpoint).IsAssignableFrom(t))
            .ToList();

        foreach (var endpoint in endpoints)
        {
            var baseType = endpoint.BaseType;
            while (baseType is not null && baseType != typeof(object))
            {
                if (baseType.IsGenericType)
                {
                    foreach (var genericArg in baseType.GetGenericArguments())
                    {
                        var unwrapped = UnwrapApiResponse(genericArg);
                        Assert.False(
                            DomainEntityTypes.Contains(unwrapped),
                            $"Endpoint '{endpoint.Name}' must not return EF entity '{unwrapped.Name}' directly.");
                    }
                }
                baseType = baseType.BaseType;
            }
        }
    }

    [Fact]
    public void FeatureInstallers_ShouldBeDiscoverableAndParameterless()
    {
        var installers = ApiAssembly.GetTypes()
            .Where(t => !t.IsAbstract && !t.IsInterface && typeof(IFeatureInstaller).IsAssignableFrom(t))
            .ToList();

        Assert.True(installers.Count >= 6, $"Expected at least 6 IFeatureInstaller implementations, found {installers.Count}.");

        foreach (var installer in installers)
        {
            Assert.NotNull(installer.GetConstructor(Type.EmptyTypes));
        }
    }

    private static Type UnwrapApiResponse(Type type)
    {
        if (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(ApiResponse<>))
        {
            return type.GetGenericArguments()[0];
        }

        return type;
    }
}
