import type { Locator } from '@playwright/test';
import { expect, test, openSiteMenu } from './fixtures';

test('tree loads the baked levels and zooms via the keyboard-accessible list', async ({ page }) => {
  await page.goto('/tree');
  const animals = page.getByRole('button', { name: /^Animals Animalia/ });
  await expect(animals).toBeVisible();
  await animals.click();
  await expect(page).toHaveURL(/focus=1(&|$)/);
  await expect(page).not.toHaveURL(/taxon=/);
  await expect(page.getByRole('heading', { level: 2, name: 'Animals', exact: true })).toBeVisible();
});

test('deep links lazy-load levels below order', async ({ page }) => {
  await page.goto('/tree?focus=729');
  await expect(page.getByRole('heading', { level: 2, name: 'Perching Birds', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Corvidae/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'About this order' })).toHaveAttribute('href', '/?panel=about&taxon=729');
});

test('layout and metric live in the URL', async ({ page }) => {
  await page.goto('/tree');
  await page.getByRole('button', { name: /^Layout:/ }).click();
  await page.getByText('Blocks', { exact: true }).click();
  await expect(page).toHaveURL(/layout=blocks/);
  await page.getByRole('button', { name: /^Size by:/ }).click();
  await page.getByRole('menuitemradio', { name: 'Species', exact: true }).click();
  await expect(page).toHaveURL(/metric=species/);
  await page.reload();
  await expect(page.getByRole('group', { name: /^Blocks of/ })).toHaveAttribute('aria-label', /sized by species/);

  // A layout the tree no longer has opens on the default.
  await page.goto('/tree?focus=729&layout=icicle');
  await expect(page.getByRole('img', { name: /^Sunburst of Perching Birds/ })).toBeVisible();
});

test('a phone always has Blocks, whatever layout a link asks for', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'desktop has both layouts');
  await page.goto('/tree?layout=sunburst');
  const chart = page.getByRole('group', { name: /^Blocks of/ });
  await expect(chart).toBeVisible();
  await expect(page.getByRole('button', { name: /^Layout:/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Details' }).click();
  await page.getByRole('button', { name: /^Size by:/ }).click();
  await page.getByRole('menuitemradio', { name: 'Species', exact: true }).click();
  await expect(chart).toHaveAttribute('aria-label', /sized by species/);
});

test('on a phone, the bar opens the sheet, which Back leaves as it was', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'the sheet is for phones');
  await page.goto('/tree');
  const bar = page.locator('.tree-bar');
  await expect(bar).toContainText('Life');
  const toggle = bar.getByRole('button', { name: 'Details' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  // A block opens its group, and the bar follows.
  await page
    .getByRole('group', { name: /^Blocks of Life/ })
    .getByRole('button', { name: /^Animals, / })
    .click({ position: { x: 20, y: 20 } });
  await expect(page).toHaveURL(/focus=1(&|$)/);
  await expect(bar).toContainText('Animals');

  // The bar opens and closes the sheet right up to its edges.
  const { width, height } = (await bar.boundingBox())!;
  await bar.click({ position: { x: width - 3, y: height / 2 } });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await bar.click({ position: { x: 3, y: 3 } });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.press('Enter');
  const details = page.getByRole('region', { name: 'Details' });
  await expect(details.getByRole('link', { name: 'About this kingdom' })).toBeVisible();
  const resize = details.getByRole('button', { name: /^Resize panel/ });
  await resize.press('ArrowUp');
  await expect(resize).toHaveAccessibleName(/full height/);
  await expect(details.getByRole('term').filter({ hasText: 'Records' })).toBeVisible();

  // Opening a group, then going back, both keep the sheet's height.
  await details.locator('li button').first().click();
  await expect(bar).not.toContainText('Animals');
  await expect(resize).toHaveAccessibleName(/full height/);
  await page.goBack();
  await expect(bar).toContainText('Animals');
  await expect(resize).toHaveAccessibleName(/full height/);
});

test('on a phone, tapping a species opens its details', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'the sheet is for phones');
  await page.goto('/tree?focus=2482468');
  const toggle = page.locator('.tree-bar').getByRole('button', { name: 'Details' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page
    .getByRole('group', { name: /^Blocks of/ })
    .getByRole('button', { name: /^Northern Raven, / })
    .click();
  await expect(page.locator('.tree-bar')).toContainText('Northern Raven');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
});

/** Playwright can't emulate an installed app, so this applies the page's own styles for one. */
function applyInstalledStyles() {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule && rule.conditionText.includes('display-mode')) rule.media.mediaText = 'all';
  }
}

