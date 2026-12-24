/** Patient Zero: a game from its first stowaway to its result, challenges, games picked up again, and the keyboard. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const PAGE = '/play/patient-zero/';
const WORLD = '**/data/patient-zero/world.json';
/** More steps than any game holds: 42 turns, each with an event at most. */
const MOST_STEPS = 90;

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The luck is the day's, so a fixed date plays the same game every time.
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00'));
});

const parts = (page: Page) => ({
  endTurn: page.getByRole('button', { name: /, on to \d{4}$/ }),
  event: page.getByRole('region').filter({ has: page.getByRole('button', { name: /chance|points|colon|countries/i }) }),
  result: page.getByRole('heading', { name: 'You against the real one' }),
  ships: page.getByRole('tabpanel', { name: 'Ships' }).getByRole('listitem').getByRole('button'),
});

async function stowAway(page: Page, name: string): Promise<void> {
  await page.getByLabel('Name your patient zero').fill(name);
  await page.getByRole('button', { name: 'Stow away' }).click();
  await expect(parts(page).endTurn).toBeVisible();
}

/** Boards the likeliest ship each turn, and takes the first choice of every event, until the game is over. */
async function playToTheEnd(page: Page): Promise<void> {
  const { endTurn, event, result, ships } = parts(page);
  for (let step = 0; step < MOST_STEPS; step++) {
    await expect(endTurn.or(event).or(result).first()).toBeVisible();
    if (await result.isVisible()) return;
    if (await endTurn.isVisible()) {
      if (await ships.count()) await ships.first().click();
      await endTurn.click();
    } else await event.getByRole('button').first().click();
  }
  throw new Error('The game never ended');
}

test('a game ends in a result to share, and a friend can take it on', { tag: '@mobile' }, async ({ page, context }) => {
  test.slow(); // Two whole games.
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(PAGE);
  await stowAway(page, 'Pip');
  await expect(page.getByText('Nobody has heard of you yet.')).toBeVisible();
  await expectNoViolations(page);
  await playToTheEnd(page);

  await expect(page.getByRole('heading', { level: 2, name: /^Pip / })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Pip .* two globes/ })).toBeVisible();
  await expect(page.getByText(/is listed as introduced in \d+ countries/)).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Copy the link' }).click();
  await expect(page.getByText('Link copied. Whoever opens it plays against you.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());

  // The friend who opens it sees who they are up against, and with the same choices comes out level.
  await page.goto('about:blank');
  await page.goto(copied.slice(copied.indexOf('http')));
  await expect(page.getByRole('region', { name: 'The challenge' })).toContainText(/^Pip /);
  await stowAway(page, 'Rival');
  await playToTheEnd(page);
  await expect(page.getByText('Level with Pip.')).toBeVisible();
});

test('points buy traits, and a game is picked up where it was left', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('radio', { name: /Cane toad/ }).check({ force: true });
  await stowAway(page, 'Trevor');
  await page.getByRole('tab', { name: /^Evolve/ }).click();
  await page.getByRole('button', { name: /^Sea legs/ }).click();
  await expect(page.getByRole('button', { name: /^A second crate/ })).toBeDisabled();
  await page.getByRole('tab', { name: 'World' }).click();
  await expect(page.getByRole('heading', { name: 'Countries you live in' })).toBeVisible();
  await parts(page).endTurn.click();
  await expect(page.getByText('1903', { exact: true })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: /^Carry on with Trevor/ }).click();
  await expect(page.getByText('1903', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Leave this game' }).click();
  await expect(page.getByRole('button', { name: /^Carry on with Trevor/ })).toBeVisible();
});

test('a turn is played with the keyboard', async ({ page }) => {
  await page.goto(PAGE);
  await stowAway(page, 'Pip');
  await page.getByRole('application', { name: /^Globe/ }).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('+');
  await parts(page).ships.first().press('Enter');
  await page.getByRole('button', { name: /^Set sail/ }).press('Enter');
  await expect(page.getByText('1903', { exact: true })).toBeVisible();
});

test('a world that does not load can be tried again', async ({ page }) => {
  await page.route(WORLD, (route) => route.abort());
  await page.goto(PAGE);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await page.unroute(WORLD);
  await retry.click();
  await expect(page.getByRole('button', { name: 'Stow away' })).toBeEnabled();
});
