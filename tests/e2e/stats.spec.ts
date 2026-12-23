/** The Stats tab: how well recorded a cell is, and its records by year and month. */
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW } from './map';

const CELL = `/?${BRITAIN_VIEW}&hex=-1.5000,52.5000&panel=hex`;
const ROBIN = '2492462';

test('a picked cell shows how well recorded it is, and its records over time', { tag: '@mobile' }, async ({ page }) => {
  await page.goto(CELL);
  await page.getByRole('tab', { name: 'Stats' }).click();
  const panel = page.getByRole('tabpanel', { name: 'Stats' });
  await expect(panel.getByText('Well recorded', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText('240 species found so far. A few more are likely.')).toBeVisible();
  await expect(panel.getByText(/For the cell you picked/)).toBeVisible();

  await expect(panel.getByRole('heading', { name: /^Nearby|^Not recorded since|^Rare|^New here/ })).toHaveCount(0);
  await panel.getByRole('region', { name: 'Records over time' }).scrollIntoViewIfNeeded();
  await expect(panel.getByText('Records by month')).toBeVisible();
  const birds = panel.getByRole('row', { name: /Birds 120 Well/ });
  await birds.scrollIntoViewIfNeeded();
  await expect(birds).toBeVisible();
});

test('a cell finer than the maps is rated by the hexagon around it, which Analyse then opens', async ({ page }) => {
  await page.goto('/?view=-0.12,51.50,8.0&hex=-0.1200,51.5000,8&panel=hex');
  await page.getByRole('tab', { name: 'Stats' }).click();
  const panel = page.getByRole('tabpanel', { name: 'Stats' });
  await expect(panel.getByText(/For the 16 km hexagon dashed on the map/)).toBeVisible();
  await expect(panel.getByText('240 species found so far. A few more are likely.')).toBeVisible();
  await panel.getByRole('button', { name: 'See it in Analyse' }).click();
  await expect(page).toHaveURL(/rh=-0\.\d+%2C51\.\d+%2C6/);
});

test('one group is rated by itself, and a species has no rating', async ({ page }) => {
  await page.goto(`${CELL}&taxon=212`);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(page.getByRole('heading', { name: 'How well recorded Birds are here' })).toBeVisible();
  await expect(page.getByText('120 species found so far. A few more are likely.')).toBeVisible();

  await page.goto(`${CELL}&taxon=${ROBIN}`);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(page.getByRole('region', { name: 'Records over time' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^How well recorded/ })).toHaveCount(0);
});

test('without its maps the scale offers to try again, and the charts still load', async ({ page }) => {
  await page.route('**/richness/**', (route) => route.abort());
  await page.goto(CELL);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(page.getByText('The recording scale could not be loaded.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Records over time' })).toBeVisible();
  await page.unroute('**/richness/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('240 species found so far. A few more are likely.')).toBeVisible();
});

test('Near me has the charts, without the scale', async ({ page }) => {
  await page.goto('/near/?at=51.507,-0.128&tab=stats');
  const panel = page.getByRole('tabpanel', { name: 'Stats' });
  await expect(panel.getByRole('region', { name: 'Records over time' })).toBeVisible();
  await expect(panel.getByRole('heading', { name: /^How well recorded/ })).toHaveCount(0);
});

test('the Stats tab has no accessibility violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(CELL);
  await page.getByRole('tab', { name: 'Stats' }).click();
  const birds = page.getByRole('row', { name: /Birds 120 Well/ });
  await page.getByRole('region', { name: 'Records over time' }).scrollIntoViewIfNeeded();
  await expect(page.getByText('Records by month')).toBeVisible();
  await birds.scrollIntoViewIfNeeded();
  // Observable Plot labels its charts' groups, which have no role to carry a label; the data table says the same.
  await expectNoViolations(page, '#results-panel-stats', ['aria-prohibited-attr']);
});
