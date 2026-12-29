/** Dots, on one made-up place: the way in, a dot from far and near, its group, its settings, sharing and the way out. */
import type { Page } from '@playwright/test';
import { chooseMode, expect, test } from './fixtures';
import { answer } from './fake/world';
import { BRITAIN_VIEW, cellTip, mapWithCells } from './map';

const FAR = `/?dots=1&${BRITAIN_VIEW}`;
const NEAR = '/?dots=1&view=-1.50,52.50,13.0';

const legendOf = (page: Page) => page.getByTestId('dots-legend');
const cardOf = (page: Page) => page.getByTestId('dot-card');

/** Clicks the made-up place, at the middle of the map. */
async function pickDot(page: Page) {
  const { centre } = await mapWithCells(page);
  await page.mouse.click(centre.x, centre.y);
}

/** Has GBIF find only a few records at the place, as at most of the real ones. */
async function withRecords(page: Page, count: number) {
  await page.route(/occurrence\/search\?/, async (route) => {
    const found = JSON.parse(String(answer(new URL(route.request().url()))!.body)) as { results: unknown[] };
    await route.fulfill({ json: { ...found, count, results: found.results.slice(0, count) } });
  });
}

test('opens on its title screen once, from the mode menu', async ({ page }) => {
  await page.goto('/');
  await chooseMode(page, 'Dots');
  await expect(page).toHaveURL(/dots=1/);
  const title = page.getByRole('heading', { name: 'Every light is a place where someone recorded life' });
  await expect(title).toBeVisible();
  await page.getByRole('button', { name: 'Look around' }).click();
  await expect(title).toBeHidden();
  await expect(legendOf(page)).toContainText('1.2K records at 1 places');
  await page.goto('/?dots=1');
  await expect(legendOf(page)).toBeVisible();
  await expect(title).toBeHidden();
});

test('offers only the controls that work on dots', async ({ page }) => {
  await page.goto(FAR);
  await expect(legendOf(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Group', exact: true })).toBeVisible();
  for (const name of ['When', 'Where', 'How', 'Source']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeHidden();
  }
});

test('says what a dot stands for from far, and zooms in to the place', async ({ page }) => {
  await page.goto(FAR);
  await expect(legendOf(page)).toContainText('Some records are rounded to 1 km or more');
  await pickDot(page);
  await expect(cardOf(page)).toContainText('1,200 records');
  await expect(cardOf(page)).toContainText('shares this dot');
  await cardOf(page).getByRole('button', { name: 'Zoom in' }).click();
  await expect(cardOf(page)).toBeHidden();
  await expect(page).not.toHaveURL(/hex=/);
});

test('sums up a busy place, and keeps it in the link', async ({ page }) => {
  await page.goto(NEAR);
  await expect(legendOf(page)).toContainText('One dot for each place');
  await pickDot(page);
  const panel = page.getByRole('complementary').filter({ hasText: 'Records at one point' });
  await expect(panel.getByRole('tab', { name: 'Sources' })).toBeVisible();
  await expect(panel.getByText('Turdus merula')).toBeVisible();
  await expect(page).toHaveURL(/hex=-1\.\d+%2C52\.\d+%2C\d+/);
  await page.reload();
  await expect(panel.getByText('Turdus merula')).toBeVisible();
  await panel.getByRole('button', { name: 'See them all in Explore' }).click();
  await expect(page).not.toHaveURL(/dots=1/);
  await expect(page).toHaveURL(/panel=hex/);
});

test.describe('at a quiet place', () => {
  test('lists a few records, each opening on its own', async ({ page }) => {
    await withRecords(page, 3);
    await page.goto(NEAR);
    await pickDot(page);
    await expect(page.getByRole('heading', { name: '3 records here' })).toBeVisible();
    await page.getByRole('button', { name: /Turdus merula/ }).click();
    await expect(page.getByRole('link', { name: 'View on GBIF' })).toBeVisible();
  });

  test('goes straight to a lone record', async ({ page }) => {
    await withRecords(page, 1);
    await page.goto(NEAR);
    await pickDot(page);
    await expect(page.getByRole('link', { name: 'View on GBIF' })).toBeVisible();
    await expect(page.getByText('Garden Bird Club')).toBeVisible();
  });
});

test('shows one group, from the rail or the search', async ({ page }) => {
  await page.goto(FAR);
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  await page.getByRole('button', { name: 'Birds', exact: true }).click();
  await expect(legendOf(page)).toContainText('300 records at 1 places');
  await mapWithCells(page);
  await expect(cellTip(page)).toHaveText('300 records');
  await page.getByRole('button', { name: 'All life' }).click();
  await expect(legendOf(page)).toContainText('1.2K records');
  await page.getByRole('combobox').fill('bir');
  await page.getByRole('option', { name: 'Birds', exact: true }).first().click();
  await expect(legendOf(page)).toContainText('Birds only');
});

test('shares the dots', async ({ page }) => {
  await page.goto(FAR);
  await legendOf(page).getByRole('button', { name: 'Share this view' }).click();
  const card = page.getByRole('dialog', { name: /Share/ });
  await expect(card.getByRole('button', { name: /Download/ })).toBeEnabled();
});

test('puts the hexagons and their filters back on leaving', async ({ page }) => {
  await page.goto(`/?${BRITAIN_VIEW}&taxon=9761484`);
  await chooseMode(page, 'Dots');
  await expect(page).not.toHaveURL(/taxon=/);
  await page.getByRole('button', { name: 'Look around' }).click();
  await chooseMode(page, 'Explore');
  await expect(page).toHaveURL(/taxon=9761484/);
  await expect(page.getByTestId('map-legend')).toBeVisible();
});
