using System.Reflection;

namespace DevMeet.API.Shared;

public interface IFeatureInstaller
{
    void Install(IServiceCollection services, IConfiguration configuration);
}

public static class FeatureInstallerExtensions
{
    public static IServiceCollection AddApplicationFeatures(
        this IServiceCollection services,
        IConfiguration configuration,
        Assembly? assembly = null)
    {
        var targetAssembly = assembly ?? typeof(IFeatureInstaller).Assembly;

        var installers = targetAssembly
            .GetTypes()
            .Where(t => !t.IsAbstract && !t.IsInterface && typeof(IFeatureInstaller).IsAssignableFrom(t))
            .OrderBy(t => t.FullName, StringComparer.Ordinal)
            .Select(t => (IFeatureInstaller)Activator.CreateInstance(t)!);

        foreach (var installer in installers)
        {
            installer.Install(services, configuration);
        }

        return services;
    }
}