test('installed on a phone, one tap leaves the tree', { tag: '@mobile' }, async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'the way out is on phones');
  await page.goto('/?panel=about&taxon=2490719');
  await page.getByRole('navigation', { name: 'Classification' }).getByRole('link').first().click();
  await expect(page.locator('.tree-bar')).toBeVisible();
  const wayOut = page.getByRole('link', { name: 'Leave the Tree of Life' });
  await expect(wayOut).toHaveCount(0);

  await page.evaluate(applyInstalledStyles);
  await expect(wayOut).toBeVisible();
  // Moving within the tree adds steps to the history, which the way out skips.
  await page.getByRole('navigation', { name: 'Tree position' }).getByRole('button', { name: 'Life' }).click();
  await expect(page.locator('.tree-bar')).toContainText('Life');
  await wayOut.click();
  await expect(page).toHaveURL(/panel=about&taxon=2490719/);
});

test(
  'on a phone, a search moves the chart, the list and the bar together',
  { tag: '@mobile' },
  async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'the bar is for phones');
    await page.goto('/tree?focus=729');
    const bar = page.locator('.tree-bar');
    await expect(bar).toContainText('Perching Birds');
    const box = page.getByRole('combobox', { name: 'Search species, places or pages' });
    await box.fill('corvidae');
    const option = page.getByRole('option', { name: /Corvidae/i }).first();
    await expect(option).toBeVisible();
    await box.press('Enter');
    await expect(page).toHaveURL(/focus=5235/);
    await expect(bar).toContainText('Crows');
    await expect(page.getByRole('group', { name: /^Blocks of Crows/ })).toBeVisible();
    // The folded path opens out to every level.
    await page.getByRole('button', { name: 'Show the levels between' }).click();
    await page.getByRole('navigation', { name: 'Tree position' }).getByRole('button', { name: 'Animals' }).click();
    await expect(bar).toContainText('Animals');
  },
);

test('the hidden map waits until the map is shown', async ({ page }) => {
  const mapLibreRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('maplibre-gl')) mapLibreRequests.push(request.url());
  });
  await page.goto('/tree');
  await expect(page.getByRole('button', { name: /^Animals Animalia/ })).toBeVisible();
  expect(mapLibreRequests).toEqual([]);
  await openSiteMenu(page);
  await page.getByRole('navigation', { name: 'Taxonomap' }).getByRole('link', { name: 'Map', exact: true }).click();
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
});

