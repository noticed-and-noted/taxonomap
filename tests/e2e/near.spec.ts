/** "What's near me" journeys, against the fake world (see fixtures.ts). */
import { chooseMode, expect, test } from './fixtures';

const LONDON = '/?near=1&at=51.507,-0.128&r=2';

test(
  'near me is a mode of the map page that explains location use before asking',
  { tag: '@mobile' },
  async ({ page }, info) => {
    await page.goto('/');
    await chooseMode(page, 'Near me');
    await expect(page).toHaveURL(/near=1/);
    await expect(page.getByRole('heading', { name: 'Your location' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use my location' })).toBeVisible();
    // Closing the panel only tucks it away; the mode switch leaves Near me. Phone sheets have no close button: the
    // bottom bar's button that opened the sheet closes it.
    const closeButton =
      info.project.name === 'mobile'
        ? page.getByRole('button', { name: /^Near me/, expanded: true })
        : page.getByRole('button', { name: 'Close panel' });
    await closeButton.click();
    await expect(page).toHaveURL(/near=1/);
    await chooseMode(page, 'Explore');
    await expect(page).not.toHaveURL(/near=1/);
  },
);

test('the old /near route redirects to the map', async ({ page }) => {
  await page.goto('/near?at=51.507,-0.128&r=2');
  await expect(page).toHaveURL(/near=1/);
  await expect(page).toHaveURL(/at=51\.507/);
});

test('geolocation is rounded to ~100 m before use', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 51.5073509, longitude: -0.1277583 });
  // No request carries more precise coordinates.
  const precise: string[] = [];
  page.on('request', (request) => {
    if (/5073509|1277583/.test(decodeURIComponent(request.url()))) precise.push(request.url());
  });
  await page.goto('/?near=1');
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page).toHaveURL(/at=51\.507%2C-0\.128|at=51\.507,-0\.128/);
  await expect(page.getByRole('tab', { name: /^Records/ })).toBeVisible();
  expect(precise).toEqual([]);
});

test("lists the circle's species as Explore's results do, which one group can narrow", async ({ page }) => {
  await page.goto(LONDON);
  const species = page.getByRole('list', { name: 'Species' });
  await expect(species.getByText('Common Blackbird').first()).toBeVisible();
  await page.getByRole('button', { name: 'Filter by group' }).first().click();
  await page.getByRole('option', { name: /Mammals/ }).click();
  await expect(species.getByText('Red Fox').first()).toBeVisible();
  await expect(species.getByText('Common Blackbird')).toHaveCount(0);
});

test("the records tab lists the circle's records as a map cell does", async ({ page }) => {
  await page.goto(LONDON);
  await page.getByRole('tab', { name: /^Records/ }).click();
  await expect(page).toHaveURL(/tab=records/);
  const records = page.getByRole('table', { name: 'Records' });
  await expect(records.getByText('Common Blackbird').first()).toBeVisible();
});

test(
  'radius lives in the URL, picked from a menu that counts species per step',
  { tag: '@mobile' },
  async ({ page }) => {
    await page.goto(LONDON);
    await page.getByRole('button', { name: 'Radius' }).first().click();
    await page.getByRole('menuitemradio', { name: /10 km/ }).click();
    await expect(page).toHaveURL(/r=10/);
  },
);

test('Change area clears the pin and opens the place search', async ({ page }) => {
  await page.goto(LONDON);
  await page.getByRole('button', { name: 'Change area' }).click();
  await expect(page.getByRole('combobox', { name: 'Search for a place' })).toBeVisible();
  await expect(page).not.toHaveURL(/at=/);
});

test('the place search picks by keyboard or pointer, and closes on Escape or a click away', async ({ page }) => {
  await page.goto('/?near=1');
  const box = page.getByRole('combobox', { name: 'Search for a place' });
  const places = page.getByRole('listbox', { name: 'Places' });
  await box.fill('nowhere at all');
  await expect(page.getByRole('status').filter({ hasText: /No places/ })).toBeVisible();
  await box.fill('london');
  await expect(places.getByRole('option')).toHaveCount(1);
  await box.press('ArrowDown');
  await box.press('ArrowUp');
  await page.keyboard.press('Escape');
  await expect(places).toBeHidden();
  await box.fill('london');
  await expect(places).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(places).toBeHidden();

  // Enter takes the first match once the results are in.
  const answered = page.waitForResponse((response) => /london(\+|%20)city/.test(response.url()));
  await box.fill('london city');
  await answered;
  await expect(places.getByRole('option')).toHaveCount(1);
  await box.press('Enter');
  await expect(page).toHaveURL(/at=51\.507/);
});

test('a place picked from the list with the pointer moves the circle there', async ({ page }) => {
  await page.goto('/?near=1');
  const box = page.getByRole('combobox', { name: 'Search for a place' });
  await box.fill('london');
  const london = page.getByRole('listbox', { name: 'Places' }).getByRole('option', { name: /London/ });
  await london.hover();
  await london.click();
  await expect(page).toHaveURL(/at=51\.507/);
});

test('a refused location request says so', async ({ page }) => {
  // No permission granted, so the browser refuses.
  await page.goto('/?near=1');
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByText(/denied|blocked|permission/i).first()).toBeVisible();
});
