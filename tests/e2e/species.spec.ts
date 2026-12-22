/** Species links: a pre-rendered species has its own address on the map, and every other link leads to its About. */
import { expect, test } from './fixtures';

// The fake world pre-renders one species: the blackbird.
const BLACKBIRD = 2490719;
const BLACKBIRD_ADDRESS = `/species/${BLACKBIRD}/turdus-merula/`;
const ROBIN = 2492462;

test.describe('without JavaScript, as share cards and some crawlers read it', () => {
  test.use({ javaScriptEnabled: false });

  test('a species address has its metadata and everything About says', async ({ page, request }) => {
    await page.goto(BLACKBIRD_ADDRESS);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${BLACKBIRD_ADDRESS}$`));
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      new RegExp(`/og/species/${BLACKBIRD}\\.png$`),
    );
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Common Blackbird (Turdus merula)');

    const about = page.getByRole('complementary', { name: 'About' });
    await expect(about.getByRole('heading', { level: 2, name: 'Common Blackbird' })).toBeVisible();
    for (const section of ['Top countries', 'Top datasets', 'Records by month', 'Common names'])
      await expect(about.getByRole('heading', { name: section })).toHaveCount(1);
    // The song thrush shares the blackbird's genus; with no page of its own, it links to the map's About.
    await expect(about.getByRole('link', { name: /Song Thrush/ })).toHaveAttribute(
      'href',
      '/?panel=about&taxon=2490680',
    );
    const og = await request.get(`/og/species/${BLACKBIRD}.png`);
    expect(og.headers()['content-type']).toContain('image/png');
  });
});

test('a species address opens the map on its About, from the data the page carries', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.goto(BLACKBIRD_ADDRESS);
  const about = page.getByRole('complementary', { name: 'About' });
  await expect(about.getByRole('tab', { name: 'Overview' })).toBeVisible();
  await expect(about.getByRole('heading', { name: 'Common Blackbird' })).toBeVisible();
  // The static copy has given way to the live panel.
  await expect(page.locator('.species-page')).toHaveCount(0);
  await expect(page.getByRole('region', { name: /^Map of occurrence records/ })).toBeVisible();
  expect(asked.filter((url) => url.includes(`/v1/species/${BLACKBIRD}/vernacularNames`))).toEqual([]);

  await about.getByRole('tab', { name: 'Range' }).click();
  await expect(page).toHaveURL(
    (url) => url.pathname === BLACKBIRD_ADDRESS && url.searchParams.get('about') === 'range',
  );
});

test('leaving a species address for another species gives the map’s address, and Back returns', async ({ page }) => {
  await page.goto(BLACKBIRD_ADDRESS);
  const about = page.getByRole('complementary', { name: 'About' });
  await about.getByRole('tab', { name: 'Relatives' }).click();
  await about.getByRole('link', { name: /Song Thrush/ }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/' && url.searchParams.get('taxon') === '2490680');
  await expect(page).toHaveTitle('Taxonomap app');

  await page.goBack();
  await expect(page).toHaveURL((url) => url.pathname === BLACKBIRD_ADDRESS);
  await expect(page).toHaveTitle(/^Common Blackbird/);
  await expect(about.getByRole('heading', { name: 'Common Blackbird' })).toBeVisible();

  await page.getByRole('button', { name: 'Close panel' }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/');
});

test('a species address opens its sheet on a phone', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'the side panel has its own journeys');
  await page.goto(BLACKBIRD_ADDRESS);
  const sheet = page.getByRole('region', { name: 'Common Blackbird' });
  await expect(sheet.getByRole('tab', { name: 'Overview' })).toBeVisible();
  await expect(page).toHaveURL((url) => url.pathname === BLACKBIRD_ADDRESS);
});

// `astro preview` ignores public/_redirects, so here the 404 page answers every link with no pre-rendered page.
for (const { link, path } of [
  { link: 'a species page that is gone', path: `/species/${ROBIN}/erithacus-rubecula/` },
  { link: 'a species link with no name', path: `/species/${ROBIN}` },
  { link: 'a client-rendered species link', path: `/species/view/${ROBIN}` },
]) {
  test(`${link} opens About on the map`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL((url) => url.pathname === '/' && url.searchParams.get('taxon') === String(ROBIN));
    const about = page.getByRole('complementary', { name: 'About' });
    await expect(about.getByRole('heading', { name: 'European Robin' })).toBeVisible();
  });
}

test('unknown routes show the 404 page', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'This page isn’t here' })).toBeVisible();
});
