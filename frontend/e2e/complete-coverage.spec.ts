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

test.describe('DevMeet Complete Function & Role Coverage E2E Suite', () => {
  test('Activities Search, Price Filters, Bookmarks/Saved, Map/Cards Toggle, and Activity Show/Hide Map', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    await page.goto('/activities');
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();

    // Search filter
    const searchInput = page.getByPlaceholder('Search meetups by title, city, venue, or track...');
    await searchInput.fill('Cairo');
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();
    await page.getByRole('button', { name: 'Reset' }).click();

    // Price filter chips
    await page.getByRole('button', { name: 'Free Events' }).click();
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();
    await page.getByRole('button', { name: 'Paid Tickets' }).click();
    await expect(page.getByText('Cloud Native & Observability Summit')).toBeVisible();
    await page.getByRole('button', { name: 'All Prices' }).click();

    // Bookmark -> Saved -> Unbookmark
    const bookmarkBtn = page.getByRole('button', { name: 'Bookmark event' }).first();
    await bookmarkBtn.click();
    await expect(page.getByRole('button', { name: 'Saved (1)' })).toBeVisible();
    await page.getByRole('button', { name: 'Saved (1)' }).click();
    await bookmarkBtn.click();
    await expect(page.getByRole('button', { name: 'Saved (0)' })).toBeVisible();
    await page.getByRole('button', { name: 'Reset' }).click();

    // Map <-> Cards view toggle
    await page.getByRole('button', { name: 'Map' }).click();
    await page.getByRole('button', { name: 'Cards' }).click();
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();

    // Activity Details Show Map / Hide Map
    await page.goto('/activities/act-dotnet-cairo');
    await page.getByRole('button', { name: 'Show Map' }).click();
    await expect(page.getByRole('button', { name: 'Hide Map' })).toBeVisible();
    await page.getByRole('button', { name: 'Hide Map' }).click();
    await expect(page.getByRole('button', { name: 'Show Map' })).toBeVisible();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('Profile All 5 Tabs (About, Photos, Events sub-tabs, Followers, Following) & /payment/success render cleanly', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    await page.goto('/profiles/sara');
    await expect(page.getByRole('heading', { name: 'Salma Abdelrahman', exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'Photos' }).click();
    await page.getByRole('tab', { name: 'Events' }).click();
    await page.getByRole('tab', { name: 'Hosting' }).click();
    await expect(page.getByText('.NET 11 & Vertical Slices Cairo')).toBeVisible();
    await page.getByRole('tab', { name: 'Past Events' }).click();
    await page.getByRole('tab', { name: 'Future Events' }).click();

    await page.getByRole('tab', { name: /Followers/i }).click();
    await page.getByRole('tab', { name: /Following/i }).click();
    await page.getByRole('tab', { name: 'About' }).click();

    await page.goto('/payment/success');
    await expect(page.locator('main')).toBeVisible();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('Admin Mutations: Assign/Revoke Role, Cancel/Re-activate Event, Audit Logs, and Admin Nav Menu', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    await signIn(page, 'admin@test.com');

    // Verify Admin dropdown menu links
    await page.getByRole('button', { name: /Karim El-Sayed/i }).click();
    await expect(page.getByRole('menuitem', { name: 'My Profile' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Create Activity' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Admin Roles' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Logout' })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Admin Control Center' })).toBeVisible();

    // 1. Toggle Moderator role on bob@test.com ON and then OFF
    const bobRow = page.getByRole('row', { name: /bob@test\.com/i });
    const modCheckbox = bobRow.getByRole('checkbox', { name: 'Moderator' });
    await expect(modCheckbox).toBeVisible();
    await modCheckbox.click();
    await expect(modCheckbox).toBeChecked();
    await modCheckbox.click();
    await expect(modCheckbox).not.toBeChecked();

    // 2. Events Moderation: Cancel & Re-activate .NET 11 & Vertical Slices Cairo
    await page.getByRole('tab', { name: /Events Moderation/i }).click();
    const actRow = page.getByRole('row', { name: /\.NET 11 & Vertical Slices Cairo/i });
    await actRow.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(actRow.getByRole('button', { name: 'Re-activate', exact: true })).toBeVisible();
    await actRow.getByRole('button', { name: 'Re-activate', exact: true }).click();
    await expect(actRow.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();

    // 3. Audit Logs tab populated
    await page.getByRole('tab', { name: /Audit Logs/i }).click();
    await expect(page.getByRole('table')).toBeVisible();

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });

  test('Cross-User & Role Isolation: User cannot manage events; Organizer cannot manage another organizer event', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    // Bob (User) cannot see Manage Event on Sara's event
    await signIn(page, 'bob@test.com');
    await page.goto('/activities/act-dotnet-cairo');
    await expect(page.getByRole('heading', { name: '.NET 11 & Vertical Slices Cairo' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Manage Event' })).toHaveCount(0);

    // Logout Bob -> sign in Sara (Organizer)
    await page.getByRole('button', { name: /Youssef Mansour/i }).click();
    await page.getByRole('menuitem', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login/);

    await signIn(page, 'sara@test.com');
    // Sara cannot manage Omar's event
    await page.goto('/activities/act-react-alex');
    await expect(page.getByRole('heading', { name: /React 19/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Manage Event' })).toHaveCount(0);

    expect(guards.pageErrors).toEqual([]);
    expect(guards.serverErrors).toEqual([]);
    expect(guards.forbiddenResponses).toEqual([]);
  });
});