test('the groups list searches by common or scientific name', async ({ page }) => {
  await page.goto('/tree?focus=729');
  const details = page.getByRole('complementary', { name: 'Details' });
  const search = details.getByRole('searchbox', { name: 'Search families' });
  await expect(details.getByRole('button', { name: /Corvidae/ })).toBeVisible();
  await search.fill('thrush');
  await expect(details.getByRole('button', { name: /Turdidae/ })).toBeVisible();
  await expect(details.getByRole('button', { name: /Corvidae/ })).toHaveCount(0);
  await search.fill('corvid');
  await expect(details.getByRole('button', { name: /Corvidae/ })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');
  await expect(details.getByRole('button', { name: /Turdidae/ })).toBeVisible();
  await search.fill('zzzz');
  await details.getByRole('button', { name: 'Clear filter' }).click();
  await expect(details.getByRole('button', { name: /Turdidae/ })).toBeVisible();
});

test('a block and its row light each other, and pressing the block opens its group', async ({ page }) => {
  await page.goto('/tree?focus=729&layout=blocks');
  const chart = page.getByRole('group', { name: /^Blocks of Perching Birds/ });
  const block = chart.getByRole('button', { name: /^Crows, / });
  const row = page.getByRole('complementary', { name: 'Details' }).getByRole('button', { name: /Corvidae/ });
  await block.hover();
  await expect(row).toHaveClass(/lit/);
  await row.hover();
  await expect(block).toHaveClass(/lit/);
  await block.click();
  await expect(page).toHaveURL(/focus=5235/);
  await expect(page.getByRole('heading', { level: 2, name: 'Crows', exact: true })).toBeVisible();
});

test('Esc, the back button and the path all go up the tree', async ({ page }) => {
  await page.goto('/tree?focus=729');
  const heading = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });
  await expect(heading('Perching Birds')).toBeVisible();

  // Esc first closes what is open, and leaves the level alone while typing.
  await page.getByRole('button', { name: /^Layout:/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Rings out from the centre')).toBeHidden();
  await page.getByRole('searchbox', { name: 'Search families' }).press('Escape');
  await expect(page).toHaveURL(/focus=729/);

  await heading('Perching Birds').click();
  await page.keyboard.press('Escape');
  await expect(heading('Birds')).toBeVisible();
  const path = page.getByRole('navigation', { name: 'Tree position' });
  await path.getByRole('button', { name: 'Animals' }).click();
  await expect(heading('Animals')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the kingdom level' }).click();
  await expect(page).not.toHaveURL(/focus=/);
  await expect(page.getByRole('heading', { level: 1, name: 'Tree of Life' })).toBeVisible();
});

test('Esc while a group is still loading stays on the level it was opened from', async ({ page }) => {
  await page.goto('/tree?focus=729&layout=blocks');
  const heading = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });
  await expect(heading('Perching Birds')).toBeVisible();
  // Held until the page closes, so the family never finishes opening.
  await page.route(/\/v1\/species\/5235\/children/, () => undefined);
  await page.getByRole('button', { name: /^Crows, / }).click();
  await expect(heading('Crows')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(heading('Perching Birds')).toBeVisible();
  await expect(page).toHaveURL(/focus=729/);
});

/** Waits for a shape to keep one outline over several looks. */
async function stopsMoving(shape: Locator) {
  const LOOKS = 3;
  const outlines: (string | null)[] = [];
  await expect
    .poll(async () => {
      outlines.push(await shape.getAttribute('d'));
      return outlines.length >= LOOKS && new Set(outlines.slice(-LOOKS)).size === 1;
    })
    .toBe(true);
}

test('the desktop opens on the sunburst, which names a hovered slice, lights its row and zooms both ways', async ({
  page,
}) => {
  await page.goto('/tree?focus=729');
  const chartOf = (name: string) => page.getByRole('img', { name: new RegExp(`^Sunburst of ${name}`) });
  const chart = chartOf('Perching Birds');
  await expect(chart).toBeVisible();
  const row = page.getByRole('complementary', { name: 'Details' }).getByRole('button', { name: /Corvidae/ });
  // The slices tween to the open group over most of a second: a click on one still moving can pick its neighbour.
  const slice = chart.locator('path.tree-shape').first();
  await stopsMoving(slice);
  const middle = await slice.evaluate((path: SVGPathElement) => {
    // A point on the slice, as the middle of its box may be off it.
    const box = path.getBoundingClientRect();
    const steps = Array.from({ length: 19 }, (_unused, index) => (index + 1) / 20);
    for (const across of steps)
      for (const down of steps) {
        const point = { x: box.left + across * box.width, y: box.top + down * box.height };
        if (document.elementFromPoint(point.x, point.y) === path) return point;
      }
    return null;
  });
  await page.mouse.move(middle!.x, middle!.y);
  await expect(chart.getByText(/of records$/)).toBeVisible();
  await expect(page.locator('aside .lit')).toHaveCount(1);
  await page.mouse.click(middle!.x, middle!.y);
  await expect(page).not.toHaveURL(/focus=729/);
  await page
    .getByRole('img', { name: /^Sunburst of/ })
    .locator('circle.cursor-pointer')
    .click({ force: true });
  await expect(page).toHaveURL(/focus=729/);

  // Without motion the zoom is a jump.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await row.click();
  await expect(chartOf('Crows')).toBeVisible();
});

test('levels that fail to load say so, and a tree that fails altogether offers to try again', async ({ page }) => {
  await page.goto('/tree?focus=729');
  await expect(page.getByRole('button', { name: /Corvidae/ })).toBeVisible();
  await page.route(/\/v1\/species\//, (route) => route.fulfill({ status: 500, body: '' }));
  await page.route(/\/v1\/occurrence\//, (route) => route.fulfill({ status: 500, body: '' }));
  await page
    .getByRole('button', { name: /Corvidae/ })
    .first()
    .click();
  await expect(page.getByText('Some levels could not be loaded. Try again in a moment.')).toBeVisible();

  await page.route('**/data/tree.json', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/tree');
  await expect(page.getByText(/The tree data could not be loaded|GBIF is busy|Something went wrong/)).toBeVisible();
  await page.unrouteAll();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: /^Animals Animalia/ })).toBeVisible();
});

test('a link to a group GBIF does not know opens at the top, saying a level failed', async ({ page }) => {
  await page.goto('/tree?focus=99999999');
  await expect(page.getByRole('button', { name: /^Animals Animalia/ })).toBeVisible();
  await expect(page.getByText('Some levels could not be loaded. Try again in a moment.')).toBeVisible();
});

test('a group GBIF places outside the tree opens the tree at the top', async ({ page }) => {
  await page.route('**/v1/species/424242/parents', (route) => route.fulfill({ json: [] }));
  await page.goto('/tree?focus=424242');
  await expect(page.getByRole('button', { name: /^Animals Animalia/ })).toBeVisible();
});

test('the header search moves the tree to a group, and a selected group without a photo still shows', async ({
  page,
  context,
}) => {
  // Perching Birds' iNaturalist taxon, remembered from before; iNaturalist then fails, so it has no photo.
  await context.addInitScript(() => localStorage.setItem('inat-ids-v4', JSON.stringify([[729, 7251]])));
  await page.route(/\/inat\/v2\/taxa/, (route) => route.fulfill({ status: 400, body: '' }));
  await page.goto('/tree');
  const box = page.getByRole('combobox', { name: 'Search species, places or pages' });
  await box.fill('corvidae');
  await page
    .getByRole('option', { name: /Corvidae/i })
    .first()
    .hover();
  await page.getByRole('button', { name: 'Tree of Life', exact: true }).click();
  await expect(page).toHaveURL(/focus=5235/);
  await page.goto('/tree?focus=729');
  await expect(page.getByRole('complementary', { name: 'Details' })).toContainText('Perching Birds');
});
