/** Analyse's Richness tab, on a few made-up hexagons: its groups, its two colourings and a picked hexagon. */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW } from './map';

const RICHNESS = `/?analyse=1&atab=richness&${BRITAIN_VIEW}`;
const HEXAGON = `${RICHNESS}&rh=-1.5000,52.5000,5`;

const legendOf = (page: Page) => page.getByTestId('richness-legend');
const panelOf = (page: Page) => page.getByRole('tabpanel', { name: 'Richness' });

/** Clicks the middle of the map until a hexagon there is picked. */
async function pickMiddle(page: Page) {
  await expect(async () => {
    await page.locator('.maplibregl-canvas').click();
    await expect(page).toHaveURL(/rh=/, { timeout: 500 });
  }).toPass();
}

test('maps how well recorded any group is, and what was found in a hexagon', async ({ page }) => {
  await page.goto(`/?analyse=1&${BRITAIN_VIEW}`);
  await page.getByRole('tab', { name: 'Richness' }).click();
  await expect(page).toHaveURL(/atab=richness/);
  await expect(page.getByRole('heading', { name: 'All life' })).toBeVisible();
  await expect(legendOf(page)).toContainText('All life, 30 km hexagons');

  const panel = panelOf(page);
  await panel.getByRole('searchbox', { name: 'Search species groups' }).fill('bird');
  await panel.getByRole('button', { name: /^Birds/ }).click();
  await expect(page).toHaveURL(/rg=Aves\.class\./);
  await expect(page.getByRole('heading', { name: 'Birds' })).toBeVisible();

  await pickMiddle(page);
  await expect(panel.getByText('120 species found so far. A few more are likely.')).toBeVisible();
  await expect(page.getByTestId('map').getByText('120 species found')).toBeVisible();

  await panel.getByRole('button', { name: 'All life' }).click();
  await expect(panel.getByText('240 species found so far. A few more are likely.')).toBeVisible();
  await expect(page).not.toHaveURL(/rg=/);

  await page.locator('.maplibregl-canvas').press('Escape');
  await expect(page).not.toHaveURL(/rh=/);
  await expect(panel.getByRole('list', { name: 'Species groups' })).toBeVisible();
});

test('maps hexagons at the grid’s northern end', async ({ page }) => {
  await page.goto('/?analyse=1&atab=richness&view=0.00,85.00,1.0');
  await expect(legendOf(page)).toContainText('Well recorded');
  await pickMiddle(page);
  await expect(panelOf(page).getByText('240 species found so far. A few more are likely.')).toBeVisible();
});

test('colours the map by species with no numbers', async ({ page }) => {
  await page.goto(RICHNESS);
  await expect(legendOf(page)).toContainText('Not well recorded');
  await expect(page.locator('.maplibregl-ctrl-attrib-inner')).toContainText('GBIF.org');
  await panelOf(page).getByText('Species', { exact: true }).click();
  await expect(page).toHaveURL(/rc=species/);
  await expect(legendOf(page)).toContainText('Smaller is less well recorded');
  await expect(legendOf(page)).toContainText('Fewer');
});

test('changes the size of the hexagons', async ({ page }) => {
  await page.goto(RICHNESS);
  await expect(legendOf(page)).toContainText('All life, 30 km hexagons');
  const sizes = panelOf(page).getByRole('group', { name: 'Hexagon size' });
  await sizes.getByText('L', { exact: true }).click();
  await expect(page).toHaveURL(/rs=3/);
  await expect(legendOf(page)).toContainText('All life, 120 km hexagons');
  await sizes.getByText('XS', { exact: true }).click();
  await expect(legendOf(page)).toContainText('All life, 15 km hexagons');
  await sizes.getByText('Auto', { exact: true }).click();
  await expect(page).not.toHaveURL(/rs=/);
  await expect(legendOf(page)).toContainText('All life, 30 km hexagons');
});

test('says to zoom in for hexagons too small to draw', async ({ page }) => {
  await page.goto('/?analyse=1&atab=richness&rs=6&view=-1.50,52.50,3.5');
  await expect(legendOf(page)).toContainText('All life, 61 km hexagons');
  await expect(legendOf(page)).toContainText('Zoom in for extra small hexagons');
});

