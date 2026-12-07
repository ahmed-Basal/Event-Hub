using System.Net;
using DevMeet.API.Features.Audit;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using FastEndpoints;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace DevMeet.API.Features.Admin.Commands;

public sealed class SendTestEmailRequest
{
    public string ToEmail { get; init; } = string.Empty;
}

public sealed class SendTestEmailValidator : Validator<SendTestEmailRequest>
{
    public SendTestEmailValidator()
    {
        RuleFor(x => x.ToEmail).NotEmpty().EmailAddress().MaximumLength(254);
    }
}

public sealed record SendTestEmailResponse(
    bool Sent,
    string ToEmail,
    string FromEmail,
    string Provider,
    string Message);

public sealed class SendTestEmailEndpoint(
    IEmailService emailService,
    IOptions<BrevoSettings> brevoOptions,
    IOptions<SmtpSettings> smtpOptions,
    IAuditLogger auditLogger,
    AppDbContext db)
    : Endpoint<SendTestEmailRequest, ApiResponse<SendTestEmailResponse>>
{
    public override void Configure()
    {
        Post("/api/admin/email/test");
        Roles(AppRoles.Admin);
    }

    public override async Task HandleAsync(SendTestEmailRequest req, CancellationToken ct)
    {
        var brevo = brevoOptions.Value;
        var smtp = smtpOptions.Value;
        var toEmail = req.ToEmail.Trim();

        var useBrevo = !string.IsNullOrWhiteSpace(brevo.ApiKey);
        var useSmtp = !useBrevo && smtp.IsConfigured;

        if (!useBrevo && !useSmtp)
        {
            await Send.ResponseAsync(
                ApiResponse<SendTestEmailResponse>.Fail(
                    HttpStatusCode.ServiceUnavailable,
                    "No email provider is configured. Set Brevo__ApiKey or Smtp__Username + Smtp__Password."),
                503,
                ct);
            return;
        }

        var provider = useBrevo ? "Brevo" : "Gmail SMTP";
        var fromEmail = useBrevo
            ? brevo.FromEmail
            : string.IsNullOrWhiteSpace(smtp.FromEmail) ? smtp.Username : smtp.FromEmail;

        var html = $"""
            <h2 style="margin:0 0 12px;color:#0F172A;">DevMeet Egypt Deliverability Verification</h2>
            <p style="margin:0 0 12px;">This test transactional email was sent via <strong>{WebUtility.HtmlEncode(provider)}</strong> from <strong>{WebUtility.HtmlEncode(fromEmail)}</strong>.</p>
            <p style="margin:0;">Inspect the SPF, DKIM, and DMARC headers to confirm Primary Inbox authentication.</p>
            """;

        await emailService.SendAsync(
            toEmail,
            $"DevMeet Egypt — {provider} Deliverability Test",
            html,
            ct);

        auditLogger.Stage("TestEmailSent", "Email", toEmail, new { provider, from = fromEmail });
        await db.SaveChangesAsync(ct);

        await Send.OkAsync(
            ApiResponse<SendTestEmailResponse>.Ok(
                new SendTestEmailResponse(
                    Sent: true,
                    ToEmail: toEmail,
                    FromEmail: fromEmail,
                    Provider: provider,
                    Message: $"Transactional test email dispatched via {provider}.")),
            ct);
    }
}
