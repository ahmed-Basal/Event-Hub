using DevMeet.API.Shared;

namespace DevMeet.API.Features.Profiles;

public sealed class ProfilesFeature : IFeatureInstaller
{
    public void Install(IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<CloudinarySettings>().BindConfiguration(CloudinarySettings.SectionName);
        services.AddOptions<AzureBlobStorageSettings>().BindConfiguration(AzureBlobStorageSettings.SectionName);
        services.AddScoped<IPhotoAccessor, PhotoAccessor>();
    }
}
