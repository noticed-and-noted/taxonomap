/** GIS mode: its layers, drawing and measuring, the hexagon table, comparing areas, and moving them in and out as files. */
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { chooseMode, expect, test } from './fixtures';
import { BRITAIN_VIEW, mapWithCells, type PagePoint } from './map';

/** Close to London, where the fake maps have hexagons. */
const LONDON_VIEW = 'view=-0.12,51.50,7.0';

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

/** Opens a GeoJSON file of these features. */
async function openFile(page: Page, features: object[]) {
  await page.getByLabel('GeoJSON file').setInputFiles({
    name: 'areas.geojson',
    mimeType: 'application/geo+json',
    buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })),
  });
}

const details = (page: Page) => page.getByRole('region', { name: 'Details' });
const layers = (page: Page) => page.getByRole('region', { name: 'Layers' });
const tools = (page: Page) => page.getByRole('toolbar', { name: 'Map tools' });
const nameOf = (page: Page) => page.getByLabel('Name', { exact: true });
/** The note over the map, which says what to do next. */
const hint = (page: Page) => page.locator('.gis-hint');

/** Picks a shape from the toolbar's Draw menu. */
async function pickTool(page: Page, shape: string) {
  await tools(page).getByRole('button', { name: 'Draw', exact: true }).click();
  await tools(page).getByRole('button', { name: shape }).click();
}

/** Clicks the map some way from a point. */
const clickNear = (page: Page, { x, y }: PagePoint, right: number, down: number) =>
  page.mouse.click(x + right, y + down);

