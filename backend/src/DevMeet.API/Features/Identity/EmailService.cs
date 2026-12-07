using System.Net;
using System.Net.Http.Json;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using DevMeet.API.Shared;
using Hangfire;
using Microsoft.Extensions.Options;

namespace DevMeet.API.Features.Identity;

public sealed class BrevoSettings
{
    public const string SectionName = "Brevo";
    public string ApiKey { get; set; } = string.Empty;
    public string FromEmail { get; set; } = "noreply@devmeet-egypt.com";
    public string FromName { get; set; } = "DevMeet Egypt";
    public string ReplyToEmail { get; set; } = "support@devmeet-egypt.com";
    public string ReplyToName { get; set; } = "DevMeet Egypt Support";
    public string BaseUrl { get; set; } = "https://api.brevo.com/v3/smtp/email";
    public bool BlockSyntheticRecipientsInProduction { get; set; } = true;
}

public sealed class SmtpSettings
{
    public const string SectionName = "Smtp";
    public string Host { get; set; } = "smtp.gmail.com";
    public int Port { get; set; } = 587;
    public bool EnableSsl { get; set; } = true;
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string FromEmail { get; set; } = string.Empty;
    public string FromName { get; set; } = "DevMeet Egypt";
    public string ReplyToEmail { get; set; } = string.Empty;
    public bool BlockSyntheticRecipientsInProduction { get; set; } = true;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Host) &&
        !string.IsNullOrWhiteSpace(Username) &&
        !string.IsNullOrWhiteSpace(Password);
}

public interface IEmailService
{
    Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken ct = default);
}

public interface IEmailDispatcher
{
    void EnqueueEmail(string toEmail, string subject, string htmlBody);
}

public interface ISmtpTransport
{
    Task SendMailAsync(SmtpSettings settings, MailMessage message, CancellationToken ct = default);
}

internal sealed class SystemNetSmtpTransport : ISmtpTransport
{
    public async Task SendMailAsync(SmtpSettings settings, MailMessage message, CancellationToken ct = default)
    {
        using var client = new SmtpClient(settings.Host.Trim(), settings.Port)
        {
            EnableSsl = settings.EnableSsl,
            DeliveryMethod = SmtpDeliveryMethod.Network,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(settings.Username.Trim(), settings.Password.Trim()),
            Timeout = 15_000
        };

        await client.SendMailAsync(message, ct);
    }
}

internal static partial class EmailDeliverabilityHelper
{
    private static readonly HashSet<string> BlockedSyntheticDomains = new(StringComparer.OrdinalIgnoreCase)
    {
        "test.com",
        "example.com",
        "example.org",
        "example.net",
        "devmeet.local",
        "localhost"
    };

    private static readonly string[] BlockedSyntheticSuffixes =
    [
        ".local",
        ".localhost",
        ".invalid",
        ".test",
        ".example"
    ];

