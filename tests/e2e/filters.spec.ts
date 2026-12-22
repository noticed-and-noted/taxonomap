/** The left rail's filter groups: each control writes its filter to the URL. */
import { expect, test } from './fixtures';

test('the What, Where and How groups write each filter to the URL', async ({ page }) => {
  // Each filter redraws the software-rendered map, so on a CI runner the whole walk overruns the default limit.
  test.slow();
  await page.goto('/');
  await page.getByRole('button', { name: 'What', exact: true }).click();
  const subspecies = page.getByRole('switch', { name: 'Include subspecies' });
  await subspecies.click();
  await expect(page).toHaveURL(/exact=1/);
  await subspecies.click();
  await expect(page).not.toHaveURL(/exact=/);
  await page.getByRole('button', { name: 'EN, Endangered', exact: true }).click();
  await expect(page).toHaveURL(/iucn=EN/);
  // The flyout's Clear all clears its group.
  await page.getByRole('button', { name: 'Clear all What filters' }).click();
  await expect(page).not.toHaveURL(/iucn=/);

  await page.getByRole('button', { name: 'Where', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Europe' }).click();
  await expect(page).toHaveURL(/continent=EUROPE/);
  await page.locator('label', { hasText: /^100 m$/ }).click();
  await expect(page).toHaveURL(/uncert=100/);
  await page.locator('label', { hasText: /^Any$/ }).click();
  await expect(page).not.toHaveURL(/uncert=/);

  await page.getByRole('button', { name: /^How recorded/ }).click();
  await page.getByRole('checkbox', { name: 'Preserved specimen' }).check();
  await expect(page).toHaveURL(/basis=PRESERVED_SPECIMEN/);
  await page.getByRole('switch', { name: 'A photo' }).click();
  await page.getByRole('switch', { name: 'A sound' }).click();
  await expect(page).toHaveURL(/photo=1.*sound=1|sound=1.*photo=1/);

  await page.getByRole('button', { name: /^When/ }).click();
  await page.getByRole('button', { name: 'April' }).click();
  await expect(page).toHaveURL(/months=4/);
  await page.getByRole('button', { name: 'Clear all When filters' }).click();
  await expect(page).not.toHaveURL(/months=/);
});

test('the publisher search lists the biggest first, and picks by keyboard or pointer', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^How recorded/ }).click();
  const box = page.getByRole('combobox', { name: 'Publisher' });
  const suggestions = page.getByRole('listbox', { name: 'Publisher suggestions' });

  // Focused with nothing typed, the biggest publishers are offered.
  await box.focus();
  await expect(suggestions.getByRole('option')).toHaveCount(3);
  await expect(suggestions.getByRole('option').first()).toContainText('iNaturalist.org');

  // Typed, the list narrows; the arrows move through it and Enter picks.
  await box.fill('garden');
  await expect(suggestions.getByRole('option')).toHaveCount(2);
  await box.press('ArrowDown');
  await box.press('ArrowDown');
  await box.press('ArrowUp');
  await box.press('Enter');
  await expect(page.getByRole('list', { name: 'Selected publishers' })).toContainText('Garden Bird Club');
  await expect(page).toHaveURL(/publisher=0a7a9a6b/);

  // One match left is picked by Enter alone; Escape clears what is typed.
  await box.fill('moth');
  await expect(suggestions.getByRole('option')).toHaveCount(1);
  await box.press('Enter');
  await expect(page.getByRole('list', { name: 'Selected publishers' })).toContainText('Garden Moth Survey');
  await box.fill('nothing like it');
  await expect(suggestions).toContainText('Nothing found');
  await box.press('Enter');
  await box.press('Escape');
  await expect(box).toHaveValue('');

  // A click picks too; a picked publisher is removed on its own, or with the rest of How.
  await box.fill('inat');
  await suggestions.getByRole('option', { name: /iNaturalist/ }).hover();
  await suggestions.getByRole('option', { name: /iNaturalist/ }).click();
  await page.getByRole('button', { name: 'Remove iNaturalist.org' }).click();
  await expect(page.getByRole('list', { name: 'Selected publishers' })).not.toContainText('iNaturalist');
  await page.getByRole('button', { name: 'Clear all How recorded filters' }).click();
  await expect(page).not.toHaveURL(/publisher=/);
});

