import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env.E2E_SEED_PASSWORD || 'Pa$$w0rd';

function attachRuntimeGuards(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];
  const forbiddenResponses: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    const status = res.status();
    const url = res.url();
    if (status >= 500) {
      serverErrors.push(`${status} ${url}`);
    }
    if (status === 403) {
      forbiddenResponses.push(`${status} ${url}`);
    }
  });

  return { pageErrors, serverErrors, forbiddenResponses };
}

async function signIn(page: Page, email: string, password = SEED_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email or Username').fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/activities/);
}

test.describe('DevMeet Full Mutations & Live Integrations E2E Suite', () => {
  test('Organizer (sara@test.com): Create -> Edit -> Delete Activity lifecycle persists cleanly', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    const stamp = Date.now();
    const initialTitle = `E2E Meetup ${stamp}`;
    const editedTitle = `E2E Meetup Edited ${stamp}`;

    await signIn(page, 'sara@test.com');
    await page.goto('/createActivity');
    await expect(page.getByRole('heading', { name: 'Create Activity' })).toBeVisible();

    await page.getByLabel('Title').fill(initialTitle);
    await page.getByLabel('Description').fill('Automated E2E activity creation, edit, and delete check.');

    await page.getByLabel('City').click();
    await page.getByRole('option', { name: 'Alexandria' }).click();

    await page.getByLabel('Venue').click();
    await page.getByRole('option', { name: 'Bibliotheca Alexandrina Conference Center' }).click();

    await page.getByRole('button', { name: 'Create Activity' }).click();
    await expect(page).toHaveURL(/\/activities\/[a-z0-9-]+$/i);
    await expect(page.getByRole('heading', { name: initialTitle })).toBeVisible();
    await expect(page.getByText('Bibliotheca Alexandrina Conference Center, Alexandria')).toBeVisible();

    await page.getByRole('link', { name: 'Manage Event' }).click();
    await expect(page).toHaveURL(/\/manage\/[a-z0-9-]+$/i);
    await expect(page.getByRole('heading', { name: 'Edit Activity' })).toBeVisible();

    await page.getByLabel('Title').fill(editedTitle);
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page).toHaveURL(/\/activities\/[a-z0-9-]+$/i);
    await expect(page.getByRole('heading', { name: editedTitle })).toBeVisible();

    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page).toHaveURL(/\/activities$/);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('User (bob@test.com): Join/Cancel Free Event, SignalR live chat comment, and Stripe Checkout redirect', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    const commentText = `E2E SignalR live check ${Date.now()}`;

    await signIn(page, 'bob@test.com');

    // 1. Free event join & cancel attendance toggle
    await page.goto('/activities/act-react-alex');
    const joinBtn = page.getByRole('button', { name: 'Join Free Event' });
    const cancelBtn = page.getByRole('button', { name: 'Cancel Attendance' });
    await expect(joinBtn.or(cancelBtn)).toBeVisible();

    if (await joinBtn.isVisible()) {
      await joinBtn.click();
      await expect(cancelBtn).toBeVisible();
      await cancelBtn.click();
      await expect(joinBtn).toBeVisible();
    } else {
      await cancelBtn.click();
      await expect(joinBtn).toBeVisible();
      await joinBtn.click();
      await expect(cancelBtn).toBeVisible();
    }

    // 2. Live SignalR chat comment
    await expect(page.getByText('SignalR Live', { exact: true })).toBeVisible({ timeout: 15_000 });
    await page
      .getByPlaceholder('Enter your comment (Enter to submit, Shift + Enter for new line)')
      .fill(commentText);
    await page.getByRole('button', { name: 'Post Comment' }).click();
    await expect(page.getByRole('paragraph').filter({ hasText: commentText })).toBeVisible({
      timeout: 10_000,
    });

    // 3. Paid event Stripe Checkout redirect
    await page.goto('/activities/act-cloud-summit');
    await page.getByRole('button', { name: /Buy Ticket \(\$25\)/i }).click();
    await page.waitForURL(/https:\/\/checkout\.stripe\.com\//, {
      waitUntil: 'domcontentloaded',
      timeout: 25_000,
    });
    expect(page.url()).toMatch(/^https:\/\/checkout\.stripe\.com\//);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('Register (/register), Edit Profile bio, and Follow/Unfollow toggle work end-to-end', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    const stamp = Date.now();
    const displayName = `E2E User ${stamp}`;
    const username = `e2euser${stamp}`;
    const email = `e2euser${stamp}@test.com`;
    const bioText = `Playwright E2E verified bio ${stamp}`;

    await page.goto('/register');
    await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();

    await page.getByLabel('Display Name').fill(displayName);
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('Pa$$w0rd!1');
    await page.getByLabel('Confirm Password').fill('Pa$$w0rd!1');

    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page).toHaveURL(/\/activities/);
    await expect(page.getByRole('button', { name: new RegExp(displayName, 'i') })).toBeVisible();

    // Edit own profile bio
    await page.goto(`/profiles/${username}`);
    await expect(page.getByRole('heading', { name: displayName, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Edit Profile' }).click();
    await page.getByLabel('Bio').fill(bioText);
    await page.getByRole('button', { name: 'Update Profile' }).click();
    await expect(page.getByText(bioText)).toBeVisible();

    // Follow / Unfollow Sara
    await page.goto('/profiles/sara');
    await expect(page.getByRole('heading', { name: 'Salma Abdelrahman', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Unfollow', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Unfollow', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('Filters, SSE Notification Bell, Cancel/Re-activate Event, /forgot-password, and /errors diagnostics work cleanly', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    // 1. /forgot-password
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: /Forgot|Reset/i })).toBeVisible();

    // 2. /errors diagnostics (404 & 400 buttons handle cleanly without pageerror)
    await page.goto('/errors');
    await expect(page.getByRole('heading', { name: 'API Error Diagnostics' })).toBeVisible();
    await page.getByRole('button', { name: 'Not Found (404)' }).click();
    await page.getByRole('button', { name: 'Bad Request (400)' }).click();

    // 3. Organizer sign in -> Activities filters + Notification Bell + Cancel/Re-activate toggle
    await signIn(page, 'sara@test.com');

    await page.getByLabel('Live SSE Notifications').click();
    await expect(page.getByRole('presentation').first()).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByText("I'm hosting", { exact: true }).click();
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();
    await page.getByRole('button', { name: 'Reset' }).click();

    await page.goto('/activities/act-dotnet-cairo');
    const cancelEventBtn = page.getByRole('button', { name: 'Cancel Activity' });
    const reactivateBtn = page.getByRole('button', { name: 'Re-activate Activity' });
    await expect(cancelEventBtn.or(reactivateBtn)).toBeVisible();

    if (await cancelEventBtn.isVisible()) {
      await cancelEventBtn.click();
      await expect(reactivateBtn).toBeVisible();
      await reactivateBtn.click();
      await expect(cancelEventBtn).toBeVisible();
    } else {
      await reactivateBtn.click();
      await expect(cancelEventBtn).toBeVisible();
    }

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });
});
