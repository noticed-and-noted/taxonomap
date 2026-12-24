/** Range Reveal, on puzzle 1: its answer is the fake world's European Robin. */
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const PUZZLE_ONE = '/play/range-reveal/?puzzle=1';

test('guesses say how near they came, open hints and end on the answer', { tag: '@mobile' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(PUZZLE_ONE);
  const guessBox = page.getByRole('combobox', { name: 'Guess the species' });
  const guesses = page.getByRole('region', { name: 'Your guesses' });
  const hints = page.getByRole('region', { name: 'Hints' });
  await expect(guessBox).toBeVisible();
  await expect(guesses).toHaveCount(0);

  await guessBox.fill('red fox');
  await page.getByRole('option', { name: /Red Fox/ }).click();
  await expect(guesses).toContainText('Same phylum: Chordata');
  await expect(guesses).toContainText('the answer has more');
  await expect(hints).toContainText('Recorded most in United Kingdom');

  // The scientific name works too, by keyboard.
  await guessBox.fill('turdus merula');
  await expect(page.getByRole('option', { name: /Turdus merula/ })).toBeVisible();
  await guessBox.press('ArrowDown');
  await guessBox.press('Enter');
  await expect(guesses).toContainText('Same order: Passeriformes (Perching Birds)');

  await page.getByRole('button', { name: 'Skip for a hint' }).click();
  // One rank closer than the blackbird came.
  await expect(hints).toContainText('Muscicapidae');
  await expect(page.getByText('3 guesses left')).toBeVisible();
  await expectNoViolations(page);

  // The game is kept.
  await page.reload();
  await expect(guesses.getByRole('listitem').filter({ hasText: 'Common Blackbird' }).first()).toBeVisible();

  await guessBox.fill('european robin');
  await page.getByRole('option', { name: /European Robin/ }).click();
  await expect(page.getByRole('heading', { name: 'European Robin' })).toBeFocused();
  await expect(page.getByText('Solved in 4 guesses')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore on the map' })).toHaveAttribute(
    'href',
    '/?panel=about&taxon=2492462',
  );
  await expectNoViolations(page);
});

test('the result copies without naming the species', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(PUZZLE_ONE);
  const skip = page.getByRole('button', { name: 'Skip for a hint' });
  for (let turn = 0; turn < 5; turn++) await skip.click();
  // The last turn has to be a guess.
  await expect(skip).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Guess the species' }).fill('song thrush');
  await page.getByRole('option', { name: /Song Thrush/ }).click();
  await expect(page.getByText('Not this time. It was')).toBeVisible();
  await page.getByRole('button', { name: 'Share result' }).click();
  await expect(page.getByText('Result copied.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(
    /^Range Reveal 1: X\/6\n⬛⬛⬛⬛⬛🟧\nhttp:\/\/localhost:\d+\/play\/range-reveal\/\?puzzle=1$/,
  );
});

test('a guess GBIF can’t look up doesn’t count', async ({ page }) => {
  await page.goto(PUZZLE_ONE);
  await page.route(/\/v1\/species\/5219243$/, (route) => route.fulfill({ status: 404 }));
  await page.getByRole('combobox', { name: 'Guess the species' }).fill('red fox');
  await page.getByRole('option', { name: /Red Fox/ }).click();
  await expect(page.getByRole('alert')).toContainText('Red Fox couldn’t be looked up, so it didn’t count.');
  await expect(page.getByRole('region', { name: 'Your guesses' })).toHaveCount(0);
});

test('earlier puzzles are a step back, and the globe draws the species’ hexes', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 2, 12));
  await page.goto('/play/range-reveal/');
  await expect(page.getByText('No. 2')).toBeVisible();
  const tile = page.waitForRequest((request) => /\.mvt\?.*taxonKey=2492462/.test(request.url()));
  await page.getByRole('button', { name: 'Earlier puzzle' }).click();
  await expect(page.getByText('No. 1')).toBeVisible();
  await expect(page).toHaveURL(/\?puzzle=1$/);
  await tile;
  await expect(page.getByRole('button', { name: 'Earlier puzzle' })).toBeDisabled();
});
