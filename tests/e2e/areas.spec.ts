/** Areas mode: drawing areas on the map, what the panel says of them, comparing them and moving them in and out as files. */
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { chooseMode, expect, test } from './fixtures';
import { BRITAIN_VIEW, mapWithCells, type PagePoint } from './map';

/** A GeoJSON polygon round a place. */
const square = (name: string, lng: number, lat: number) => ({
  type: 'Feature',
  properties: { name },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [lng, lat],
        [lng + 0.4, lat],
        [lng + 0.4, lat + 0.3],
        [lng, lat + 0.3],
        [lng, lat],
      ],
    ],
  },
});

/** Opens a GeoJSON file of these features from the start view. */
async function openFile(page: Page, features: object[]) {
  await page.getByLabel('GeoJSON file').setInputFiles({
    name: 'areas.geojson',
    mimeType: 'application/geo+json',
    buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })),
  });
}

const panel = (page: Page) => page.getByRole('complementary', { name: 'Areas' });
const drawBar = (page: Page) => page.getByRole('group', { name: 'Drawing an area' });

/** Clicks the map some way from a point. */
const clickNear = (page: Page, { x, y }: PagePoint, right: number, down: number) =>
  page.mouse.click(x + right, y + down);

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

test('draws a shape corner by corner and shows what is recorded in it', async ({ page }) => {
  await page.goto(`/?${BRITAIN_VIEW}`);
  const { centre } = await mapWithCells(page);
  await chooseMode(page, 'Areas');
  await panel(page)
    .getByRole('button', { name: /^Draw a shape/ })
    .click();
  await expect(drawBar(page)).toContainText('Click the first corner');

  await clickNear(page, centre, -120, -60);
  await clickNear(page, centre, 20, -60);
  await clickNear(page, centre, 20, 80);
  await expect(drawBar(page)).toContainText('km²');
  await clickNear(page, centre, -120, 80);
  await drawBar(page).getByRole('button', { name: 'Undo' }).click();
  await clickNear(page, centre, -120, -60);

  await expect(drawBar(page)).toBeHidden();
  await expect(panel(page).getByRole('heading', { name: 'Area A' })).toBeVisible();
  await expect(panel(page).getByText('6', { exact: true }).first()).toBeVisible();
  await expect(panel(page).getByRole('img', { name: /^Records by month/ })).toBeVisible();
  await expect(panel(page).getByText('Garden bird survey')).toBeVisible();
  await expect(page).toHaveURL(/areas=1/);

  await page.goBack();
  await expect(panel(page).getByRole('button', { name: /^Draw a shape/ })).toBeVisible();
  await page.goForward();
  await expect(panel(page).getByRole('heading', { name: 'Area A' })).toBeVisible();
});

test('draws with the keyboard alone', async ({ page }) => {
  await page.goto(`/?areas=1&${BRITAIN_VIEW}`);
  await mapWithCells(page);
  await panel(page)
    .getByRole('button', { name: /^Draw a circle/ })
    .press('Enter');
  await expect(page.locator('.maplibregl-canvas')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(drawBar(page)).toContainText('Click a place on the edge');
  await page.keyboard.press('Backspace');
  await expect(drawBar(page)).toContainText('Click the centre');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(page).not.toHaveURL(/view=-1\.50,/);
  await page.keyboard.press('Enter');
  await expect(panel(page).getByRole('heading', { name: 'Area A' })).toBeVisible();

  await panel(page).getByRole('button', { name: 'Add area' }).click();
  await panel(page)
    .getByRole('button', { name: /^Draw a rectangle/ })
    .press('Enter');
  await page.keyboard.press('Escape');
  await expect(drawBar(page)).toBeHidden();
});

test('draws and picks areas on the flat map, on either side of the antimeridian', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('map-shape', 'flat'));
  const outlines: string[] = [];
  page.on('request', (request) => outlines.push(...(decodeURIComponent(request.url()).match(/MULTIPOLYGON/) ?? [])));
  await page.goto('/?areas=1&view=179.90,52.00,5.0');
  await expect(page.getByRole('button', { name: 'Switch to globe' })).toBeVisible();
  const { x, y, width, height } = (await page.locator('.maplibregl-canvas').boundingBox())!;
  const centre: PagePoint = { x: x + width / 2, y: y + height / 2 };
  await panel(page)
    .getByRole('button', { name: /^Draw a rectangle/ })
    .click();
  await clickNear(page, centre, -160, -60);
  await clickNear(page, centre, 60, 80);
  await expect(panel(page).getByRole('heading', { name: 'Area A' })).toBeVisible();
  await expect(panel(page).getByRole('img', { name: /^Records by month/ })).toBeVisible();
  // GBIF takes a shape over the line as its two halves.
  expect(outlines.length).toBeGreaterThan(0);

  await panel(page).getByRole('button', { name: 'Add area' }).click();
  await panel(page)
    .getByRole('button', { name: /^Draw a circle/ })
    .click();
  await clickNear(page, centre, -300, 0);
  await clickNear(page, centre, -260, 0);
  await expect(panel(page).getByRole('heading', { name: 'Area B' })).toBeVisible();
  // Each side of the line is the same area, on the flat map and the globe.
  await clickNear(page, centre, -120, 0);
  await expect(panel(page).getByRole('heading', { name: 'Area A' })).toBeVisible();
  await clickNear(page, centre, -290, 0);
  await expect(panel(page).getByRole('heading', { name: 'Area B' })).toBeVisible();
  await clickNear(page, centre, 40, 0);
  await expect(panel(page).getByRole('heading', { name: 'Area A' })).toBeVisible();
});

