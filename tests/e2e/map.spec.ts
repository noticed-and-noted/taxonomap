/** The map itself: that it redraws, moves and recovers as it should, and what its tips and notices say. */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW, cellTip, colourAt, mapWithCells, type PagePoint } from './map';

const ROBIN_MAP = `/?taxon=2492462&${BRITAIN_VIEW}`;

/** Clicks the cell at the map's centre and waits for its selection. */
async function selectCentreCell(page: Page) {
  const { box, centre } = await mapWithCells(page);
  await page.mouse.click(centre.x, centre.y);
  await expect(page).toHaveURL(/hex=/);
  // Out in the Atlantic, where the fake world has no cells; the pointer goes there too, so no tip covers the cell.
  const sea: PagePoint = { x: box.x + 20, y: box.y + box.height - 20 };
  await page.mouse.move(sea.x, sea.y);
  await expect(cellTip(page)).toBeHidden();
  return { centre, sea };
}

/** Waits until the cell is drawn over a sea that isn't the given colour, and gives the sea's colour. */
async function drawnSea(page: Page, { centre, sea }: { centre: PagePoint; sea: PagePoint }, not = '') {
  let seaColour = '';
  await expect(async () => {
    seaColour = await colourAt(page, sea);
    expect(seaColour).not.toBe(not);
    expect(await colourAt(page, centre)).not.toBe(seaColour);
  }).toPass();
  return seaColour;
}

test('a change of theme redraws the map in its colours, keeping its cells and the one selected', async ({ page }) => {
  await page.goto(ROBIN_MAP);
  const places = await selectCentreCell(page);
  const darkSea = await drawnSea(page, places);
  await page.locator('[data-theme-toggle]').click();
  await drawnSea(page, places, darkSea);
  await expect(page).toHaveURL(/hex=/);
  await expect(page.getByRole('heading', { name: /^Hex/ })).toBeVisible();
});

test('the map draws again after the device takes its WebGL context away', async ({ page }) => {
  await page.goto(ROBIN_MAP);
  const places = await selectCentreCell(page);
  const darkSea = await drawnSea(page, places);
  await page.locator('.maplibregl-canvas').evaluate(async (canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    const hears = (event: string) => new Promise((resolve) => canvas.addEventListener(event, resolve, { once: true }));
    const isLost = hears('webglcontextlost');
    extension.loseContext();
    await isLost;
    // The browser only takes a restore once every listener has heard of the loss.
    await new Promise((resolve) => setTimeout(resolve));
    const isRestored = hears('webglcontextrestored');
    extension.restoreContext();
    await isRestored;
  });
  // The canvas can keep its last picture through a loss, so only a new one shows that the map still draws.
  await page.locator('[data-theme-toggle]').click();
  await drawnSea(page, places, darkSea);
});

test('Back and Forward move the map to where it was', async ({ page }) => {
  await page.goto('/?taxon=2492462&view=-1.50,52.50,4.0');
  const { centre } = await mapWithCells(page);
  // Selecting the cell adds a step to the history; the drag after it belongs to that step.
  await page.mouse.click(centre.x, centre.y);
  await expect(page).toHaveURL(/hex=/);
  const [dragX, dragY] = [centre.x - 200, centre.y + 100];
  const dragPx = 350;
  await page.mouse.move(dragX, dragY);
  await page.mouse.down();
  await page.mouse.move(dragX + dragPx, dragY, { steps: 10 });
  await page.mouse.up();
  await expect(page).not.toHaveURL(/view=-1\.50/);
  await page.mouse.move(centre.x, centre.y);
  await expect(cellTip(page)).toBeHidden();

  await page.goBack();
  await expect(page).toHaveURL(/view=-1\.50/);
  await mapWithCells(page);

  await page.goForward();
  await expect(page).not.toHaveURL(/view=-1\.50/);
  await expect(async () => {
    await page.mouse.move(centre.x, centre.y + 1);
    await page.mouse.move(centre.x, centre.y);
    await expect(cellTip(page)).toBeHidden({ timeout: 500 });
  }).toPass();
});

test('a tap selects a cell and brings it into view above the sheet', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'the side panel covers no cells');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(ROBIN_MAP);
  const { box } = await mapWithCells(page);
  // Low on the map, where the sheet will open.
  const low: PagePoint = { x: box.x + box.width / 2, y: box.y + box.height * 0.7 };
  await page.touchscreen.tap(low.x, low.y);
  await expect(page).toHaveURL(/hex=/);
  const sheet = page.getByRole('region', { name: /^Hex/ });
  await expect(sheet).toBeVisible();
  const sheetTop = (await sheet.boundingBox())!.y;
  expect(sheetTop).toBeLessThan(low.y);
  await expect(page).not.toHaveURL(/view=-1\.50%2C52\.50/);
  await expect.poll(() => hexOnScreen(page, box.y + box.height / 2)).toBeLessThan(sheetTop);
});

/** How far down the page the selected cell is, from the map's centre and the URL's view (in Web Mercator). */
function hexOnScreen(page: Page, centreY: number): number {
  const params = new URL(page.url()).searchParams;
  const [, viewLat, zoom] = params.get('view')!.split(',').map(Number);
  const [, hexLat] = params.get('hex')!.split(',').map(Number);
  const TILE_PX = 512;
  const down = (lat: number) => {
    const radians = (lat * Math.PI) / 180;
    return (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2;
  };
  return centreY + (down(hexLat!) - down(viewLat!)) * TILE_PX * 2 ** zoom!;
}

test('a tip’s estimate gives way to the exact count once it is known', async ({ page }) => {
  let releaseCount!: () => void;
  const isEstimateSeen = new Promise<void>((resolve) => (releaseCount = resolve));
  await page.route(/\/v1\/occurrence\/search\?.*geometry=/, async (route) => {
    await isEstimateSeen;
    await route.fallback();
  });
  await page.goto(ROBIN_MAP);
  await mapWithCells(page);
  await expect(cellTip(page)).toHaveText(/^~[\d.,]+[KM]? records$/);
  releaseCount();
  // The fake world gives every cell a ten-thousandth of the robin's 8 million records.
  await expect(cellTip(page)).toHaveText('800 records');
});

test('the location button flies to where you are, or says why it can’t', async ({ page, context }) => {
  await page.goto(ROBIN_MAP);
  const locate = page.getByRole('button', { name: 'Go to my location' });
  // No permission granted, so the browser refuses.
  await locate.click();
  const notice = page.getByText(/Location is turned off for this site/);
  await expect(notice).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(notice).toBeHidden();

  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 51.5, longitude: -0.12 });
  await locate.click();
  await expect(page).toHaveURL(/view=-0\.12%2C51\.5/);
});
