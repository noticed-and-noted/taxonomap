/** The dots trial, on one made-up place: turned on in Settings, its tip near and far, and the hexagons' return. */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW, cellTip, mapWithCells } from './map';

const legendOf = (page: Page) => page.getByTestId('dots-legend');

test('draws places as dots in place of the hexagons, until a filter is set', async ({ page }) => {
  await page.goto(`/?${BRITAIN_VIEW}`);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('switch', { name: 'Dots, not hexagons' }).click();
  await expect(page).toHaveURL(/dots=1/);
  await expect(legendOf(page)).toContainText('UK trial: 1.2K records at 1 places, Dec 2026');

  await page.goto(`/?dots=1&${BRITAIN_VIEW}`);
  await mapWithCells(page);
  await expect(cellTip(page)).toHaveText('1,200 records');
  await expect(page.getByText('Zoom in to split this dot into places')).toBeVisible();

  await page.goto(`/?dots=1&${BRITAIN_VIEW}&taxon=212`);
  await expect(page.getByTestId('map-legend')).toBeVisible();
  await expect(legendOf(page)).toBeHidden();
});

test('says a dot close in is one exact place', async ({ page }) => {
  await page.goto('/?dots=1&view=-1.50,52.50,13.0');
  await mapWithCells(page);
  await expect(page.getByText('At this exact place')).toBeVisible();
});

test('offers a way back to the UK', async ({ page }) => {
  await page.goto('/?dots=1&view=100.00,10.00,5.0');
  await legendOf(page).getByRole('button', { name: 'Fly to the UK' }).click();
  await expect(legendOf(page).getByRole('button')).toBeHidden();
});
