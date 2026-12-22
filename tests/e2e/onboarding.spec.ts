/** First-visit onboarding: the guided tour. */
import { chooseMode, expect, test } from './fixtures';

/** More Tab presses than a tour card has buttons. */
const TRAP_PRESSES = 5;

test.use({ showTour: true });

test('the tour walks the map once', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/');
  const tour = page.getByRole('dialog', { name: 'Welcome to Taxonomap' });
  await expect(tour).toContainText('Every hexagon on the map holds records of species');
  await page.getByRole('button', { name: /^Take the tour/ }).click();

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

  // The tour's own hex is cleared.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).not.toHaveURL(/hex=/);

  await page.reload();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Settings restarts a skipped tour', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Restart tour' }).click();
  await expect(page.getByRole('dialog', { name: 'Welcome to Taxonomap' })).toBeVisible();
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
    await expect(page.getByRole('button', { name: /^Take the tour/ })).toBeVisible();
  });
});

test('the tour keeps Tab inside its card, goes back a step, and waits for slow cells', async ({ page }) => {
  // Cells that load slowly, so the tour has to wait for one to point at.
  await page.route(/\.mvt(\?|$)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fallback();
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^Take the tour/ }).click();
  const step = page.getByRole('dialog', { name: 'Every hex contains records' });
  await expect(step).toBeVisible();
  const next = step.getByRole('button', { name: 'Next' });
  await next.focus();
  // More presses than the card has buttons, so focus has to go round, forwards and then back.
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let press = 0; press < TRAP_PRESSES; press++) {
      await page.keyboard.press(key);
      await expect(step.locator(':focus')).toHaveCount(1);
    }
  }
  await next.click();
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
