/** About: a species' own view in the map's side panel or phone sheet. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const BLACKBIRD = 2490719;
const ABOUT_BLACKBIRD = `/?panel=about&taxon=${BLACKBIRD}`;
/** The stuck tabs sit 1px above their scroller, so rounding never shows a row over them. */
const STUCK_RATIO = 0.95;

test('a link opens About over the species’ records, and its tabs, records and relatives lead on and back', async ({
  page,
}) => {
  await page.goto(ABOUT_BLACKBIRD);
  const panel = page.getByRole('complementary', { name: 'About' });
  await expect(panel.getByRole('heading', { name: 'Common Blackbird' })).toBeVisible();
  await expect(panel.getByText(/First record\s*\d{4}/)).toBeVisible();
  await expect(panel.getByRole('link', { name: 'IUCN Red List: Least concern' })).toHaveAttribute(
    'href',
    `https://www.iucnredlist.org/species/${BLACKBIRD}`,
  );

  await expect(panel.getByRole('navigation', { name: 'Classification' }).getByRole('link').first()).toHaveAttribute(
    'href',
    /\/tree\/\?focus=/,
  );

  await panel.getByRole('tab', { name: 'Range' }).click();
  await expect(page).toHaveURL(/about=range/);
  const country = panel.getByRole('tabpanel').getByRole('button').first();
  await country.click();
  await expect(country).toHaveAttribute('aria-pressed', 'true');
  await country.click();
  await expect(country).toHaveAttribute('aria-pressed', 'false');
  await panel.getByRole('tab', { name: 'Range' }).press('ArrowRight');
  await expect(panel.getByText('Records by month')).toBeVisible();

  await panel.getByRole('button', { name: /^All records \d/ }).click();
  await page.getByRole('button', { name: 'Back to About' }).click();
  await panel.getByRole('tab', { name: 'Relatives' }).click();
  await panel.getByRole('link', { name: /Song Thrush/ }).click();
  await expect(panel.getByRole('heading', { name: 'Song Thrush' })).toBeVisible();
  await panel.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(panel.getByRole('heading', { name: 'Common Blackbird' })).toBeVisible();
  // Opened from a link, so there is nothing behind it but all records.
  await panel.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'All records' })).toBeVisible();
  await expect(page).not.toHaveURL(/taxon=/);
});

/** Gives the blackbird two recordings on iNaturalist, which the fake world otherwise has none of. */
async function addRecordings(page: Page) {
  const inatId = 12716;
  const recording = (id: number) => ({
    id,
    sounds: [
      {
        file_url: `https://sounds.example/${id}.wav`,
        license_code: 'cc-by',
        attribution: `(c) Recordist ${id}, some rights reserved (CC BY)`,
      },
    ],
  });
  await page.addInitScript(
    (matches) => localStorage.setItem('inat-ids-v4', JSON.stringify(matches)),
    [[BLACKBIRD, inatId, 'Common Blackbird']],
  );
  await page.route(/\/v2\/taxa/, (route) =>
    route.fulfill({ json: { results: [{ id: inatId, name: 'Turdus merula', rank_level: 10 }] } }),
  );
  await page.route(/\/v2\/observations.*sounds=true/, (route) =>
    route.fulfill({ json: { results: [recording(1), recording(2)] } }),
  );
}

test('Sounds lists each recording with its credit, one playing at a time', { tag: '@mobile' }, async ({ page }) => {
  await addRecordings(page);
  await page.goto(ABOUT_BLACKBIRD);
  const soundsTab = page.getByRole('tab', { name: 'Sounds' });
  await expect(soundsTab).toBeInViewport({ ratio: STUCK_RATIO });
  await soundsTab.click();
  await expect(page).toHaveURL(/about=sounds/);

  const recordings = page.getByRole('tabpanel').getByRole('listitem');
  await expect(recordings).toHaveCount(2);
  const [first, second] = [recordings.nth(0), recordings.nth(1)];
  await expect(first).toContainText('© Recordist 1');
  await expect(second).toContainText('© Recordist 2');

  await first.getByRole('button', { name: 'Play sound' }).click();
  await expect(first.getByRole('button', { name: 'Pause sound' })).toBeVisible();
  await second.getByRole('button', { name: 'Play sound' }).click();
  await expect(second.getByRole('button', { name: 'Pause sound' })).toBeVisible();
  await expect(first.getByRole('button', { name: 'Play sound' })).toBeVisible();
});

test('a link to Sounds falls back to Overview when the species has no recordings', async ({ page }) => {
  await page.goto(`${ABOUT_BLACKBIRD}&about=sounds`);
  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Sounds' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Sources' })).toContainText('GBIF');
});