test('a publisher search that fails says so', async ({ page }) => {
  await page.route(
    (url) => url.pathname === '/graphql' && url.search.includes('occurrencePublisherSuggest'),
    (route) => route.fulfill({ status: 500, body: '' }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: /^How recorded/ }).click();
  await page.getByRole('combobox', { name: 'Publisher' }).fill('garden');
  await expect(page.getByText('Searching publishers is unavailable. Try again shortly.')).toBeVisible();
});

test('a recorder search that fails says so', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^How recorded/ }).click();
  await page.getByRole('button', { name: 'Search for' }).click();
  await page.getByRole('menuitemradio', { name: 'Recorder' }).click();
  await page.route(/recordedBy/, (route) => route.fulfill({ status: 500, body: '' }));
  await page.getByRole('combobox', { name: 'Recorder' }).fill('birder');
  await expect(page.getByText('Searching recorders is unavailable. Try again shortly.')).toBeVisible();
});

test('the recorder search picks a name as GBIF holds it, and a link keeps it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^How recorded/ }).click();
  // One band searches publishers or recorders, as its dropdown says.
  await page.getByRole('button', { name: 'Search for' }).click();
  await page.getByRole('menuitemradio', { name: 'Recorder' }).click();
  const box = page.getByRole('combobox', { name: 'Recorder' });
  const suggestions = page.getByRole('listbox', { name: 'Recorder suggestions' });

  // Typed in lower case, the name is still found under its own spelling.
  await box.fill('birder');
  await expect(suggestions.getByRole('option')).toHaveCount(1);
  await box.press('Enter');
  await expect(page.getByRole('list', { name: 'Selected recorders' })).toContainText('A. Birder');
  await expect(page).toHaveURL(/recorder=A\.(\+|%20)Birder/);

  await page.reload();
  await page.getByRole('button', { name: /^How recorded/ }).click();
  await expect(page.getByRole('list', { name: 'Selected recorders' })).toContainText('A. Birder');
});

test('a shared link names its publishers', async ({ page }) => {
  await page.goto('/?publisher=5b6c7d8e-9f01-4a2b-8c3d-4e5f60718293');
  await page.getByRole('button', { name: /^How recorded/ }).click();
  await expect(page.getByRole('list', { name: 'Selected publishers' })).toContainText('Garden Moth Survey');
});

test('the year histogram shows each year’s count, and a click or a handle sets the range', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^When/ }).click();
  const slider = page.getByRole('region', { name: 'Year range' });
  const chart = slider.getByRole('img', { name: /Histogram of records per year/ });
  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height / 2);
  await expect(page.getByText(/ · [\d.]+[KMB]? records/)).toBeVisible();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 200);
  await expect(page.getByText(/ · [\d.]+[KMB]? records/)).toBeHidden();

  // A click moves the nearer handle there; the view then zooms to the range, with a way back out.
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await expect(page).toHaveURL(/when=y/);
  await page.getByRole('button', { name: 'Zoom out to all years' }).click();
  await expect(page.getByRole('button', { name: 'Zoom out to all years' })).toBeHidden();
  const zoomedOut = (await chart.boundingBox())!;
  await page.mouse.click(zoomedOut.x + zoomedOut.width * 0.05, zoomedOut.y + zoomedOut.height / 2);
  await page.mouse.click(zoomedOut.x + zoomedOut.width * 0.99, zoomedOut.y + zoomedOut.height / 2);

  // The handles answer the keyboard, a year at a time.
  const from = slider.getByRole('slider', { name: 'From year' });
  const to = slider.getByRole('slider', { name: 'To year' });
  const [firstYear, lastYear] = [Number(await from.inputValue()), Number(await to.inputValue())];
  await from.press('ArrowRight');
  await expect(page).toHaveURL(new RegExp(`when=y(%3A|:)${firstYear + 1}\\.\\.${lastYear}`));
  await to.press('ArrowLeft');
  await expect(page).toHaveURL(new RegExp(`when=y(%3A|:)${firstYear + 1}\\.\\.${lastYear - 1}`));
  await page.getByRole('button', { name: 'Clear all When filters' }).click();
  await expect(page).not.toHaveURL(/when=/);
});

