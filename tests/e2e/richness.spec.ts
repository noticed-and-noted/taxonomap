/** The richness prototype, on its own packed records: the map's estimates, its filters and its accessibility. */
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const PAGE = '/prototype/richness/';

test('estimates bird species live as the filters change', { tag: '@mobile' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(PAGE);
  await expect(page.getByRole('heading', { level: 1, name: 'Bird richness' })).toBeVisible();
  const legend = page.getByRole('img', { name: /^Estimated bird species per hexagon/ });
  await expect(legend).toBeVisible();

  const everyBird = await legend.getAttribute('aria-label');
  await page.getByLabel('Birds').selectOption('Owls');
  await expect(legend).not.toHaveAttribute('aria-label', everyBird!);

  await page.locator('.maplibregl-canvas').click();
  await expect(page.getByTestId('richness-tip')).toContainText(/species likely/);
  await expectNoViolations(page);

  await page.getByText('Coverage', { exact: true }).click();
  await expect(page.getByRole('img', { name: /^Share of records/ })).toBeVisible();
});
