# Brevo Transactional Email & Anti-Spam Deliverability Guide

DevMeet Egypt sends transactional emails (Ticket Confirmation + `DEVMEET-*` QR codes, Waitlist Promotions, and Admin deliverability checks) through **Brevo Transactional REST API v3** (`POST https://api.brevo.com/v3/smtp/email`).

---

## 1. Why `*.azurewebsites.net` Cannot Be Used as an Email Domain

Microsoft owns `azurewebsites.net` DNS, so you cannot add **DKIM**, **SPF**, or **DMARC** records to `devmeet-egypt-web.azurewebsites.net`. Sending from an unauthenticated domain (or from a free `@gmail.com` / `@outlook.com` address via Brevo) fails DMARC alignment and lands in **Spam**.

To guarantee **Primary Inbox** delivery:
1. Own a custom domain (e.g. `devmeet-egypt.com`, or claim a free `.me` / `.tech` domain for 1 year via the **GitHub Student Developer Pack** on Namecheap / Name.com).
2. Point DNS to **Cloudflare** (free) or your registrar's DNS panel.
3. Authenticate that domain inside Brevo (and optionally bind the same domain to your website).

---

## 2. Required DNS Records for Zero-Spam Inbox Delivery

In **Brevo Dashboard → Senders, Domains, & Dedicated IPs → Domains → Add a domain**, enter your custom domain (e.g. `devmeet-egypt.com`). Add all **4 DNS records** Brevo gives you:

| Record Type | Host / Name | Value / Target | Purpose |
| :--- | :--- | :--- | :--- |
| **TXT** | `@` | `brevo-code:<your-brevo-verification-code>` | Domain ownership verification |
| **CNAME** | `brevo1._domainkey` | `b1.<your-domain-slug>.dkim.brevo.com` | **DKIM Key 1** (cryptographic signature) |
| **CNAME** | `brevo2._domainkey` | `b2.<your-domain-slug>.dkim.brevo.com` | **DKIM Key 2** (key rotation) |
| **TXT** | `@` | `v=spf1 include:spf.brevo.com ~all` *(or merge `include:spf.brevo.com` into your existing SPF record — never create two `v=spf1` records!)* | **SPF** authorization |
| **TXT** | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:dmarc@devmeet-egypt.com; adkim=r; aspf=r; pct=100` | **DMARC** policy (required by Gmail & Yahoo) |

> **Cloudflare Tip:** Set all Brevo DKIM `CNAME` records to **DNS Only (Grey Cloud)** — never Proxied (Orange Cloud).

---

## 3. Configure Azure App Service / Environment Variables

Set these App Settings on `devmeet-egypt-api` (or in local `.env`):

| Setting | Example Value | Notes |
| :--- | :--- | :--- |
| `Brevo__ApiKey` | `xkeysib-...` | Brevo SMTP & API → API Keys (v3 key) |
| `Brevo__FromEmail` | `noreply@devmeet-egypt.com` | Must match your authenticated domain |
| `Brevo__FromName` | `DevMeet Egypt` | Human-readable sender name |
| `Brevo__ReplyToEmail` | `support@devmeet-egypt.com` | Real inbox on the same domain |
| `Brevo__ReplyToName` | `DevMeet Egypt Support` | Reply-To display name |

---

## 4. Built-In Anti-Spam Protections in `EmailService.cs`

DevMeet's `.NET 11` backend automatically enforces deliverability best practices on every email:

1. **Multipart HTML + Plain-Text (`htmlContent` + `textContent`):** Every HTML message is automatically converted to a clean plain-text companion so Gmail/Outlook/SpamAssassin never penalize HTML-only mail.
2. **Standards-Compliant Transactional Shell:** Clean table-based responsive layout, hidden preheader text, real sender display name, same-domain `Reply-To`, and a clear transactional footer explaining why the user received the email.
3. **Bounce-Rate & Domain Reputation Guard:** In `Production`, `EmailDeliverabilityHelper.IsDeliverableRecipient` skips synthetic/test addresses (`@devmeet.local`, `@test.com`, `@example.com`, malformed addresses) so hard-bounce rates stay below `< 0.5%`.
4. **Header Hygiene:** Sends a unique `X-Entity-Ref-ID` per email (prevents Gmail clipping/merging separate ticket receipts), `List-Unsubscribe` header, and Brevo `tags: ["devmeet-transactional"]`.

---

## 5. Verify 10/10 Inbox Score (Before Launch)

1. Open [mail-tester.com](https://www.mail-tester.com/) and copy the temporary test address.
2. Call the Admin test endpoint with your Admin JWT:
   ```http
   POST /api/admin/email/test
   Authorization: Bearer <admin-jwt>
   Content-Type: application/json

   { "toEmail": "test-xxxx@srv1.mail-tester.com" }
   ```
3. Click **"Then check your score"** on mail-tester.com — confirm **SPF PASS**, **DKIM PASS**, **DMARC PASS**, and a score of **9.5–10/10**.
