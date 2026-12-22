/** Analyse on the map: the tips over its cells, a cell's pinned details, and the timeline on phones. */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW, cellTip, mapWithCells, type PagePoint } from './map';

const MIGRATION = `/?analyse=1&ak=2490719&${BRITAIN_VIEW}`;
const SPREAD = `${MIGRATION}&av=spread&ayr=2015-2020`;

const cellDetails = (page: Page) => page.getByRole('dialog', { name: 'Cell details' });

/** Pins the details of the cell at the map's centre. */
async function pinCentreCell(page: Page) {
  const { centre } = await mapWithCells(page);
  await page.mouse.click(centre.x, centre.y);
  await expect(cellDetails(page)).toBeVisible();
  return centre;
}

/** Clicks a sparkline's bar, counted from 0. */
async function clickBar(page: Page, index: number, count: number) {
  const chart = cellDetails(page).getByRole('img', { name: /^Records by/ });
  const { width, height } = (await chart.boundingBox())!;
  await chart.click({ position: { x: ((index + 0.5) / count) * width, y: height / 2 } });
}

test('a click pins a cell’s details, which a click elsewhere or Close puts away', async ({ page }) => {
  await page.goto(MIGRATION);
  const centre = await pinCentreCell(page);
  const details = cellDetails(page);
  await expect(details.getByText(/records?$/).first()).toBeVisible();
  // The pointer leaves the cell for its details, which stay.
  await details.hover();
  await expect(details).toBeVisible();
  const beside: PagePoint = { x: centre.x - 200, y: centre.y };
  await page.mouse.click(beside.x, beside.y);
  await expect(details).toBeHidden();

  await page.mouse.click(centre.x, centre.y);
  await details.getByRole('button', { name: 'Close' }).click();
  await expect(details).toBeHidden();
});

test('a pinned cell’s View in Explore opens the cell there', async ({ page }) => {
  await page.goto(MIGRATION);
  await pinCentreCell(page);
  await cellDetails(page).getByRole('button', { name: 'View in Explore' }).click();
  await expect(page).not.toHaveURL(/analyse=1/);
  await expect(page).toHaveURL(/taxon=2490719/);
  await expect(page).toHaveURL(/hex=/);
  await expect(page.getByRole('heading', { name: /^Hex/ })).toBeVisible();
});

test('pinned details follow the month, and their chart picks one', async ({ page }) => {
  const MONTHS_SHOWN = 12;
  await page.goto(MIGRATION);
  await pinCentreCell(page);
  const chart = cellDetails(page).getByRole('img', { name: /^Records by month, Jan picked out/ });
  await expect(chart).toBeVisible();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(cellDetails(page).getByRole('img', { name: /^Records by month, Feb picked out/ })).toBeVisible();
  // A month on, the change is from the one before.
  await expect(cellDetails(page).getByText(/since Jan/)).toBeVisible();

  await clickBar(page, 5, MONTHS_SHOWN);
  await expect(page).toHaveURL(/am=6/);
  await expect(cellDetails(page).getByRole('img', { name: /^Records by month, Jun picked out/ })).toBeVisible();
});

test('Spread’s tips say when a cell was first recorded, and its pinned details follow the year', async ({ page }) => {
  await page.goto(SPREAD);
  const canvas = page.locator('.maplibregl-canvas');
  const box = (await canvas.boundingBox())!;
  const centre: PagePoint = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const tip = page.getByTestId('map').getByText(/^(First recorded in|Recorded before|Fewer than)/);
  await expect(async () => {
    await page.mouse.move(centre.x, centre.y + 1);
    await page.mouse.move(centre.x, centre.y);
    await expect(tip).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.mouse.click(centre.x, centre.y);
  await expect(cellDetails(page).getByText('Records by year')).toBeVisible();
  const chart = cellDetails(page).getByRole('img', { name: /picked out/ });
  const before = await chart.getAttribute('aria-label');
  await page.getByRole('button', { name: 'Next year' }).click();
  await expect(chart).not.toHaveAttribute('aria-label', before!);
  await expect(cellDetails(page)).toBeVisible();
});

test('Migration’s tip gives a share of the group when it adjusts for effort', async ({ page }) => {
  await page.goto(`${MIGRATION}&ame=group`);
  await mapWithShares(page);
});

/** Waits for the tip over the map's centre to give a share of birds. */
async function mapWithShares(page: Page) {
  const box = (await page.locator('.maplibregl-canvas').boundingBox())!;
  await expect(async () => {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 1);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(cellTip(page)).toHaveText(/% of bird records$/, { timeout: 500 });
  }).toPass();
}

test(
  'on a phone, a dial steps through the months while the sheet is away',
  { tag: '@mobile' },
  async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'the dial is for phones');
    await page.goto(MIGRATION);
    await page.getByRole('button', { name: 'Analyse', exact: true }).click();
    const dial = page.getByRole('group', { name: 'Timeline' });
    await expect(dial).toBeVisible();
    await expect(dial.getByRole('button', { name: /^January/, pressed: true })).toBeVisible();
    await dial
      .getByRole('button', { name: /^March/ })
      .first()
      .click();
    await expect(page).toHaveURL(/am=3/);
    await expect(dial.getByRole('button', { name: /^March/, pressed: true })).toBeVisible();
    await dial.getByRole('button', { name: 'Play' }).click();
    await expect(dial.getByRole('button', { name: 'Pause' })).toBeVisible();
  },
);

test('dragging across the years’ chart moves the nearer end of the range', async ({ page }) => {
  await page.goto(MIGRATION);
  await page.getByRole('button', { name: 'Analysis settings' }).click();
  const chart = page.getByRole('img', { name: /^Mapped records per year/ });
  // Hovering waits for the settings to stop sliding open.
  await chart.hover();
  const box = (await chart.boundingBox())!;
  const middle = box.y + box.height / 2;
  const first = page.getByRole('slider', { name: 'First year included' });
  const before = Number(await first.inputValue());
  await page.mouse.move(box.x + box.width * 0.8, middle);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.88, middle, { steps: 5 });
  // The range is stored when the drag ends.
  await expect(page).not.toHaveURL(/ayr=/);
  await page.mouse.up();
  await expect(page).toHaveURL(/ayr=\d{4}-\d{4}/);
  expect(Number(await first.inputValue())).toBeGreaterThan(before);
});
