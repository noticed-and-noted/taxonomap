/** The map's settings: colours, basemap and theme. */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW, mapWithCells } from './map';

const rampStop = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--ramp-1'));

test('map colours and going to search results are saved in the browser and the basemap in the URL', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  // The default ramp lives in tokens.css; another is written onto <html>.
  expect(await rampStop(page)).toBe('');
  const goesToResults = page.getByRole('switch', { name: 'Go to search results' });
  await expect(goesToResults).toBeChecked();
  await goesToResults.click();
  await expect(goesToResults).not.toBeChecked();
  await page.getByText('Viridis', { exact: true }).click();
  await expect(page.getByRole('radio', { name: /^Viridis/ })).toBeChecked();
  await expect.poll(() => rampStop(page)).not.toBe('');
  await page.reload();
  await expect.poll(() => rampStop(page)).not.toBe('');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(goesToResults).not.toBeChecked();

  const satelliteTile = page.waitForRequest(/\/basemap\/satellite\//);
  await page.getByRole('button', { name: /Change basemap/ }).click();
  await page.getByRole('button', { name: 'Satellite', exact: true }).click();
  await expect(page).toHaveURL(/base=satellite/);
  await satelliteTile;
});

test('the map switches between globe and flat, on its button and in Settings, and is saved in the browser', async ({
  page,
}) => {
  await page.goto(`/?taxon=212&${BRITAIN_VIEW}`);
  await mapWithCells(page);
  await page.getByRole('button', { name: 'Switch to flat map' }).click();
  // The same place stays in view, its cells drawn on the flat map.
  await mapWithCells(page);
  await page.reload();
  const toGlobe = page.getByRole('button', { name: 'Switch to globe' });
  await expect(toGlobe).toBeVisible();
  await mapWithCells(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('radio', { name: 'Flat' })).toBeChecked();
  await page.getByText('Globe', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Switch to flat map' })).toBeVisible();
  await expect(page).toHaveURL(/view=-1\.50%2C52\.50/);
});

test('a basemap picked while the map is still loading is the one it shows', async ({ page }) => {
  const STYLE_DELAY_MS = 1500;
  // Holding back the plain style keeps the map loading while the switcher is already usable.
  await page.route(/\/basemap\/\w+\.json$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, STYLE_DELAY_MS));
    await route.fallback();
  });
  await page.goto('/');
  const satelliteTile = page.waitForRequest(/\/basemap\/satellite\//);
  await page.getByRole('button', { name: /Change basemap/ }).click();
  await page.getByRole('button', { name: 'Satellite', exact: true }).click();
  await expect(page).toHaveURL(/base=satellite/);
  await satelliteTile;
});

test('the phone Filters sheet holds the theme picker', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'desktop has it in the header too');
  await page.goto('/');
  await page.getByRole('button', { name: /Filters/ }).click();
  await page.getByRole('button', { name: 'Map settings' }).click();
  await page.getByText('Light', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test(
  'the controls hide to leave the map and its credits, and come back',
  { tag: '@mobile' },
  async ({ page }, info) => {
    await page.goto(`/?${BRITAIN_VIEW}`);
    await expect(page.locator('.maplibregl-ctrl-attrib')).toBeVisible();
    if (info.project.name === 'mobile') {
      await page.getByRole('button', { name: /Filters/ }).click();
      await page.getByRole('button', { name: 'Map settings' }).click();
    } else {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
    }
    const hideControls = page.getByRole('switch', { name: 'Hide controls' });
    await hideControls.click();
    const showControls = page.getByRole('button', { name: 'Show controls' });
    await expect(showControls).toBeVisible();
    await expect(page.locator('.maplibregl-ctrl-attrib')).toBeVisible();
    await expect(page.getByRole('searchbox')).toBeHidden();
    await expect(hideControls).toBeHidden();
    await expect(showControls).toHaveCSS('opacity', '0');

    await showControls.click();
    await expect(hideControls).toBeVisible();
    await expect(hideControls).not.toBeChecked();
    await expect(showControls).toBeHidden();

    // The map has the focus now, so its keys work.
    await page.keyboard.press('h');
    await expect(hideControls).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(hideControls).toBeVisible();
  },
);

test('full screen follows the switch and the browser', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const fullScreen = page.getByRole('switch', { name: 'Full screen' });
  // The browser's fullscreen is only followed once the map is in.
  await expect(page.locator('.maplibregl-ctrl-attrib')).toBeVisible();
  await fullScreen.click();
  await expect(fullScreen).toBeChecked();
  await page.evaluate(() => document.exitFullscreen());
  await expect(fullScreen).not.toBeChecked();
});