test('About scrolls as one under its tabs, and a newly picked tab starts at its top', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto(`${ABOUT_BLACKBIRD}&about=stats`);
  const tabs = page.getByRole('tablist', { name: 'About' });
  const heading = page.getByRole('heading', { name: 'Common Blackbird' });
  await expect(page.getByText('Records by month')).toBeAttached();
  await page.getByRole('tabpanel').hover();
  await page.mouse.wheel(0, 2000);
  await expect(heading).not.toBeInViewport();
  await expect(tabs).toBeInViewport({ ratio: STUCK_RATIO });

  await page.getByRole('tab', { name: 'Names' }).click();
  await expect(tabs).toBeInViewport({ ratio: STUCK_RATIO });
  const [tabsBox, contentBox] = [await tabs.boundingBox(), await page.getByRole('tabpanel').boundingBox()];
  expect(contentBox!.y).toBeGreaterThanOrEqual(tabsBox!.y + tabsBox!.height - 1);
});

test('the year chart names the year under the pointer, with its records', async ({ page }) => {
  await page.goto(`${ABOUT_BLACKBIRD}&about=stats`);
  const chart = page.getByRole('tabpanel').locator('.plot-box svg').first();
  await chart.hover();
  const tip = page.getByText(/^(19|20)\d{2}$/).filter({ visible: true });
  await expect(tip.first()).toBeVisible();
});

test('About tucks aside and comes back, its photos open, and closing it hands the panel to Explore', async ({
  page,
}) => {
  await page.goto(ABOUT_BLACKBIRD);
  await page.getByRole('button', { name: /^Enlarge photo 1 of/ }).click();
  await expect(page.getByRole('dialog', { name: 'Common Blackbird photos' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'About panel' }).click();
  await expect(page).not.toHaveURL(/panel=/);
  await page.getByRole('button', { name: 'About panel' }).click();
  await expect(page).toHaveURL(/panel=about/);
  await page.getByRole('button', { name: 'Close panel' }).click();
  await expect(page.getByRole('button', { name: 'Explore panel' })).toBeVisible();
});

test('About says when its species cannot be loaded, and tries again', async ({ page }) => {
  await page.route(`**/v1/species/${BLACKBIRD}`, (route) => route.fulfill({ status: 400, body: '' }));
  await page.goto(ABOUT_BLACKBIRD);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.unroute(`**/v1/species/${BLACKBIRD}`);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Common Blackbird' })).toBeVisible();
});

test(
  'on a phone About is a sheet the bottom bar names, back under the filters',
  { tag: '@mobile' },
  async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'the side panel has its own journeys');
    // The sheet would still be sliding up while its parts are measured.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(ABOUT_BLACKBIRD);
    const sheet = page.getByRole('region', { name: 'Common Blackbird' });
    await expect(sheet.getByRole('tab', { name: 'Overview' })).toBeVisible();

    const leadPhoto = sheet.getByRole('button', { name: /^Enlarge photo 1 of/ });
    const crumbsBox = await sheet.getByRole('navigation', { name: 'Classification' }).boundingBox();
    const stripPhoto = (await leadPhoto.boundingBox())!;
    expect(crumbsBox!.y + crumbsBox!.height).toBeLessThanOrEqual(stripPhoto.y);
    const handle = sheet.getByRole('button', { name: /^Resize panel/ });
    await handle.press('ArrowUp');
    await expect.poll(async () => (await leadPhoto.boundingBox())!.height).toBeGreaterThan(stripPhoto.height);
    await handle.press('ArrowDown');

    await page.getByRole('button', { name: /^Filters, 1 active/ }).click();
    await expect(page).toHaveURL(/panel=filters/);
    await page.getByRole('button', { name: /^Filters, 1 active/ }).click();
    await expect(sheet).toBeVisible();

    const barButton = page.getByRole('button', { name: /^Common Blackbird/ });
    await barButton.click();
    await expect(sheet).toBeHidden();
    await barButton.click();
    await expect(sheet).toBeVisible();
  },
);

test('About’s tabs have no axe violations in either theme', { tag: '@mobile' }, async ({ page }) => {
  // Ten scans: over 10 s on a fast machine, and past the default limit on a CI runner.
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await addRecordings(page);
  await page.goto(ABOUT_BLACKBIRD);
  // Stats is left out: Observable Plot labels its chart's inner groups, which axe reports.
  for (const name of ['Overview', 'Range', 'Names', 'Relatives', 'Sounds']) {
    await test.step(name, async () => {
      const tab = page.getByRole('tab', { name });
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tabpanel')).toContainText(/\w/);
      await expectNoViolations(page, '.side-panel, .bottom-sheet');
    });
  }
});