test('compares areas from a file, renames and removes them, and saves them', async ({ page }) => {
  await page.goto(`/?areas=1&${BRITAIN_VIEW}`);
  await openFile(page, [square('Exe estuary', -3.5, 50.6), square('Dart valley', -3.9, 50.4)]);
  await expect(panel(page).getByRole('heading', { name: 'Exe estuary' })).toBeVisible();
  await panel(page).getByRole('tab', { name: 'Compare' }).click();
  await expect(panel(page).getByRole('columnheader', { name: 'Dart valley' })).toBeVisible();
  await expect(panel(page).getByText('Exe estuary and Dart valley share 6 species, 100%')).toBeVisible();
  await expect(panel(page).getByRole('link', { name: /Common Blackbird/ })).toBeVisible();
  await expectNoViolations(page);

  const [figures] = await Promise.all([
    page.waitForEvent('download'),
    panel(page).getByRole('button', { name: 'Figures (CSV)' }).click(),
  ]);
  expect(await readFile(await figures.path(), 'utf8')).toMatch(/^Area,Size km2,[^\n]+\r\nExe estuary,\d/);

  await panel(page).getByRole('button', { name: 'Rename Exe estuary' }).click();
  await page.getByLabel('Area name').fill('Exe');
  await page.keyboard.press('Enter');
  await expect(panel(page).getByRole('columnheader', { name: 'Exe (selected)' })).toBeVisible();
  await panel(page).getByRole('button', { name: 'Remove Exe' }).click();
  await expect(panel(page).getByText('Add a second area to compare')).toBeVisible();

  // A shared link opens on the same areas.
  await page.reload();
  await expect(panel(page).getByRole('heading', { name: 'Dart valley' })).toBeVisible();
});

test('says why a file or the view can’t be used', async ({ page }) => {
  await page.goto('/?areas=1&view=0,20,1.2');
  await openFile(page, []);
  await expect(panel(page).getByRole('alert')).toContainText('No areas found');
  await panel(page)
    .getByRole('button', { name: /^The map’s view/ })
    .click();
  await expect(panel(page).getByRole('alert')).toContainText('too wide');
});

test('lists an area’s species under the map’s filters, with no axe violations', async ({ page }) => {
  // Many scans, which overrun the default limit on a CI runner.
  test.slow();
  await page.goto(`/?areas=1&${BRITAIN_VIEW}`);
  await expect(panel(page).getByRole('button', { name: /^Draw a circle/ })).toBeVisible();
  await expectNoViolations(page);
  await openFile(page, [square('Exe estuary', -3.5, 50.6)]);
  await expect(panel(page).getByRole('img', { name: /^Records by month/ })).toBeVisible();
  await expectNoViolations(page);
  await panel(page).getByRole('tab', { name: 'Species' }).click();
  await expect(panel(page).getByText('Red Fox')).toBeVisible();
  await page.getByRole('button', { name: 'What', exact: true }).click();
  await expect(page.locator('#filter-flyout')).toContainText('Birds');
});

test('on a phone, drawing gets the sheet out of the way', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'desktop panels sit beside the map');
  test.slow();
  await page.goto(`/?areas=1&${BRITAIN_VIEW}`);
  const sheet = page.getByRole('region', { name: 'Areas', exact: true });
  await sheet.getByRole('button', { name: /^Draw a rectangle/ }).click();
  await expect(sheet).toBeHidden();
  await expect(drawBar(page)).toContainText('Tap one corner');
  const box = (await page.locator('.maplibregl-canvas').boundingBox())!;
  await page.touchscreen.tap(box.x + 120, box.y + 260);
  await expect(drawBar(page)).toContainText('Tap the opposite corner');
  await page.touchscreen.tap(box.x + 260, box.y + 420);
  await expect(sheet.getByRole('heading', { name: 'Area A' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Areas · .+ records/ })).toBeVisible();
  await expectNoViolations(page);
});
