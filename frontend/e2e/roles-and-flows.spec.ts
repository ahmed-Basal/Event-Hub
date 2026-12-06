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

async function signOut(page: Page, displayName: string) {
  await page.getByRole('button', { name: new RegExp(displayName, 'i') }).click();
  await page.getByRole('menuitem', { name: 'Logout' }).click();
  await expect(page).toHaveURL(/\/login/);
}

test.describe('DevMeet Role-Based & Responsive E2E Suite', () => {
  test('Guest: public pages render cleanly, paid event prompts sign-in, protected routes redirect', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Where Egypt's Top Engineers/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Sign In' })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Register' })).toBeVisible();

    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(homeOverflow).toBe(false);

    await page.goto('/activities');
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();

    await page.goto('/activities/act-cloud-summit');
    await expect(page.getByRole('link', { name: /Sign in to Buy Ticket/i })).toBeVisible();

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login\?returnTo=%2Fadmin/);

    await page.goto('/createActivity');
    await expect(page).toHaveURL(/\/login\?returnTo=%2FcreateActivity/);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
  });

  test('User (bob@test.com): can browse, see Buy Ticket, view profile, and is gated from /admin cleanly', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    await signIn(page, 'bob@test.com');
    await expect(page.getByRole('button', { name: /Youssef Mansour/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Create Activity', exact: true })).toHaveCount(0);
    await expect(page.getByRole('banner').getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);

    await page.goto('/activities/act-cloud-summit');
    await expect(page.getByRole('button', { name: /Buy Ticket \(\$25\)/i })).toBeVisible();

    // NotificationBell auto-read UX (no technical SSE LIVE / manual Mark all read)
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByText('Notifications')).toBeVisible();
    await expect(page.getByText('SSE LIVE')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Mark all read' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.goto('/tickets');
    await expect(page.getByRole('heading', { name: 'My Tickets' })).toBeVisible();

    await page.goto('/profiles/bob');
    await expect(page.getByRole('heading', { name: 'Youssef Mansour', exact: true })).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByText('Admin Access Required')).toBeVisible();
    await expect(page.getByText(/Forbidden: you do not have permission/i)).toHaveCount(0);

    await signOut(page, 'Youssef Mansour');

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('Organizer (sara@test.com & omar@test.com): can create/manage events with City & Venue autocomplete, no Admin access', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    await signIn(page, 'sara@test.com');
    await expect(page.getByRole('button', { name: /Salma Abdelrahman/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Create Activity', exact: true })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);

    await page.goto('/createActivity');
    await expect(page.getByRole('heading', { name: 'Create Activity' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Upload Cover Image/i })).toBeVisible();
    await expect(page.getByLabel('Level')).toBeVisible();
    await expect(page.getByLabel('Max Capacity')).toBeVisible();
    await expect(page.getByLabel(/Tags/i)).toBeVisible();

    const cityInput = page.getByLabel('City');
    await expect(cityInput).toBeVisible();
    await cityInput.click();
    await expect(page.getByRole('option', { name: 'Alexandria' })).toBeVisible();
    await page.getByRole('option', { name: 'Alexandria' }).click();

    const venueInput = page.getByLabel('Venue');
    await venueInput.click();
    await expect(
      page.getByRole('option', { name: 'Bibliotheca Alexandrina Conference Center' })
    ).toBeVisible();

    await page.goto('/activities/act-dotnet-cairo');
    await expect(page.getByRole('link', { name: 'Manage Event' })).toBeVisible();

    await page.goto('/manage/act-dotnet-cairo');
    await expect(page.getByRole('heading', { name: 'Edit Activity' })).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByText('Admin Access Required')).toBeVisible();

    await signOut(page, 'Salma Abdelrahman');

    await signIn(page, 'omar@test.com');
    await expect(page.getByRole('button', { name: /Omar El-Shazly/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Create Activity', exact: true })).toBeVisible();
    await page.goto('/activities/act-react-alex');
    await expect(page.getByRole('link', { name: 'Manage Event' })).toBeVisible();
    await signOut(page, 'Omar El-Shazly');

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('Admin (admin@test.com): full /admin dashboard access across all tabs with zero 403 errors', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    await signIn(page, 'admin@test.com');
    await expect(page.getByRole('button', { name: /Karim El-Sayed/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Create Activity', exact: true })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Admin', exact: true })).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Admin Control Center' })).toBeVisible();
    await expect(page.getByText('admin@test.com')).toBeVisible();
    await expect(page.getByText('sara@test.com')).toBeVisible();
    await expect(page.getByText('omar@test.com')).toBeVisible();
    await expect(page.getByText('bob@test.com')).toBeVisible();
    await expect(page.getByText(/Forbidden: you do not have permission/i)).toHaveCount(0);

    await page.getByRole('tab', { name: /Orders & Refunds/i }).click();
    await expect(page.getByText('Applied AI Engineering Bootcamp')).toBeVisible();

    await page.getByRole('tab', { name: /Events Moderation/i }).click();
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();

    await page.getByRole('tab', { name: /Audit Logs/i }).click();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('Mobile Responsive (375x812): zero horizontal overflow and mobile menu works', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 375, height: 812 });

    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeVisible();
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(homeOverflow).toBe(false);

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('menuitem', { name: 'Activities' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Activities' }).click();
    await expect(page).toHaveURL(/\/activities/);

    const activitiesOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(activitiesOverflow).toBe(false);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
  });
});
