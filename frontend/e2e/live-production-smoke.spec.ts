import { expect, test, type Page } from '@playwright/test';

const API_BASE_URL = (process.env.API_BASE_URL || 'https://devmeet-egypt-api.azurewebsites.net').replace(/\/$/, '');

function attachRuntimeGuards(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return { pageErrors, serverErrors };
}

test.describe('Live Production End-to-End Smoke Suite', () => {
  test('Backend health, removed buggy routes, comments & follow-list contracts', async ({ request }) => {
    const health = await request.get(`${API_BASE_URL}/health/ready`);
    expect(health.status()).toBe(200);
    const healthJson = await health.json();
    expect(healthJson.status).toBe('Healthy');

    const buggyBad = await request.get(`${API_BASE_URL}/api/buggy/bad-request`);
    expect(buggyBad.status()).toBe(404);

    const buggyServer = await request.get(`${API_BASE_URL}/api/buggy/server-error`);
    expect(buggyServer.status()).toBe(404);

    const comments = await request.get(`${API_BASE_URL}/api/comments/act-security-meetup`);
    expect(comments.status()).toBe(200);

    const followersRes = await request.get(`${API_BASE_URL}/api/profiles/bob/follow-list?predicate=followers`);
    const followingRes = await request.get(`${API_BASE_URL}/api/profiles/bob/follow-list?predicate=following`);
    expect(followersRes.status()).toBe(200);
    expect(followingRes.status()).toBe(200);
    const followers = (await followersRes.json()).data.map((u: { username: string }) => u.username);
    const following = (await followingRes.json()).data.map((u: { username: string }) => u.username);
    expect(followers).not.toEqual(following);

    if (process.env.HANGFIRE_PASS) {
      const auth = Buffer.from(`admin:${process.env.HANGFIRE_PASS}`).toString('base64');
      const hf = await request.get(`${API_BASE_URL}/hangfire`, {
        headers: { Authorization: `Basic ${auth}` },
      });
      expect(hf.status()).toBe(200);
    }
  });

  test('Guest UI: Home, Activities, Details, Profile, /errors 404, & protected route redirects', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    // 1. /errors must not exist in production
    const errorsResp = await page.goto('/errors');
    expect(errorsResp?.status()).toBe(404);

    // 2. Home page: hero, featured card, upcoming events, no dev jargon, no Host button for Guest
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Where Egypt's Top Engineers/i })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: /Explore Meetups/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Host an Event/i })).toHaveCount(0);
    await expect(page.getByText(/Hottest Meetups on DevMeet Egypt/i)).toBeVisible();
    await expect(page.getByText(/SSE LIVE/i)).toHaveCount(0);
    await expect(page.getByText(/SignalR/i)).toHaveCount(0);

    // 3. Activities directory & event details
    await page.goto('/activities');
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();
    await page.getByText('.NET 11 & Vertical Slices Cairo').first().click();
    await expect(page).toHaveURL(/\/activities\//);
    await expect(page.getByText(/Chat about this event/i)).toBeVisible();

    // 4. Profile page & Following tab
    await page.goto('/profiles/bob');
    await expect(page.getByRole('heading', { name: 'Youssef Mansour', exact: true })).toBeVisible();
    await page.getByRole('tab', { name: /Following/i }).click();
    await expect(page.getByText('Salma')).toBeVisible();

    // 5. Protected routes redirect unauthenticated Guests to /login
    for (const protectedPath of ['/tickets', '/createActivity', '/admin']) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login/);
    }

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
  });
});
