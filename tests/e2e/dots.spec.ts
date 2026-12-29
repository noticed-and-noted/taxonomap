/** The dots trial, on one made-up place: turned on in Settings, its tip near and far, its records, and the hexagons' return. */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW, cellTip, mapWithCells } from './map';

const legendOf = (page: Page) => page.getByTestId('dots-legend');

test('draws places as dots in place of the hexagons, with one group picked, until another filter is set', async ({
  page,
}) => {
  await page.goto(`/?${BRITAIN_VIEW}`);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('switch', { name: 'Dots, not hexagons' }).click();
  await expect(page).toHaveURL(/dots=1/);
  await expect(legendOf(page)).toContainText('1.2K records at 1 places, Dec 2026');

  await page.goto(`/?dots=1&${BRITAIN_VIEW}`);
  await mapWithCells(page);
  await expect(cellTip(page)).toHaveText('1,200 records');
  await expect(page.getByText('Zoom in to split this dot into places')).toBeVisible();
  await expect(legendOf(page)).toContainText('Zoom in for records rounded to 1 km or more');

  await page.goto(`/?dots=1&${BRITAIN_VIEW}&taxon=212`);
  await mapWithCells(page);
  await expect(cellTip(page)).toHaveText('300 records');
  await expect(legendOf(page)).toContainText('300 records at 1 places');

  // Mammals: a group these tiles haven't got.
  await page.goto(`/?dots=1&${BRITAIN_VIEW}&taxon=359`);
  await expect(page.getByTestId('map-legend')).toBeVisible();
  await expect(legendOf(page)).toBeHidden();
});

test('says a dot close in is one exact place', async ({ page }) => {
  await page.goto('/?dots=1&view=-1.50,52.50,13.0');
  await mapWithCells(page);
  await expect(page.getByText('At this exact place')).toBeVisible();
  await expect(legendOf(page)).not.toContainText('rounded');
});

test('lists the records of the dot clicked, and keeps it in the link', async ({ page }) => {
  await page.goto(`/?dots=1&${BRITAIN_VIEW}`);
  const { centre } = await mapWithCells(page);
  await page.mouse.click(centre.x, centre.y);
  const panel = page.getByRole('complementary', { name: 'Dot' });
  await expect(panel.getByRole('tab', { name: 'Records' })).toBeVisible();
  await expect(page).toHaveURL(/hex=-1\.\d+%2C52\.\d+%2C\d+/);
  await page.reload();
  await expect(panel.getByRole('tab', { name: 'Records' })).toBeVisible();
});
