/** The daily game: watching, guessing, the day's result, and coming back to it. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const PATH = '/play/year-zero/';

/** Opens the first day's game; with reduced motion each film goes straight to its last year. */
async function openGame(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(2026, 11, 24, 12));
  await page.goto(PATH);
}

/** Watches a round and guesses the year the slider starts on. */
async function playRound(page: Page) {
  await page.getByRole('button', { name: 'Play the spread' }).click();
  await page.getByRole('button', { name: /^Guess \d{4}$/ }).click();
  await expect(page.getByText('It stopped on', { exact: true })).toBeVisible();
}

test(
  'a day’s game runs from the first film to a result that is still there later',
  { tag: '@mobile' },
  async ({ page }) => {
    await openGame(page);
    await expect(page.getByText('Species 1 of 3')).toBeVisible();
    await expect(page.getByText('????')).toBeVisible();
    await playRound(page);
    await expect(page.getByText('????')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Watch it spread on the map' })).toHaveAttribute(
      'href',
      /^\/\?analyse=1&ak=\d+&av=spread&ayr=\d{4}-\d{4}&ay=\d{4}&view=/,
    );
    await page.getByRole('button', { name: 'Next species' }).click();

    // Left part way, the day carries on from the next species.
    await page.reload();
    await expect(page.getByText('Species 2 of 3')).toBeVisible();
    await playRound(page);
    await page.getByRole('button', { name: 'Next species' }).click();
    await playRound(page);
    await page.getByRole('button', { name: 'See your result' }).click();
    await expect(page.getByRole('heading', { name: 'Today’s result' })).toBeVisible();
    await expect(page.getByText(/^Taxonomap Year Zero #1/)).toBeVisible();
    await expect(page.getByText(/Streak: 1 day\./)).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today’s result' })).toBeVisible();
  },
);

test('the film plays a year at a time, and the guess and clue wait for its end', async ({ page }) => {
  await page.goto(PATH);
  const reached = page.getByText(/hexagons reached/);
  await expect(page.getByRole('button', { name: 'Play the spread' })).toBeEnabled();
  const atFirst = await reached.textContent();
  await page.getByRole('button', { name: 'Play the spread' }).click();
  await expect(page.getByText('Playing…')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Guess/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Guess/ })).toBeVisible({ timeout: 25_000 });
  expect(await reached.textContent()).not.toBe(atFirst);

  await page.getByRole('button', { name: /^Clue/ }).click();
  await expect(page.getByText(/Clue: the film starts in the \d{3}0s\./)).toBeVisible();
  const slider = page.getByRole('slider', { name: 'Which year did it stop on?' });
  const before = Number(await slider.inputValue());
  await page.getByRole('button', { name: 'A year later' }).click();
  await expect(slider).toHaveValue(String(before + 1));
});

test('copies the result, and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openGame(page);
  for (const next of ['Next species', 'Next species', 'See your result']) {
    await playRound(page);
    await page.getByRole('button', { name: next }).click();
  }
  await page.getByRole('button', { name: 'Copy result' }).click();
  await expect(page.getByText('Copied. Paste it anywhere.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Taxonomap Year Zero #1\n.+\/300\nhttp/);
});

test('a species that does not load can be tried again', async ({ page }) => {
  await page.route('**/data/year-zero/*.json', (route) => route.abort(), { times: 1 });
  await openGame(page);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Play the spread' })).toBeEnabled();
});

test('has no axe violations at any stage, in either theme', async ({ page }) => {
  await openGame(page);
  await expect(page.getByRole('button', { name: 'Play the spread' })).toBeEnabled();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Play the spread' }).click();
  await expect(page.getByRole('slider')).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: /^Guess/ }).click();
  await expectNoViolations(page);
  for (const next of ['Next species', 'Next species']) {
    await page.getByRole('button', { name: next }).click();
    await playRound(page);
  }
  await page.getByRole('button', { name: 'See your result' }).click();
  await expectNoViolations(page);
});
