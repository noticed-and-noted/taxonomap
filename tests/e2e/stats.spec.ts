/** The Stats tab: how well recorded a cell is, and the species worth knowing about there. */
import type { Locator, Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { answer } from './fake/world';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW } from './map';

const CELL = `/?${BRITAIN_VIEW}&hex=-1.5000,52.5000&panel=hex`;
const ROBIN = '2492462';
const OAK = '2878688';
const FOX = '5219243';

/** The species missing from each kind of species count, so that the lists have something to compare. */
function speciesToHide(params: URLSearchParams): string[] {
  const thisYear = new Date().getFullYear();
  if (params.get('year')?.startsWith('1000,')) return [ROBIN];
  if (params.get('year')?.endsWith(`,${thisYear}`)) return [OAK];
  return params.getAll('geometry').length === 1 ? [FOX] : [];
}

/** The fake world holds the same species everywhere and in every year; this takes some away. */
async function varySpecies(page: Page) {
  await page.route('**/v1/occurrence/search?*facet=speciesKey*', async (route) => {
    const url = new URL(route.request().url());
    const hidden = speciesToHide(url.searchParams);
    const body = JSON.parse(String(answer(url)!.body)) as { facets: { counts: { name: string }[] }[] };
    for (const facet of body.facets) facet.counts = facet.counts.filter(({ name }) => !hidden.includes(name));
    await route.fulfill({ json: body });
  });
}

/** A section's list, scrolled to by its heading, as the list loads only once the section shows. */
async function listUnder(panel: Locator, name: string | RegExp): Promise<Locator> {
  await panel.getByRole('heading', { name }).scrollIntoViewIfNeeded();
  return panel.getByRole('list', { name });
}

test('a picked cell shows how well recorded it is, and its species lists', { tag: '@mobile' }, async ({ page }) => {
  await varySpecies(page);
  await page.goto(CELL);
  await page.getByRole('tab', { name: 'Stats' }).click();
  const panel = page.getByRole('tabpanel', { name: 'Stats' });
  await expect(panel.getByText('Well recorded', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText('240 species found so far. A few more are likely.')).toBeVisible();
  await expect(panel.getByText(/km hexagon dashed on the map/)).toBeVisible();

  const nearby = await listUnder(panel, 'Nearby, not recorded here');
  await expect(nearby.getByRole('link')).toHaveCount(1);
  await expect(nearby.getByRole('link', { name: /Red Fox/ })).toBeVisible();

  const unseen = await listUnder(panel, /^Not recorded since/);
  await expect(unseen.getByRole('link', { name: /Pedunculate Oak.*last in 2025/ })).toBeVisible();

  const rare = await listUnder(panel, 'Rare species');
  await expect(rare.getByRole('link', { name: /Song Thrush.*Vulnerable/ })).toBeVisible();

  const fresh = await listUnder(panel, /^New here since/);
  await expect(fresh.getByRole('link', { name: /European Robin.*first in 1900/ })).toBeVisible();

  await panel.getByRole('region', { name: 'Records over time' }).scrollIntoViewIfNeeded();
  await expect(panel.getByText('Records by month')).toBeVisible();
  const birds = panel.getByRole('row', { name: /Birds 120 Well/ });
  await birds.scrollIntoViewIfNeeded();
  await expect(birds).toBeVisible();
});

test('picking a year moves both lists that count from it', async ({ page }) => {
  await varySpecies(page);
  await page.goto(CELL);
  await page.getByRole('tab', { name: 'Stats' }).click();
  const panel = page.getByRole('tabpanel', { name: 'Stats' });
  const year = new Date().getFullYear() - 20;
  await panel.getByRole('button', { name: 'Year to count from' }).first().click();
  await page.getByRole('menuitemradio', { name: String(year) }).click();
  await expect(panel.getByRole('heading', { name: `Not recorded since ${year}` })).toBeVisible();
  await expect(panel.getByRole('heading', { name: `New here since ${year}` })).toBeAttached();
});

test('one group is rated by itself, and a species has no rating', async ({ page }) => {
  await page.goto(`${CELL}&taxon=212`);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(page.getByRole('heading', { name: 'How well recorded Birds are here' })).toBeVisible();
  await expect(page.getByText('120 species found so far. A few more are likely.')).toBeVisible();

  await page.goto(`${CELL}&taxon=${ROBIN}`);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(page.getByRole('heading', { name: /Nearby, not recorded here/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^How well recorded/ })).toHaveCount(0);
});

test('without its maps the scale offers to try again, and the lists still load', async ({ page }) => {
  await page.route('**/richness/**', (route) => route.abort());
  await page.goto(CELL);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(page.getByText('The recording scale could not be loaded.')).toBeVisible();
  await expect(page.getByText(/^Every species recorded often in the cells around/)).toBeVisible();
  await page.unroute('**/richness/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('240 species found so far. A few more are likely.')).toBeVisible();
});

test('Near me has the lists, without the scale', async ({ page }) => {
  await page.goto('/near/?at=51.507,-0.128&tab=stats');
  const panel = page.getByRole('tabpanel', { name: 'Stats' });
  await expect(panel.getByRole('heading', { name: /^Not recorded since/ })).toBeVisible();
  await expect(panel.getByRole('heading', { name: /^How well recorded|^Nearby/ })).toHaveCount(0);
});

test('the Stats tab has no accessibility violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await varySpecies(page);
  await page.goto(CELL);
  await page.getByRole('tab', { name: 'Stats' }).click();
  const birds = page.getByRole('row', { name: /Birds 120 Well/ });
  await listUnder(page.getByRole('tabpanel', { name: 'Stats' }), 'Rare species');
  await page.getByRole('region', { name: 'Records over time' }).scrollIntoViewIfNeeded();
  await expect(page.getByText('Records by month')).toBeVisible();
  await birds.scrollIntoViewIfNeeded();
  await expect(page.getByRole('link', { name: /Song Thrush.*Vulnerable/ })).toBeAttached();
  // Observable Plot labels its charts' groups, which have no role to carry a label; the data table says the same.
  await expectNoViolations(page, '#results-panel-stats', ['aria-prohibited-attr']);
});