    [GeneratedRegex(@"<(script|style)\b[^>]*>.*?</\1>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex ScriptStyleRegex();

    [GeneratedRegex(@"<(br|hr)\s*/?>", RegexOptions.IgnoreCase)]
    private static partial Regex LineBreakTagRegex();

    [GeneratedRegex(@"</(p|div|h[1-6]|li|tr|section|article)>", RegexOptions.IgnoreCase)]
    private static partial Regex BlockClosingTagRegex();

    [GeneratedRegex(@"<[^>]+>")]
    private static partial Regex AnyHtmlTagRegex();

    [GeneratedRegex(@"[ \t]{2,}")]
    private static partial Regex MultiSpaceRegex();

    [GeneratedRegex(@"\n{3,}")]
    private static partial Regex MultiNewlineRegex();

    public static bool IsDeliverableRecipient(string? email, bool isProduction, bool blockSynthetic)
    {
        if (string.IsNullOrWhiteSpace(email))
            return false;

        var trimmed = email.Trim();
        MailAddress parsed;
        try
        {
            parsed = new MailAddress(trimmed);
            if (!string.Equals(parsed.Address, trimmed, StringComparison.OrdinalIgnoreCase))
                return false;
        }
        catch (FormatException)
        {
            return false;
        }

        var host = parsed.Host;
        if (string.IsNullOrWhiteSpace(host) || !host.Contains('.', StringComparison.Ordinal))
            return false;

        if (isProduction && blockSynthetic)
        {
            if (BlockedSyntheticDomains.Contains(host))
                return false;

            foreach (var suffix in BlockedSyntheticSuffixes)
            {
                if (host.EndsWith(suffix, StringComparison.OrdinalIgnoreCase))
                    return false;
            }
        }

        return true;
    }

    public static string SanitizeSubject(string subject)
    {
        var cleaned = (subject ?? string.Empty)
            .Replace("\r", " ", StringComparison.Ordinal)
            .Replace("\n", " ", StringComparison.Ordinal)
            .Trim();

        return cleaned.Length > 150 ? cleaned[..150].TrimEnd() : cleaned;
    }

    public static string HtmlToPlainText(string html)
    {
        if (string.IsNullOrWhiteSpace(html))
            return string.Empty;

        var withoutScripts = ScriptStyleRegex().Replace(html, string.Empty);
        var withBreaks = LineBreakTagRegex().Replace(withoutScripts, "\n");
        var withBlocks = BlockClosingTagRegex().Replace(withBreaks, "\n\n");
        var stripped = AnyHtmlTagRegex().Replace(withBlocks, string.Empty);
        var decoded = WebUtility.HtmlDecode(stripped).Replace("\r\n", "\n", StringComparison.Ordinal);

        var lines = decoded
            .Split('\n')
            .Select(line => MultiSpaceRegex().Replace(line, " ").Trim());

        var normalized = string.Join('\n', lines);
        return MultiNewlineRegex().Replace(normalized, "\n\n").Trim();
    }

    public static string WrapTransactionalHtml(
        string subject,
        string innerHtml,
        string senderName,
        string replyToEmail)
    {
        var trimmed = (innerHtml ?? string.Empty).Trim();
        if (trimmed.StartsWith("<!DOCTYPE html", StringComparison.OrdinalIgnoreCase) ||
            trimmed.StartsWith("<html", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed;
        }

        var safeSubject = WebUtility.HtmlEncode(subject);
        var safeSender = WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(senderName) ? "DevMeet Egypt" : senderName);
        var safeReplyTo = WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(replyToEmail) ? "support@devmeet-egypt.com" : replyToEmail);

        return $"""
            <!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width, initial-scale=1.0" />
              <title>{safeSubject}</title>
            </head>
            <body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
              <div style="display:none;max-height:0;overflow:hidden;opacity:0;">{safeSubject} — {safeSender}</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F1F5F9;padding:24px 12px;">
                <tr>
                  <td align="center">
                    <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E2E8F0;">
                      <tr>
                        <td style="background-color:#0A0E1A;padding:20px 28px;border-bottom:2px solid #0EA5E9;">
                          <span style="font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:0.3px;">{safeSender}</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:28px;font-size:15px;line-height:1.6;color:#1E293B;">
                          {trimmed}
                        </td>
                      </tr>
                      <tr>
                        <td style="background-color:#F8FAFC;padding:18px 28px;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.5;color:#64748B;">
                          You received this transactional notification because of your activity on {safeSender}.<br />
                          Need help? Reply to <a href="mailto:{safeReplyTo}" style="color:#0284C7;text-decoration:none;">{safeReplyTo}</a>.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            """;
    }
}

public sealed class EmailService(
    IOptions<BrevoSettings> brevoOptions,
    IHttpClientFactory httpClientFactory,
    ILogger<EmailService> logger,
    IHostEnvironment? env = null,
    IOptions<SmtpSettings>? smtpOptions = null,
    ISmtpTransport? smtpTransport = null) : IEmailService
{
    private readonly BrevoSettings _brevo = brevoOptions.Value;
    private readonly SmtpSettings _smtp = smtpOptions?.Value ?? new SmtpSettings();
    private readonly ISmtpTransport _smtpTransport = smtpTransport ?? new SystemNetSmtpTransport();

    public async Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken ct = default)
    {
        var isProduction = env?.IsProduction() == true;
        var useBrevo = !string.IsNullOrWhiteSpace(_brevo.ApiKey);
        var useSmtp = !useBrevo && _smtp.IsConfigured;

        var blockSynthetic = useBrevo
            ? _brevo.BlockSyntheticRecipientsInProduction
            : _smtp.BlockSyntheticRecipientsInProduction;

        if (!EmailDeliverabilityHelper.IsDeliverableRecipient(toEmail, isProduction, blockSynthetic))
        {
            logger.LogWarning(
                "Skipping email delivery to invalid or synthetic recipient '{To}' (Production={IsProduction}).",
                toEmail,
                isProduction);
            return;
        }

        var sanitizedSubject = EmailDeliverabilityHelper.SanitizeSubject(subject);
        if (string.IsNullOrWhiteSpace(sanitizedSubject))
            sanitizedSubject = useBrevo ? _brevo.FromName : _smtp.FromName;

        if (useBrevo)
        {
            await SendViaBrevoAsync(toEmail.Trim(), sanitizedSubject, htmlBody, ct);
            return;
        }

        if (useSmtp)
        {
            await SendViaSmtpAsync(toEmail.Trim(), sanitizedSubject, htmlBody, ct);
            return;
        }

        logger.LogDebug(
            "[DEV EMAIL] To: {To} | Subject: {Subject} (Neither Brevo nor SMTP configured; delivery skipped)",
            toEmail,
            sanitizedSubject);
    }