test('the date menu walks the calendar by keyboard and leaves its custom view several ways', async ({ page }) => {
  await page.goto('/?when=5y');
  await page.getByRole('button', { name: /^When/ }).click();
  const menu = page.getByRole('button', { name: /^Date range:/ });
  await menu.click();
  await page.getByRole('button', { name: /^Any time/ }).click();
  await expect(page).not.toHaveURL(/when=/);

  await menu.click();
  await page.getByRole('button', { name: 'Custom range' }).click();
  await page.locator('label', { has: page.getByRole('radio', { name: 'Days' }) }).click();
  const from = page.getByRole('textbox', { name: 'From' });
  await from.fill('not a date');
  await from.press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  // The hint goes by itself.
  await expect(page.getByRole('alert')).toBeHidden({ timeout: 5000 });

  // The calendar's focused day moves with the arrows, a page at a time, and to the week's ends.
  await from.fill('10 Jun 2015');
  await from.press('Enter');
  const focused = page.locator('.date-picker .grid [tabindex="0"]');
  await expect(focused).toHaveAccessibleName('10 June 2015');
  await focused.focus();
  for (const [key, day] of [
    ['ArrowRight', '11 June 2015'],
    ['ArrowLeft', '10 June 2015'],
    ['ArrowDown', '17 June 2015'],
    ['ArrowUp', '10 June 2015'],
    ['PageDown', '10 July 2015'],
    ['PageUp', '10 June 2015'],
    ['Shift+PageUp', '10 June 2014'],
    ['Shift+PageDown', '10 June 2015'],
    ['Home', '8 June 2015'],
    ['End', '14 June 2015'],
    ['x', '14 June 2015'],
  ] as const) {
    await page.keyboard.press(key);
    await expect(focused, key).toHaveAccessibleName(day);
    await expect(focused, key).toBeFocused();
  }
  // Zoomed out to months, then years, the same keys move by those.
  const title = page.locator('.date-picker .title');
  await title.click();
  await expect(focused).toHaveAccessibleName('June 2015');
  await focused.press('ArrowRight');
  await focused.press('Home');
  await expect(focused).toHaveAccessibleName('July 2015');
  await title.click();
  // Next and Previous: the calendar's own paging, a decade at a time here.
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(focused).toHaveAccessibleName('2025');
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(focused).toHaveAccessibleName('2005');
  await focused.press('ArrowLeft');
  await focused.press('End');
  // Picking a year goes back down to its months, then days.
  await expect(focused).toHaveAccessibleName('2004');
  await focused.click();
  await expect(focused).toHaveAccessibleName('January 2004');
  await focused.click();
  await expect(focused).toHaveAccessibleName('1 January 2004');
  await focused.click();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Custom range' })).toBeHidden();

  // Back returns to the presets; Escape closes the menu.
  await menu.click();
  await page.getByRole('button', { name: 'Custom range' }).click();
  await page.locator('button.back').click();
  await page.getByRole('button', { name: 'Last 5 years' }).focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Last 5 years' })).toBeHidden();
});

test('the What picker moves through its results by keyboard and clears its list', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'What', exact: true }).click();
  const picker = page.getByRole('combobox', { name: 'Add a species or group' });
  await picker.fill('robin');
  await expect(page.getByRole('option').first()).toBeVisible();
  // The genus is listed first and the species second, so only the right moves pick the species.
  await picker.press('ArrowDown');
  await picker.press('ArrowDown');
  await picker.press('ArrowDown');
  await picker.press('ArrowUp');
  await picker.press('Enter');
  await expect(page).toHaveURL(/taxon=2492462(&|$)/);
  await picker.fill('thrush');
  await picker.press('Escape');
  await expect(picker).toHaveValue('');
  // Enter with nothing found picks nothing.
  await picker.fill('zzzz');
  await picker.press('Enter');
  await picker.press('ArrowDown');
  await page.getByRole('button', { name: 'Clear all What filters' }).click();
  await expect(page).not.toHaveURL(/taxon=/);
});