/** The middle of the map, once the mode has drawn its hexagons. */
async function mapWithHexagons(page: Page): Promise<PagePoint> {
  await expect(details(page).getByRole('tab', { name: 'Overview' })).toBeVisible();
  await expect(hint(page)).toBeHidden();
  const { x, y, width, height } = (await page.locator('.maplibregl-canvas').boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

test('draws a shape corner by corner and shows what is recorded in it', async ({ page }) => {
  await page.goto(`/?${BRITAIN_VIEW}`);
  const { centre } = await mapWithCells(page);
  await chooseMode(page, 'GIS');
  await mapWithHexagons(page);
  await pickTool(page, 'Shape');
  await expect(hint(page)).toContainText('Click each corner');

  await clickNear(page, centre, -120, -60);
  await clickNear(page, centre, 20, -60);
  await clickNear(page, centre, 20, 80);
  await expect(hint(page)).toContainText('km²');
  await clickNear(page, centre, -120, 80);
  await tools(page).getByRole('button', { name: 'Undo' }).click();
  await clickNear(page, centre, -120, -60);

  await expect(hint(page)).toBeHidden();
  await expect(nameOf(page)).toHaveValue('Area 1');
  await expect(details(page).getByRole('heading', { name: 'Species to look at' })).toBeVisible();
  await expect(page).toHaveURL(/ag=p_.+gis=1/);

  await page.goBack();
  await expect(details(page)).toContainText('Everything in view');
  await page.goForward();
  await expect(nameOf(page)).toHaveValue('Area 1');
});

test('draws with the keyboard alone, and undoes it', async ({ page }) => {
  await page.goto(`/?gis=1&${LONDON_VIEW}`);
  await mapWithHexagons(page);
  await page.keyboard.press('c');
  await expect(page.locator('.maplibregl-canvas')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(hint(page)).toContainText('Click its edge');
  await page.keyboard.press('Backspace');
  await expect(hint(page)).toContainText('Click its centre');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(page).not.toHaveURL(/view=-0\.12,/);
  await page.keyboard.press('Enter');
  await expect(nameOf(page)).toHaveValue('Area 1');

  await page.keyboard.press('r');
  await expect(hint(page)).toContainText('Click one corner');
  await page.keyboard.press('Escape');
  await expect(hint(page)).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect(details(page)).toContainText('Everything in view');
});

test('draws and measures on the flat map, across the antimeridian', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('map-shape', 'flat'));
  const outlines: string[] = [];
  page.on('request', (request) => outlines.push(...(decodeURIComponent(request.url()).match(/MULTIPOLYGON/) ?? [])));
  await page.goto('/?gis=1&view=179.90,52.00,5.0');
  const centre = await mapWithHexagons(page);
  await pickTool(page, 'Rectangle');
  await clickNear(page, centre, -100, -60);
  await clickNear(page, centre, 60, 80);
  await expect(nameOf(page)).toHaveValue('Area 1');
  // GBIF takes a shape over the line as its two halves.
  await expect.poll(() => outlines.length).toBeGreaterThan(0);

  await tools(page).getByRole('button', { name: 'Measure' }).click();
  await clickNear(page, centre, -80, 120);
  await clickNear(page, centre, 60, 120);
  await expect(hint(page)).toContainText('km');
  await hint(page).getByRole('button', { name: 'Finish' }).click();
  await expect(nameOf(page)).toHaveValue('Line 1');
  // The area is picked by its edge, on either side of the line.
  await clickNear(page, centre, 60, 20);
  await expect(nameOf(page)).toHaveValue('Area 1');
});

test('lists every hexagon in the table, and picks one from it', async ({ page }) => {
  await page.goto(`/?gis=1&${LONDON_VIEW}`);
  await mapWithHexagons(page);
  await details(page).getByRole('button', { name: 'Table' }).click();
  const rows = details(page).locator('.hex-row');
  await expect(rows.first()).toBeVisible();
  await details(page).getByRole('button', { name: 'Records', exact: false }).first().click();
  await expect(details(page).getByRole('columnheader', { name: /^Records/ })).toHaveAttribute('aria-sort', /ing$/);
  await expectNoViolations(page);
  await rows.first().getByRole('button').click();
  await details(page).getByRole('button', { name: 'Close table' }).click();
  await expect(details(page)).toContainText('One hexagon');
  await details(page).getByRole('button', { name: 'Clear the selection' }).click();
  await expect(details(page)).toContainText('Everything in view');
});

test('compares areas from a file, renames and removes them, and saves them', async ({ page }) => {
  await page.goto(`/?gis=1&${LONDON_VIEW}`);
  await mapWithHexagons(page);
  await openFile(page, [square('Lea valley', -0.2, 51.6), square('Weald', 0, 51.2)]);
  await expect(nameOf(page)).toHaveValue('Lea valley');
  await details(page).getByRole('button', { name: 'Table' }).click();
  await details(page).getByRole('tab', { name: 'Areas' }).click();
  await expect(details(page).getByRole('button', { name: 'Weald' })).toBeVisible();
  await expect(details(page).getByRole('heading', { name: 'Species in common' })).toBeVisible();
  await expectNoViolations(page);

  await tools(page).getByRole('button', { name: 'Export' }).click();
  const [figures] = await Promise.all([
    page.waitForEvent('download'),
    tools(page)
      .getByRole('button', { name: /^Figures as CSV/ })
      .click(),
  ]);
  expect(await readFile(await figures.path(), 'utf8')).toMatch(/^Name,Size km2,[^\n]+\r\nLea valley,\d/);
  await tools(page).getByRole('button', { name: 'Close' }).click();
  await details(page).getByRole('button', { name: 'Close table' }).click();

  await nameOf(page).fill('Lea');
  await page.keyboard.press('Enter');
  await layers(page).getByRole('button', { name: 'Delete Lea' }).click();
  await expect(details(page)).toContainText('Everything in view');

  // A shared link opens on the same areas.
  await page.reload();
  await expect(nameOf(page)).toHaveValue('Weald');
});

test('says why a file or the view can’t be used', async ({ page }) => {
  await page.goto('/?gis=1&view=0,20,1.2');
  await openFile(page, []);
  await expect(hint(page)).toContainText('No areas found');
  await layers(page).getByRole('button', { name: 'Use the map’s view' }).click();
  await expect(hint(page)).toContainText('too wide');
});

test('shows other layers, and each tab without axe violations', async ({ page }) => {
  // Many scans, which overrun the default limit on a CI runner.
  test.slow();
  await page.goto(`/?gis=1&${LONDON_VIEW}`);
  await mapWithHexagons(page);
  await expectNoViolations(page);
  for (const tab of ['Coverage', 'Years', 'Species']) {
    await details(page).getByRole('tab', { name: tab }).click();
    await expect(details(page).getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    await expectNoViolations(page);
  }
  await expect(details(page).getByText('Red Fox')).toBeVisible();

  await layers(page).getByRole('button', { name: 'Add', exact: false }).first().click();
  await page.getByRole('group', { name: 'Add a layer' }).getByRole('button', { name: 'Birds' }).click();
  await expect(page).toHaveURL(/gl=Aves\.class\.Animalia/);
  await page.reload();
  await expect(layers(page).getByRole('button', { name: 'Remove Birds' }).first()).toBeAttached();
});

test('shows every place over the hexagons, and what is recorded at one', async ({ page }) => {
  // The fake bake's one place is here, and close in a dot is a place.
  await page.goto('/?gis=1&view=-1.50,52.50,13.0');
  const centre = await mapWithHexagons(page);
  await layers(page).getByRole('switch', { name: 'Show every place' }).click();
  await expect(page).toHaveURL(/gd=all_90/);
  await expect(layers(page).getByTestId('gis-dots-key')).toContainText('Records per dot');
  await expectNoViolations(page);
  await expect(async () => {
    await page.mouse.click(centre.x, centre.y);
    await expect(details(page)).toContainText('One exact place', { timeout: 500 });
  }).toPass();
  await details(page).getByRole('button', { name: 'Clear the selection' }).click();
  await expect(details(page)).toContainText('Everything in view');

  await layers(page).getByLabel('Show', { exact: true }).selectOption('Birds');
  await expect(page).toHaveURL(/gd=birds_90/);
  await page.reload();
  await expect(layers(page).getByLabel('Show', { exact: true })).toHaveValue('birds');
});

test('brings Explore’s dots along', async ({ page }) => {
  await page.goto(`/?dots=1&taxon=212&${BRITAIN_VIEW}`);
  await mapWithCells(page);
  await chooseMode(page, 'GIS');
  await mapWithHexagons(page);
  await expect(layers(page).getByLabel('Show', { exact: true })).toHaveValue('birds');
});

test('on a phone, draws over the sheet and shows the area in it', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'desktop panels sit beside the map');
  test.slow();
  await page.goto(`/?gis=1&${LONDON_VIEW}`);
  await tools(page).getByRole('button', { name: 'Draw a shape' }).tap();
  await expect(hint(page)).toContainText('Tap each corner');
  const box = (await page.locator('.maplibregl-canvas').boundingBox())!;
  for (const [across, down] of [
    [70, 110],
    [200, 120],
    [180, 250],
  ] as const) {
    await page.touchscreen.tap(box.x + across, box.y + down);
  }
  await hint(page).getByRole('button', { name: 'Finish' }).tap();
  await expect(nameOf(page)).toHaveValue('Area 1');
  await expectNoViolations(page);
});
