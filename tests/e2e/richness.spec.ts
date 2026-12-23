/** The richness map, on a few made-up hexes: its groups, its two measures and its accessibility. */
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const PAGE = '/prototype/richness/';

test('maps the species of any group', { tag: '@mobile' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(PAGE);
  await expect(page.getByRole('heading', { level: 1, name: 'Species richness' })).toBeVisible();
  const group = page.getByTestId('richness-group');
  await expect(group).toContainText('All life');
  await expect(page.getByRole('img', { name: /^Estimated species per hexagon/ })).toBeVisible();

  const box = page.getByRole('combobox', { name: 'Species group' });
  await box.click();
  await expect(page.getByRole('option', { name: /^Beetles/ })).toBeVisible();
  await box.fill('bird');
  await page.getByRole('option', { name: /^Birds/ }).click();
  await expect(group).toContainText('Aves, class');

  await expect(async () => {
    await page.locator('.maplibregl-canvas').click();
    await expect(page.getByTestId('richness-tip')).toContainText('About 150 species likely', { timeout: 500 });
  }).toPass();
  await expectNoViolations(page);

  await page.getByText('Coverage', { exact: true }).click();
  await expect(page.getByRole('img', { name: /^Share of records/ })).toBeVisible();
});

test('says so when the maps can’t be loaded', async ({ page }) => {
  await page.route('**/richness/index.json', (route) => route.abort());
  await page.goto(PAGE);
  await expect(page.getByText('The richness maps couldn’t be loaded.')).toBeVisible();
});
