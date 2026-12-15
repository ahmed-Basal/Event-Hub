using DevMeet.API.Features.Profiles;
using DevMeet.API.Shared.Extensions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Core.Tests;

public class AzureCloudIntegrationTests
{
    [Theory]
    [InlineData("https://kv-devmeet.vault.azure.net/", true, true)]
    [InlineData("http://kv-devmeet.vault.azure.net/", true, false)]
    [InlineData("not-a-uri", true, false)]
    [InlineData("", true, false)]
    [InlineData("https://kv-devmeet.vault.azure.net/", false, false)]
    public void AzureKeyVaultHelper_TryResolveVaultUri_ShouldValidateHttpsAndEnabledFlag(
        string rawUri,
        bool enabled,
        bool expected)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["AzureKeyVault:VaultUri"] = rawUri,
                ["AzureKeyVault:Enabled"] = enabled.ToString()
            })
            .Build();

        var ok = AzureKeyVaultHelper.TryResolveVaultUri(config, out var parsedUri);
        Assert.Equal(expected, ok);
        if (expected)
        {
            Assert.NotNull(parsedUri);
            Assert.Equal("https", parsedUri!.Scheme);
        }
        else
        {
            Assert.Null(parsedUri);
        }
    }

    [Fact]
    public void AzureBlobStorageSettings_ShouldValidateConnectionStringAndHttpsServiceUri()
    {
        var empty = new AzureBlobStorageSettings();
        Assert.False(empty.IsConfigured);

        var insecureUri = new AzureBlobStorageSettings { ServiceUri = "http://stdevmeet.blob.core.windows.net" };
        Assert.False(insecureUri.IsConfigured);

        var managedIdentityUri = new AzureBlobStorageSettings { ServiceUri = "https://stdevmeet.blob.core.windows.net" };
        Assert.True(managedIdentityUri.HasValidServiceUri);
        Assert.True(managedIdentityUri.IsConfigured);

        var connStr = new AzureBlobStorageSettings { ConnectionString = "UseDevelopmentStorage=true" };
        Assert.True(connStr.IsConfigured);
    }

    [Fact]
    public void PhotoAccessor_ActiveStorageProvider_ShouldPreferAzureBlobThenCloudinaryThenDbFallback()
    {
        var blobSettings = Options.Create(new AzureBlobStorageSettings
        {
            ServiceUri = "https://stdevmeet.blob.core.windows.net"
        });
        var cloudinaryConfigured = Options.Create(new CloudinarySettings
        {
            CloudName = "demo",
            ApiKey = "key",
            ApiSecret = "secret"
        });
        var cloudinaryEmpty = Options.Create(new CloudinarySettings());

        var azurePreferred = new PhotoAccessor(
            cloudinaryConfigured,
            NullLogger<PhotoAccessor>.Instance,
            db: null,
            azureBlobOptions: blobSettings);
        Assert.Equal("AzureBlob", azurePreferred.ActiveStorageProvider);

        var cloudinaryFallback = new PhotoAccessor(
            cloudinaryConfigured,
            NullLogger<PhotoAccessor>.Instance,
            db: null,
            azureBlobOptions: Options.Create(new AzureBlobStorageSettings()));
        Assert.Equal("Cloudinary", cloudinaryFallback.ActiveStorageProvider);

        var dbFallback = new PhotoAccessor(
            cloudinaryEmpty,
            NullLogger<PhotoAccessor>.Instance,
            db: null,
            azureBlobOptions: Options.Create(new AzureBlobStorageSettings()));
        Assert.Equal("DatabaseFallback", dbFallback.ActiveStorageProvider);
    }

    [Fact]
    public void AddObservability_ShouldRegisterCleanlyWithAndWithoutApplicationInsights()
    {
        var withoutAppInsights = new ConfigurationBuilder().Build();
        var services1 = new ServiceCollection();
        services1.AddObservability(withoutAppInsights);
        using var sp1 = services1.BuildServiceProvider();
        Assert.NotNull(sp1);

        var withAppInsights = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["APPLICATIONINSIGHTS_CONNECTION_STRING"] =
                    "InstrumentationKey=00000000-0000-0000-0000-000000000000;IngestionEndpoint=https://centralindia-0.in.applicationinsights.azure.com/"
            })
            .Build();
        var services2 = new ServiceCollection();
        services2.AddObservability(withAppInsights);
        using var sp2 = services2.BuildServiceProvider();
        Assert.NotNull(sp2);
    }
}
