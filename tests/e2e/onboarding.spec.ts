/** First-visit onboarding: the guided tour, then the "Try this" checklist. */
import { chooseMode, expect, test } from './fixtures';

test.use({ showTour: true });

test('the tour walks the map once, then hands over to the checklist', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/');
  const tour = page.getByRole('dialog', { name: 'Welcome to Taxonomap' });
  await expect(tour).toContainText('Each hex you see on the globe contains records');
  await page.getByRole('button', { name: 'Start tour' }).click();

  for (const title of [
    'Every hex contains records',
    'Inside a hex',
    'Search',
    'Filters',
    'Three ways to look',
    'Beyond the map',
  ]) {
    await expect(page.getByRole('dialog', { name: title })).toBeVisible();
    // The hex steps outline the hex, plus the legend or the cell panel.
    if (title === 'Every hex contains records' || title === 'Inside a hex') {
      await expect(page.locator('.spotlight-ring')).toHaveCount(2);
    }
    // The last step has nothing left to skip.
    await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(title === 'Beyond the map' ? 0 : 1);
    await page.getByRole('button', { name: title === 'Beyond the map' ? 'Done' : 'Next' }).click();
  }

  // The tour's own hex is cleared, and the checklist takes over.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).not.toHaveURL(/hex=/);
  await expect(page.getByRole('region', { name: 'Try this' })).toContainText('0 of 7');

  await page.reload();
  await expect(page.getByRole('region', { name: 'Try this' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('skipping the tour leaves the checklist, which ticks itself', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  const checklist = page.getByRole('region', { name: 'Try this' });
  await expect(checklist).toContainText('Next: Find a species by name');

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByText('Light', { exact: true }).click();
  await page.getByRole('button', { name: 'Hide settings' }).click();
  await expect(checklist).toContainText('1 of 7');
  await checklist.getByRole('button', { name: /^Try this/ }).click();
  await expect(checklist.getByText('Make it yours (done)')).toBeVisible();

  await page.getByRole('button', { name: 'Hide Try this' }).click();
  await expect(checklist).toHaveCount(0);

  // Settings brings back the checklist, then the tour.
  // Exact: the closing flyout's "Hide settings" can still be in the page on a slow machine.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Show Try this' }).click();
  await expect(checklist).toContainText('1 of 7');
  await expect(page.getByRole('button', { name: 'Show Try this' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Restart tour' }).click();
  await expect(page.getByRole('dialog', { name: 'Welcome to Taxonomap' })).toBeVisible();
});

test('an item’s help spotlights where to click, and lets the click through', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  const checklist = page.getByRole('region', { name: 'Try this' });
  await checklist.getByRole('button', { name: /^Try this/ }).click();

  await page.getByRole('button', { name: 'Show me where: Filter to a decade' }).click();
  const hint = page.getByRole('dialog', { name: 'Filter to a decade' });
  await expect(hint).toContainText('Open the When filter');
  await expect(page.locator('.spotlight-ring')).toHaveCount(1);

  // The highlighted rail button still works: clicking it opens When and puts the hint away.
  await page.getByRole('button', { name: 'When', exact: true }).click();
  await expect(hint).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'When' })).toBeVisible();

  // Escape closes a hint without doing anything.
  await page.getByRole('button', { name: 'Hide When filters' }).click();
  await page.getByRole('button', { name: 'Show me where: Find a species by name' }).click();
  await expect(page.getByRole('dialog', { name: 'Find a species by name' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('turning on a group tile ticks “Narrow to one group”', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  const checklist = page.getByRole('region', { name: 'Try this' });
  await expect(checklist).toContainText('0 of 7');

  await page.getByRole('button', { name: 'What', exact: true }).click();
  await page.getByRole('button', { name: 'Birds', exact: true }).click();
  await expect(checklist).toContainText('1 of 7');
  await page.getByRole('button', { name: 'Hide What filters' }).click();
  await checklist.getByRole('button', { name: /^Try this/ }).click();
  await expect(checklist.getByText('Narrow to one group (done)')).toBeVisible();
});

test('finishing the last item grows the fern, then the list is gone for good', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('try-this', JSON.stringify(['search', 'hex', 'when', 'group', 'near', 'tree'])),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  const checklist = page.getByRole('region', { name: 'Try this' });
  await expect(checklist).toContainText('6 of 7');

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByText('Light', { exact: true }).click();
  await expect(checklist.getByRole('status')).toContainText("You've found your way around");
  await checklist.getByRole('button', { name: 'Close' }).click();
  await expect(checklist).toHaveCount(0);

  // Settings (still open from the theme) starts it over: the only way back to a finished list.
  await page.getByRole('button', { name: 'Reset Try this' }).click();
  await expect(checklist).toContainText('0 of 7');
});

test('Near me keeps the checklist and the legend, and ticks the list', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  await chooseMode(page, 'Near me');
  const checklist = page.getByRole('region', { name: 'Try this' });
  await expect(checklist).toContainText('1 of 7');
  await expect(page.getByText('Records per cell')).toBeVisible();
});

test.describe('on a dense screen', () => {
  test.use({ deviceScaleFactor: 3 });

  test('the welcome card’s reading options change text, motion and the map’s colours and render scale', async ({
    page,
  }) => {
    await page.goto('/');
    const tour = page.getByRole('dialog', { name: 'Welcome to Taxonomap' });
    await tour.getByRole('button', { name: /Reading and display options/ }).click();
    await page.locator('label', { has: page.getByRole('radio', { name: 'Larger' }) }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'larger');
    await page.getByRole('switch', { name: /No italics/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-no-italics', /.*/);
    await page.locator('label', { hasText: 'Max' }).click();
    await page.getByLabel('Map colours').selectOption({ index: 2 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--ramp-1')))
      .not.toBe('');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: 'Start tour' })).toBeVisible();
  });
});

test('the tour keeps Tab inside its card, goes back a step, and waits for slow cells', async ({ page }) => {
  // Cells that load slowly, so the tour has to wait for one to point at.
  await page.route(/\.mvt(\?|$)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fallback();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start tour' }).click();
  const step = page.getByRole('dialog', { name: 'Every hex contains records' });
  await expect(step).toBeVisible();
  await step.getByRole('button', { name: 'Next' }).focus();
  for (let press = 0; press < 4; press++) await page.keyboard.press('Tab');
  for (let press = 0; press < 4; press++) await page.keyboard.press('Shift+Tab');
  await expect(step).toBeVisible();
  await step.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Back' }).click();
  await expect(step).toBeVisible();
  await expect(page.locator('.spotlight-ring')).toHaveCount(2);
});

test('Analyse has its own tour, which opens a species to show around and puts the picker back', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tour-seen', '1'));
  await page.goto('/');
  await chooseMode(page, 'Analyse');

  const titles = [
    'Analyse a species',
    'Two views',
    'Pick a species',
    'Spread over time',
    'Migration through the months',
    'Settings',
    'Countries',
    'More room for the map',
  ];
  for (const title of titles) {
    const step = page.getByRole('dialog', { name: title });
    await expect(step).toBeVisible();
    if (title === 'Spread over time') await expect(page).toHaveURL(/ak=\d+/);
    await step.getByRole('button', { name: title === 'More room for the map' ? 'Done' : 'Next' }).click();
  }

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).not.toHaveURL(/ak=/);
  await expect(page.getByRole('searchbox', { name: 'Search species' })).toBeVisible();

  // Seen once: coming back to Analyse shows no tour.
  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search species' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the Analyse tour starts at the picker over a linked species, and puts the species back', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tour-seen', '1'));
  await page.goto('/?analyse=1&ak=2490719&av=spread');

  const intro = page.getByRole('dialog', { name: 'Analyse a species' });
  await expect(intro).toBeVisible();
  await expect(intro).toContainText('1 of 8');
  await expect(page).not.toHaveURL(/ak=/);

  await intro.getByRole('button', { name: 'Skip' }).click();
  await expect(page).toHaveURL(/ak=2490719/);
  await expect(page).toHaveURL(/av=spread/);
});