test('each tab keeps its own picks', async ({ page }) => {
  await page.goto(HEXAGON);
  await page.getByRole('tab', { name: 'Time series' }).click();
  await expect(page).not.toHaveURL(/rh=|atab=/);
  await expect(page.getByRole('list', { name: 'Species' })).toBeVisible();
  await page.getByRole('tab', { name: 'Richness' }).click();
  await expect(page).toHaveURL(/rh=-1\.5%2C52\.5%2C5/);
  await page.getByRole('button', { name: 'Change species group' }).click();
  await expect(panelOf(page).getByRole('list', { name: 'Species groups' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the hexagon' }).click();
  await expect(panelOf(page).getByText(/^All life in this hexagon/)).toBeVisible();
});

test('on a phone, a tap opens the hexagon in the sheet', { tag: '@mobile' }, async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phones only');
  await page.goto(RICHNESS);
  const panel = panelOf(page);
  await panel.getByRole('button', { name: /^Birds/ }).tap();
  await expect(panel).toBeHidden();
  await pickMiddle(page);
  await expect(panel.getByText('120 species found so far. A few more are likely.')).toBeVisible();
});

test('the Stats tab opens its hexagon in Analyse', async ({ page }) => {
  await page.goto(`/?${BRITAIN_VIEW}&hex=-1.5000,52.5000&panel=hex`);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await page.getByRole('button', { name: 'See it in Analyse' }).click();
  await expect(page).toHaveURL(/analyse=1.*atab=richness|atab=richness.*analyse=1/);
  await expect(panelOf(page).getByText('240 species found so far. A few more are likely.')).toBeVisible();
});

test('the keyboard focus stays in the tab when the control pressed goes', async ({ page }) => {
  await page.goto(`/?${BRITAIN_VIEW}&hex=-1.5000,52.5000&panel=hex`);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await page.getByRole('button', { name: 'See it in Analyse' }).press('Enter');
  const panel = panelOf(page);
  await expect(panel).toBeFocused();

  await panel.getByRole('button', { name: 'Birds' }).press('Enter');
  await expect(panel.getByText(/^Birds in this hexagon/)).toBeVisible();
  await expect(panel).toBeFocused();

  await page.getByRole('button', { name: 'Change species group' }).press('Enter');
  await panel
    .getByRole('list', { name: 'Species groups' })
    .getByRole('button', { name: /^Beetles/ })
    .press('Enter');
  await expect(panel.getByText(/^Beetles in this hexagon/)).toBeVisible();
  await expect(panel).toBeFocused();
});

test('on a small phone, a hexagon opens at its details, past the settings', { tag: '@mobile' }, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(HEXAGON);
  const summary = panelOf(page).getByText('240 species found so far. A few more are likely.');
  await expect(summary).toBeInViewport({ ratio: 1 });
  await expect(panelOf(page).getByText('Colour by')).not.toBeInViewport();
});

test('says so when the maps can’t be loaded, and tries again', async ({ page }) => {
  await page.route('**/richness/index.json', (route) => route.abort());
  await page.goto(RICHNESS);
  await expect(panelOf(page).getByText('The species groups could not be loaded.')).toBeVisible();
  await expect(legendOf(page)).toContainText('These hexagons could not be loaded');
  await page.unroute('**/richness/index.json');
  await legendOf(page).getByRole('button', { name: 'Try again' }).click();
  await expect(panelOf(page).getByRole('list', { name: 'Species groups' })).toBeVisible();
  await expect(legendOf(page)).toContainText('Well recorded');
});

test('maps and picks hexagons on the flat map, on either side of the antimeridian', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('map-shape', 'flat'));
  await page.goto('/?analyse=1&atab=richness&view=179.90,52.50,5.0');
  await expect(legendOf(page)).toContainText('Well recorded');
  await pickMiddle(page);
  await expect(panelOf(page).getByText('240 species found so far. A few more are likely.')).toBeVisible();

  const { x, y, width, height } = (await page.locator('.maplibregl-canvas').boundingBox())!;
  const PAST_ANTIMERIDIAN_PX = 40;
  await page.mouse.click(x + width / 2 + PAST_ANTIMERIDIAN_PX, y + height / 2);
  await expect(page).toHaveURL(/rh=-17\d/);
});
