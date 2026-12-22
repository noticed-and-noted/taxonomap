/** Analyse mode journeys, against the fake world (see fixtures.ts). */
import { chooseMode, expect, test } from './fixtures';

test(
  'analyse opens with a species list that narrows as you type and opens a species in a view',
  { tag: '@mobile' },
  async ({ page, isMobile }) => {
    await page.goto('/');
    await chooseMode(page, 'Analyse');
    await expect(page).toHaveURL(/analyse=1/);

    // The view is chosen first; the species picked next opens in it.
    const spreadChoice = page.getByRole('tab', { name: 'Spread' });
    await spreadChoice.click();
    await expect(spreadChoice).toHaveAttribute('aria-selected', 'true');

    const panel = page.getByRole('list', { name: 'Species' });
    await page.getByRole('searchbox', { name: 'Search species' }).fill('beetle');
    await expect(panel.getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: /^Show spread for Harlequin ladybird/ }).click();
    await expect(page).toHaveURL(/ak=4989904/);
    await expect(page).toHaveURL(/av=spread/);
    // On phones the sheet slides away to show the species on the map, until the bar brings it back.
    if (isMobile) await page.getByRole('button', { name: 'Analyse', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Spread' })).toHaveAttribute('aria-selected', 'true');

    // The years sit in Settings, closed until opened; a range keeps itself in the URL.
    await page.getByRole('button', { name: 'Analysis settings' }).click();
    await page.getByRole('slider', { name: 'First year included' }).fill('2017');
    await expect(page).toHaveURL(/ayr=\d{4}-\d{4}/);
    // On phones the settings stay over the panel until Done or Escape.
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Change species' }).click();
    await expect(page).not.toHaveURL(/ak=/);
    await expect(panel).toBeVisible();

    // Leaving Analyse leaves nothing of it in the URL.
    await chooseMode(page, 'Explore');
    await expect(page).not.toHaveURL(/analyse=1|ayr=/);
  },
);

test('migration shows records by month and steps through the year', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/?analyse=1&ak=2490719');
  const months = page.getByRole('group', { name: 'Records by month' }).getByRole('button');
  await expect(months).toHaveCount(12);
  await expect(months.first()).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(months.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Previous month' }).click();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(months.last()).toHaveAttribute('aria-pressed', 'true');
  await months.nth(5).click();
  await expect(page).toHaveURL(/am=6/);

  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  // Playing has moved off June. July is lit for only a second, which a slow runner can miss.
  await expect(months.nth(5)).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Pause' }).click();
});

test('spread shows cells first recorded by year and steps through the years', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/?analyse=1&ak=2490719&av=spread&ayr=2015-2020');
  const years = page.getByRole('group', { name: 'Cells recorded, by year' }).getByRole('button');
  await expect(years).toHaveCount(6);
  await expect(years.last()).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Next year' }).click();
  await expect(years.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/ay=2015/);
  await years.nth(2).click();
  await expect(page).toHaveURL(/ay=2017/);

  // Dragging along the bars moves through the years.
  const box = (await page.getByRole('group', { name: 'Cells recorded, by year' }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(years.last()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'About Spread' }).hover();
  // Named, as the share button's hint may be showing too on a slow run.
  await expect(page.getByRole('tooltip', { name: /^Where it was recorded for the first time/ })).toContainText(
    'A cell counts once it has 2 records',
  );
  await expect(page.getByRole('table', { name: 'First record in each country' })).toBeVisible();
  // Countries count every year, whatever the range: the fake world's records start in 1900.
  const countries = page.getByRole('table', { name: 'First record in each country' });
  const unitedKingdom = countries.getByRole('row').filter({ hasText: 'United Kingdom' });
  await expect(unitedKingdom).toContainText('1900');
  await countries.getByRole('button', { name: 'Records' }).click();
  await expect(countries.getByRole('columnheader', { name: 'Records' })).toHaveAttribute('aria-sort', 'descending');
  await countries.getByRole('button', { name: 'Country' }).click();
  await expect(countries.getByRole('row').nth(1)).toContainText('France');

  // A country moves the map to the species' records there.
  const view = new URL(page.url()).searchParams.get('view');
  await unitedKingdom.getByRole('button', { name: /Show United Kingdom on the map/ }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('view')).not.toBe(view);
});

test(
  'typing searches every species in GBIF, with migration tags and the data credit',
  { tag: '@mobile' },
  async ({ page }, info) => {
    await page.goto('/?analyse=1');
    const filter = page.getByRole('searchbox', { name: 'Search species' });
    await filter.fill('Turdus merula');
    // GBIF is searched as you type, below the picked species: no Enter needed.
    const row = page
      .getByRole('list', { name: 'More species in GBIF' })
      .getByRole('listitem')
      .filter({ hasText: 'Turdus merula' });
    await expect(row).toContainText('Migrates');
    // The panel foot's key hints, the credit's tip among them, are hidden on touch screens.
    if (info.project.name === 'mobile') return;
    await page.getByRole('button', { name: 'Where the tags come from' }).click();
    await expect(page.getByText(/Encyclopedia of Life/)).toBeVisible();
  },
);

test('the years reach back to 1900', async ({ page }) => {
  await page.goto('/?analyse=1&ak=2490719');
  await page.getByRole('button', { name: 'Analysis settings' }).click();
  // The slider starts in 1900; the default range starts in 2000.
  const firstYear = page.getByRole('slider', { name: 'First year included' });
  await expect(firstYear).toHaveAttribute('min', '1900');
  // A range takes 30 years at most: moving the first year back pulls the last along.
  await firstYear.fill('1900');
  await expect(page).toHaveURL(/ayr=1900-1929/);
  await expect(page.getByText(/A range spans up to 30 years/)).toBeVisible();
  await page.getByRole('slider', { name: 'Last year included' }).fill(String(new Date().getFullYear()));
  await firstYear.fill('2000');
  await expect(page).not.toHaveURL(/ayr=/);
});

test('a year handle dragged past the other swaps with it', async ({ page }) => {
  await page.goto('/?analyse=1&ak=2490719');
  await page.getByRole('button', { name: 'Analysis settings' }).click();
  await page.getByRole('slider', { name: 'Last year included' }).fill('1990');
  await expect(page).toHaveURL(/ayr=1990-2000/);
  await expect(page.getByRole('slider', { name: 'First year included' })).toHaveValue('1990');
});

test('both views can adjust for recording effort', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/?analyse=1&ak=2490719');
  // Migration: the blackbird as a share of all birds' records, on the bars and the map's legend.
  await page.getByRole('button', { name: 'Analysis settings' }).click();
  await page.getByLabel('Heat map strategy', { exact: true }).selectOption('group');
  await expect(page).toHaveURL(/ame=group/);
  await expect(page.getByRole('group', { name: 'Share of records by month' })).toBeVisible();
  // Attached, not visible: a short panel folds the stats strip to one line, which drops its "of bird records" extra.
  await expect(page.getByText(/% of bird records/).first()).toBeAttached();

  // Spread: the heat map, and its bars, per million records of everything that year.
  // The open settings sit over the tabs, so close them to reach Spread and open them again.
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Spread' }).click();
  await page.getByRole('button', { name: 'Analysis settings' }).click();
  // By keyboard: a press on the label's text takes focus out of the popover, which closes it on wide screens.
  const heatMap = page.getByRole('radio', { name: 'Heat map' });
  await heatMap.focus();
  await heatMap.press('Space');
  await page.getByLabel('Heat map strategy', { exact: true }).selectOption('world');
  await expect(page).toHaveURL(/ame=world/);
  await expect(page.getByRole('group', { name: 'Per million records, by year' })).toBeVisible();
});

test(
  'on phones a pinned cell fills the analysis sheet, and its back button brings the analysis back',
  { tag: '@mobile' },
  async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'Desktop pins the details by the cell, over the map.');
    await page.goto('/?analyse=1&ak=2490719&view=-1.50,52.50,5.0');
    const migrationTab = page.getByRole('tab', { name: 'Migration' });
    await expect(migrationTab).toBeVisible();

    // Enter pins the cell under the crosshair, as a tap does; the cells load after the map, so try until one is there.
    const details = page.getByRole('dialog', { name: 'Cell details' });
    await expect(async () => {
      await page.locator('.maplibregl-canvas').press('Enter');
      await expect(details).toBeVisible({ timeout: 500 });
    }).toPass();
    await expect(migrationTab).toBeHidden();

    await page.getByRole('button', { name: 'Back to the analysis' }).click();
    await expect(details).toBeHidden();
    await expect(migrationTab).toBeVisible();
  },
);