    private async Task SendViaBrevoAsync(string toEmail, string subject, string htmlBody, CancellationToken ct)
    {
        var replyToEmail = string.IsNullOrWhiteSpace(_brevo.ReplyToEmail)
            ? _brevo.FromEmail
            : _brevo.ReplyToEmail.Trim();

        var senderName = string.IsNullOrWhiteSpace(_brevo.FromName) ? "DevMeet Egypt" : _brevo.FromName.Trim();
        var wrappedHtml = EmailDeliverabilityHelper.WrapTransactionalHtml(subject, htmlBody, senderName, replyToEmail);
        var plainText = EmailDeliverabilityHelper.HtmlToPlainText(wrappedHtml);

        var payload = new
        {
            sender = new { name = senderName, email = _brevo.FromEmail.Trim() },
            to = new[] { new { email = toEmail } },
            replyTo = new
            {
                name = string.IsNullOrWhiteSpace(_brevo.ReplyToName) ? senderName : _brevo.ReplyToName.Trim(),
                email = replyToEmail
            },
            subject,
            htmlContent = wrappedHtml,
            textContent = plainText,
            headers = new Dictionary<string, string>
            {
                ["X-Entity-Ref-ID"] = Guid.NewGuid().ToString("N"),
                ["List-Unsubscribe"] = $"<mailto:{replyToEmail}?subject=unsubscribe>"
            },
            tags = new[] { "devmeet-transactional" }
        };

        var client = httpClientFactory.CreateClient("Brevo");
        using var request = new HttpRequestMessage(HttpMethod.Post, _brevo.BaseUrl);
        request.Headers.Add("api-key", _brevo.ApiKey.Trim());
        request.Content = JsonContent.Create(payload);

        using var response = await client.SendAsync(request, ct);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(ct);
            logger.LogError("Brevo email delivery failed ({Status}): {Body}", response.StatusCode, body);
            throw new InvalidOperationException($"Brevo email delivery failed with status {response.StatusCode}.");
        }

        string? messageId = null;
        try
        {
            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
            if (doc.RootElement.TryGetProperty("messageId", out var idEl))
                messageId = idEl.GetString();
        }
        catch
        {
            // Ignore response body parsing issues on 2xx
        }

        logger.LogInformation(
            "Brevo transactional email accepted for {To} (Subject={Subject}, MessageId={MessageId}).",
            toEmail,
            subject,
            messageId ?? "unknown");
    }

    private async Task SendViaSmtpAsync(string toEmail, string subject, string htmlBody, CancellationToken ct)
    {
        var fromEmail = string.IsNullOrWhiteSpace(_smtp.FromEmail) ? _smtp.Username.Trim() : _smtp.FromEmail.Trim();
        var fromName = string.IsNullOrWhiteSpace(_smtp.FromName) ? "DevMeet Egypt" : _smtp.FromName.Trim();
        var replyToEmail = string.IsNullOrWhiteSpace(_smtp.ReplyToEmail) ? fromEmail : _smtp.ReplyToEmail.Trim();

        var wrappedHtml = EmailDeliverabilityHelper.WrapTransactionalHtml(subject, htmlBody, fromName, replyToEmail);
        var plainText = EmailDeliverabilityHelper.HtmlToPlainText(wrappedHtml);

        using var message = new MailMessage
        {
            From = new MailAddress(fromEmail, fromName),
            Subject = subject,
            SubjectEncoding = Encoding.UTF8,
            BodyEncoding = Encoding.UTF8,
            Body = plainText,
            IsBodyHtml = false
        };

        message.To.Add(new MailAddress(toEmail));
        message.ReplyToList.Add(new MailAddress(replyToEmail, fromName));
        message.Headers.Add("X-Entity-Ref-ID", Guid.NewGuid().ToString("N"));
        message.Headers.Add("List-Unsubscribe", $"<mailto:{replyToEmail}?subject=unsubscribe>");

        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(plainText, Encoding.UTF8, MediaTypeNames.Text.Plain));
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(wrappedHtml, Encoding.UTF8, MediaTypeNames.Text.Html));

        await _smtpTransport.SendMailAsync(_smtp, message, ct);

        logger.LogInformation(
            "SMTP transactional email sent via {Host}:{Port} to {To} (Subject={Subject}).",
            _smtp.Host,
            _smtp.Port,
            toEmail,
            subject);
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
