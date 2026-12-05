using System.Net.Http.Headers;
using DevMeet.API.Shared;
using Hangfire;
using Microsoft.Extensions.Options;

namespace DevMeet.API.Features.Identity;

public sealed class ResendSettings
{
    public const string SectionName = "Resend";
    public string ApiKey { get; set; } = string.Empty;
    public string FromEmail { get; set; } = "onboarding@resend.dev";
}

public interface IEmailService
{
    Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken ct = default);
}

public interface IEmailDispatcher
{
    void EnqueueEmail(string toEmail, string subject, string htmlBody);
}

public sealed class EmailService(
    IOptions<ResendSettings> options,
    IHttpClientFactory httpClientFactory,
    ILogger<EmailService> logger) : IEmailService
{
    private readonly ResendSettings _settings = options.Value;

    public async Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(toEmail))
            return;

        var sanitizedSubject = subject.Replace("\r", " ").Replace("\n", " ").Trim();

        if (string.IsNullOrWhiteSpace(_settings.ApiKey))
        {
            logger.LogDebug("[DEV EMAIL] To: {To} | Subject: {Subject} (Resend API key not configured; delivery skipped)", toEmail, sanitizedSubject);
            return;
        }

        var client = httpClientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(15);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", _settings.ApiKey);
        var response = await client.PostAsJsonAsync(
            "https://api.resend.com/emails",
            new { from = _settings.FromEmail, to = new[] { toEmail }, subject = sanitizedSubject, html = htmlBody },
            ct);

        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(ct);
            logger.LogError("Resend email delivery failed ({Status}): {Body}", response.StatusCode, body);
            throw new InvalidOperationException($"Resend email delivery failed with status {response.StatusCode}.");
        }
    }
}

[Queue("critical")]
[AutomaticRetry(Attempts = 3)]
public sealed class SendEmailJob(IEmailService emailService)
{
    public Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken ct = default)
        => emailService.SendAsync(toEmail, subject, htmlBody, ct);
}

public sealed class HangfireEmailDispatcher(IBackgroundJobScheduler backgroundJobs) : IEmailDispatcher
{
    public void EnqueueEmail(string toEmail, string subject, string htmlBody)
    {
        if (string.IsNullOrWhiteSpace(toEmail))
            return;

        backgroundJobs.Enqueue<SendEmailJob>(job => job.SendAsync(toEmail, subject, htmlBody, CancellationToken.None));
    }
}
