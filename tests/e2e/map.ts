/** Helpers for journeys on the drawn map: its cells, its colours and where its URL says it is. */
import type { Page } from '@playwright/test';
import { expect } from './fixtures';

/** A place on the page, in CSS pixels. */
export interface PagePoint {
  x: number;
  y: number;
}

/** Britain in view, with a cell of the fake world at the map's centre. */
export const BRITAIN_VIEW = 'view=-1.50,52.50,5.0';

/** How long one nudge of the pointer waits for a tip before the next. */
const NUDGE_MS = 500;

/** The tooltip's record count over the cell under the pointer. */
export const cellTip = (page: Page) => page.getByTestId('map').getByText(/records?$/);

/** The map canvas, once its cells have loaded (a hover tooltip shows over the centre). */
export async function mapWithCells(page: Page) {
  const canvas = page.locator('.maplibregl-canvas');
  const box = (await canvas.boundingBox())!;
  const centre: PagePoint = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await expect(async () => {
    await page.mouse.move(centre.x, centre.y + 1);
    await page.mouse.move(centre.x, centre.y);
    await expect(cellTip(page)).toBeVisible({ timeout: NUDGE_MS });
  }).toPass();
  return { canvas, box, centre };
}

/** The colour on screen at a point, as "red,green,blue". */
export async function colourAt(page: Page, { x, y }: PagePoint): Promise<string> {
  const shot = await page.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: 'css' });
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const context = new OffscreenCanvas(1, 1).getContext('2d')!;
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].join();
  }, shot.toString('base64'));
}
