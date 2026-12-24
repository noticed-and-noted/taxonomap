/** The species lists of a hexagon picked in Analyse's Richness tab. */
import type { Locator, Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { answer, predicateParams, type PredicatePart } from './fake/world';
import { expect, test } from './fixtures';
import { BRITAIN_VIEW } from './map';

const HEXAGON = `/?analyse=1&atab=richness&${BRITAIN_VIEW}&rh=-1.5000,52.5000,5`;
const BIRDS = 'rg=Aves.class.Animalia';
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

/** A species' count, as GraphQL sends it. */
interface SpeciesBucket {
  key: string;
  count: number;
}

/** A GraphQL answer to several searches, one under each alias (`search_0`, with its filter in `predicate_0`). */
interface SearchesAnswer {
  data: Record<string, { facet: { speciesKey?: SpeciesBucket[] } }>;
}

/** The filters of a GraphQL request's searches, as REST parameters, by the alias of each search. */
function searchesOf(url: URL): Map<string, URLSearchParams> {
  const variables = JSON.parse(url.searchParams.get('variables')!) as Record<string, PredicatePart>;
  return new Map(
    Object.entries(variables).map(([name, predicate]) => [
      name.replace('predicate', 'search'),
      predicateParams(predicate),
    ]),
  );
}

/** Whether a URL is a request for the lists' species counts. */
const isSpeciesCounts = (url: URL) =>
  url.pathname === '/graphql' && /^query Facets\(\$predicate_0.*speciesKey/.test(url.searchParams.get('query')!);

/** Changes the fake world's species counts: `change` is given each search's filters and its species. */
async function changeSpecies(
  page: Page,
  change: (params: URLSearchParams, species: SpeciesBucket[]) => SpeciesBucket[],
) {
  await page.route(isSpeciesCounts, async (route) => {
    const url = new URL(route.request().url());
    const body = JSON.parse(String(answer(url)!.body)) as SearchesAnswer;
    for (const [alias, params] of searchesOf(url)) {
      const { facet } = body.data[alias]!;
      if (facet.speciesKey) facet.speciesKey = change(params, facet.speciesKey);
    }
    await route.fulfill({ json: body });
  });
}

/** The fake world holds the same species everywhere and in every year; this takes some away. */
function varySpecies(page: Page) {
  return changeSpecies(page, (params, species) => {
    const hidden = speciesToHide(params);
    return species.filter(({ key }) => !hidden.includes(key));
  });
}

/** A section's list, scrolled to by its heading and then its rows, as each loads only once it shows. */
async function listUnder(panel: Locator, name: string | RegExp): Promise<Locator> {
  await panel.getByRole('heading', { name }).scrollIntoViewIfNeeded();
  const list = panel.getByRole('list', { name });
  await list.scrollIntoViewIfNeeded();
  return list;
}

const panelOf = (page: Page) => page.getByRole('tabpanel', { name: 'Richness' });

/** Scrolls past the hexagon's ratings to where the lists go, as nothing of theirs is on the page until it shows. */
async function scrollToLists(panel: Locator) {
  // A short panel scrolls as a whole and a tall one its details alone, so every box around the table goes to its end.
  await panel.getByRole('table').evaluate((table) => {
    for (let box = table.parentElement; box?.role !== 'tabpanel'; box = box!.parentElement) {
      box!.scrollTo({ top: Number.MAX_SAFE_INTEGER });
    }
  });
}

test('a picked hexagon lists the species worth looking at', { tag: '@mobile' }, async ({ page }) => {
  await varySpecies(page);
  await page.goto(HEXAGON);
  const panel = panelOf(page);

  await scrollToLists(panel);
  const nearby = await listUnder(panel, 'Nearby, not recorded here');
  await expect(nearby.getByRole('link')).toHaveCount(1);
  await expect(nearby.getByRole('link', { name: /Red Fox/ })).toBeVisible();

  const unseen = await listUnder(panel, /^Not recorded since/);
  await expect(unseen.getByRole('link', { name: /Pedunculate Oak.*last in 2025/ })).toBeVisible();

  const rare = await listUnder(panel, 'Rare species');
  await expect(rare.getByRole('link', { name: /Song Thrush.*Vulnerable/ })).toBeVisible();

  const fresh = await listUnder(panel, /^New here since/);
  await expect(fresh.getByRole('link', { name: /European Robin.*first in 1900/ })).toBeVisible();
});

/** How many species the long list holds: more than one page of rows. */
const LONG_LIST = 45;
const FIRST_MADE_UP_KEY = 900_000_001;

/** Adds enough species to the hexagons around the picked one for a list that scrolls. */
function addSpeciesNearby(page: Page) {
  const madeUp = Array.from({ length: LONG_LIST }, (_unused, index) => ({
    key: String(FIRST_MADE_UP_KEY + index),
    count: 1000 - index,
  }));
  return changeSpecies(page, (params, species) =>
    params.getAll('geometry').length > 1 ? [...species, ...madeUp] : species,
  );
}

test('a long list scrolls in its own box, adding rows without growing', { tag: '@mobile' }, async ({ page }) => {
  await addSpeciesNearby(page);
  await page.goto(HEXAGON);
  const panel = panelOf(page);
  await scrollToLists(panel);
  const nearby = await listUnder(panel, 'Nearby, not recorded here');
  await expect(nearby.getByRole('listitem')).toHaveCount(20);
  const box = nearby.locator('xpath=ancestor::div[contains(@class, "overflow-y-auto")][1]');
  const height = (await box.boundingBox())!.height;
  expect(height).toBeLessThan(230);

  await box.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
  await expect(nearby.getByRole('listitem')).toHaveCount(40);
  await box.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
  await expect(nearby.getByRole('listitem')).toHaveCount(LONG_LIST);
  await expect(panel.getByRole('button', { name: /^Show \d+ more/ })).toHaveCount(0);
  expect((await box.boundingBox())!.height).toBe(height);
});

test('the lists hold only the group mapped', async ({ page }) => {
  await varySpecies(page);
  const asked = page.waitForRequest((request) => isSpeciesCounts(new URL(request.url())));
  await page.goto(`${HEXAGON}&${BIRDS}`);
  const panel = panelOf(page);
  await scrollToLists(panel);
  // The end of the panel can be past the first list, which loads only once it shows.
  await panel.getByRole('heading', { name: 'Nearby, not recorded here' }).scrollIntoViewIfNeeded();
  const searches = searchesOf(new URL((await asked).url()));
  expect([...searches.values()].map((params) => params.getAll('taxonKey'))).toEqual([['212'], ['212']]);
  // As the maps do, they leave out records of a species looked for and not found.
  expect([...searches.values()].map((params) => params.getAll('occurrenceStatus'))).toEqual([['PRESENT'], ['PRESENT']]);
  // The only species missing here is a fox.
  await expect(panel.getByText(/^Every species recorded often in the hexagons around/)).toBeVisible();
});

test('says so when GBIF has no such group', async ({ page }) => {
  await page.route('**/v1/species/suggest?*', (route) => route.fulfill({ json: [] }));
  await page.goto(`${HEXAGON}&${BIRDS}`);
  await scrollToLists(panelOf(page));
  await expect(panelOf(page).getByText('GBIF’s search has no group called Birds')).toBeVisible();
});

test('picking a year moves both lists that count from it', async ({ page }) => {
  await varySpecies(page);
  await page.goto(HEXAGON);
  const panel = panelOf(page);
  const year = new Date().getFullYear() - 20;
  await scrollToLists(panel);
  await panel.getByRole('button', { name: 'Year to count from' }).first().click();
  await page.getByRole('menuitemradio', { name: String(year) }).click();
  await expect(panel.getByRole('heading', { name: `Not recorded since ${year}` })).toBeVisible();
  await expect(panel.getByRole('heading', { name: `New here since ${year}` })).toBeAttached();
});

test('the lists have no accessibility violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await varySpecies(page);
  await page.goto(HEXAGON);
  await scrollToLists(panelOf(page));
  const rare = await listUnder(panelOf(page), 'Rare species');
  await expect(rare.getByRole('link', { name: /Song Thrush.*Vulnerable/ })).toBeVisible();
  await expectNoViolations(page, '#analyse-panel-richness');
});
