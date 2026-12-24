import type { Page } from '@playwright/test';
import puzzles from '../../src/data/mystery-hex/puzzles.json' with { type: 'json' };
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const FIRST_DAY = new Date('2026-12-24T12:00:00');
const PUZZLE = puzzles[0]!;
/** Far from the first puzzle's hexagon. */
const FAR_AWAY = [-PUZZLE.centre[0]!, -PUZZLE.centre[1]!];

/** Opens the first day's puzzle, with guesses already made. */
async function openGame(page: Page, guesses: number[][] = []) {
  await page.clock.setFixedTime(FIRST_DAY);
  await page.addInitScript((saved) => {
    localStorage.setItem('mystery-hex-round', JSON.stringify({ number: 1, guesses: saved }));
  }, guesses);
  await page.goto('/play/mystery-hex/');
  await expect(page.getByRole('list', { name: 'Clues' })).toBeVisible();
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
}

test(
  'a pin on the globe makes a guess, and a miss gives a distance and a clue',
  { tag: '@mobile' },
  async ({ page }) => {
    await openGame(page);
    const clues = page.getByRole('list', { name: 'Clues' });
    await expect(clues).toContainText(PUZZLE.clues[0]!.name);
    await expect(clues).not.toContainText(PUZZLE.clues[1]!.name);
    await expect(page.getByRole('button', { name: 'Place a pin on the globe' })).toBeDisabled();
    await page.locator('.maplibregl-canvas').click();
    await page.getByRole('button', { name: 'Guess here (1 of 5)' }).click();
    await expect(page.getByRole('list', { name: 'Your guesses' })).toContainText(/km away, go (north|south|east|west)/);
    await expect(clues).toContainText(PUZZLE.clues[1]!.name);
    await expect(page.locator('.guess-marker')).toHaveText('1');
  },
);

test('the last miss gives the answer, with the hexagon to explore', async ({ page }) => {
  await openGame(page, [FAR_AWAY, FAR_AWAY, FAR_AWAY, FAR_AWAY]);
  await page.locator('.maplibregl-canvas').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Guess here (5 of 5)' }).click();
  const result = page.getByRole('region', { name: 'Result' });
  await expect(result.getByRole('heading', { name: PUZZLE.name })).toBeVisible();
  await expect(result.getByRole('link', { name: 'Explore this hexagon' })).toHaveAttribute('href', /panel=hex&hex=/);
  await expect(page.getByRole('list', { name: 'Clues' }).getByRole('link')).toHaveCount(5);
  await expectNoViolations(page);
});

test('a found hexagon’s result copies as squares', { tag: '@mobile' }, async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openGame(page, [FAR_AWAY, PUZZLE.centre]);
  await expect(page.getByText('You found it')).toBeVisible();
  await page.getByRole('button', { name: 'Copy result' }).click();
  await expect(page.getByRole('status')).toContainText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Mystery Hex 1 · 2/5\n🟥🟩');
});

test('the game has no accessibility violations while it is played', async ({ page }) => {
  await openGame(page, [FAR_AWAY]);
  await expectNoViolations(page);
});
