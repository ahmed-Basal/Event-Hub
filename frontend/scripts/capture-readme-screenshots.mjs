import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const outDir = path.join(repoRoot, 'docs', 'assets', 'screenshots');
const baseUrl = process.env.E2E_BASE_URL || 'http://localhost:3000';
const apiBaseUrl = process.env.E2E_API_URL || 'http://localhost:8085';
const password = process.env.E2E_SEED_PASSWORD || 'Pa$$w0rd';
const onlyObs = process.argv.includes('--only=observability');

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.addStyleTag({ content: '.Toastify{display:none!important}' }).catch(() => {});
  await page.waitForTimeout(800);
}

async function signIn(page, email) {
  await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email or Username').fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL(/\/activities/, { waitUntil: 'domcontentloaded', timeout: 30_000 });
}

async function shot(page, filename) {
  const filePath = path.join(outDir, filename);
  await page.screenshot({ path: filePath, fullPage: false });
  const stat = await fs.stat(filePath);
  console.log(`Captured ${filename} (${stat.size} bytes)`);
}

await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
try {
  if (!onlyObs) {
    // 1. Guest Home
    {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: 'dark',
    });
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await settle(page);
    await shot(page, 'home.png');
    await ctx.close();
  }

  // 2–4. Organizer (Sara): Activities, Create Activity (Autocomplete open), Profile
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: 'dark',
    });
    const page = await ctx.newPage();
    await signIn(page, 'sara@test.com');

    await page.goto(`${baseUrl}/activities`, { waitUntil: 'domcontentloaded' });
    await page.getByText('.NET 11 & Vertical Slices Cairo').waitFor({ timeout: 15_000 });
    await settle(page);
    await shot(page, 'activities.png');

    await page.goto(`${baseUrl}/createActivity`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Create Activity' }).waitFor({ timeout: 15_000 });
    const cityInput = page.getByRole('combobox', { name: 'City' });
    await cityInput.click();
    await page.getByRole('option', { name: 'Alexandria' }).waitFor({ timeout: 10_000 });
    await settle(page);
    await shot(page, 'create-activity.png');

    await page.goto(`${baseUrl}/profiles/sara`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Sara Hassan', exact: true }).waitFor({ timeout: 15_000 });
    await settle(page);
    await shot(page, 'profile.png');
    await ctx.close();
  }

  // 5. User (Bob): Activity Details + SignalR Live Chat
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: 'dark',
    });
    const page = await ctx.newPage();
    await signIn(page, 'bob@test.com');
    await page.goto(`${baseUrl}/activities/act-dotnet-cairo`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: '.NET 11 & Vertical Slices Cairo' }).waitFor({ timeout: 15_000 });
    await page.getByText('Chat about this event').waitFor({ timeout: 15_000 });
    await settle(page);
    await shot(page, 'activity-details.png');
    await ctx.close();
  }

  // 6. Admin: Control Center
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: 'dark',
    });
    const page = await ctx.newPage();
    await signIn(page, 'admin@test.com');
    await page.goto(`${baseUrl}/admin`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Admin Control Center' }).waitFor({ timeout: 15_000 });
    await page.getByText('admin@test.com').waitFor({ timeout: 15_000 });
    await settle(page);
    await shot(page, 'admin.png');
    await ctx.close();
  }

  // 7. Mobile (390x844)
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      deviceScaleFactor: 1,
      colorScheme: 'dark',
    });
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/activities`, { waitUntil: 'domcontentloaded' });
    await page.getByText('.NET 11 & Vertical Slices Cairo').waitFor({ timeout: 15_000 });
    await settle(page);
    await shot(page, 'mobile.png');
    await ctx.close();
  }

  // 8. Hangfire Recurring Jobs
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      httpCredentials: {
        username: process.env.HANGFIRE_USER || 'admin',
        password: process.env.HANGFIRE_PASSWORD || 'admin',
      },
    });
    const page = await ctx.newPage();
    await page.goto(`${apiBaseUrl}/hangfire/recurring`, { waitUntil: 'domcontentloaded' });
    await page.getByText('activities-upcoming-reminders').waitFor({ timeout: 15_000 });
    await settle(page);
    await shot(page, 'hangfire.png');
    await ctx.close();
  }
  } // end if (!onlyObs)

  // 9. Seq Structured Logs & Traces
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: 'dark',
    });
    const page = await ctx.newPage();
    await page.goto('http://localhost:5341/#/events', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    await settle(page);
    await shot(page, 'seq.png');
    await ctx.close();
  }

  // 10. Jaeger Distributed Tracing
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    await page.goto('http://localhost:16686/search', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    await settle(page);
    await shot(page, 'jaeger.png');
    await ctx.close();
  }
} finally {
  await browser.close();
}
