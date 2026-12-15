using Azure.Extensions.AspNetCore.Configuration.Secrets;
using Azure.Identity;

namespace DevMeet.API.Shared.Extensions;

public static class AzureKeyVaultHelper
{
    public static bool TryResolveVaultUri(IConfiguration config, out Uri? vaultUri)
    {
        vaultUri = null;
        if (!config.GetValue("AzureKeyVault:Enabled", true))
            return false;

        var rawUri = config["AzureKeyVault:VaultUri"] ?? config["AZURE_KEY_VAULT_URI"];
        if (string.IsNullOrWhiteSpace(rawUri))
            return false;

        if (!Uri.TryCreate(rawUri.Trim(), UriKind.Absolute, out var parsed) ||
            !string.Equals(parsed.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        vaultUri = parsed;
        return true;
    }
}

public static class AzureCloudExtensions
{
    public static WebApplicationBuilder AddAppAzureKeyVault(this WebApplicationBuilder builder)
    {
        if (!AzureKeyVaultHelper.TryResolveVaultUri(builder.Configuration, out var vaultUri) || vaultUri is null)
            return builder;

        var reloadMinutes = builder.Configuration.GetValue<int?>("AzureKeyVault:ReloadIntervalMinutes");
        var options = new AzureKeyVaultConfigurationOptions();
        if (reloadMinutes is > 0)
        {
            options.ReloadInterval = TimeSpan.FromMinutes(reloadMinutes.Value);
        }

        builder.Configuration.AddAzureKeyVault(vaultUri, new DefaultAzureCredential(), options);
        return builder;
    }
}
