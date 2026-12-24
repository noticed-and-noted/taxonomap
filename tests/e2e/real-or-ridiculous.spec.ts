/** Real or Ridiculous: a day's ten names, Sudden death, and the page's accessibility. */
import type { Page } from '@playwright/test';
import { DAILY_NAMES, DAILY_SECONDS, dailyCards } from '../../src/lib/real-or-ridiculous/game';
import { MADE_UP_NAMES } from '../../src/lib/real-or-ridiculous/names';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const PATH = '/real-or-ridiculous/';
/** Puzzle number 2. */
const TODAY = new Date('2026-12-25T12:00:00');

const isMadeUp = (name: string) => MADE_UP_NAMES.some((madeUp) => madeUp.name === name);

/** Answers the name on screen, rightly or wrongly. */
async function answer(page: Page, isRight: boolean) {
  const name = await page.getByRole('heading', { level: 2 }).innerText();
  const saysReal = isMadeUp(name) !== isRight;
  await page.getByRole('button', { name: saysReal ? 'Real' : 'Ridiculous', exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The date stands still while timers run, so a slow machine never runs out of time on a name.
  await page.clock.setFixedTime(TODAY);
});

test("today's ten run from the first name to a result that is there on the next visit @mobile", async ({ page }) => {
  await page.goto(PATH);
  await page.getByRole('button', { name: 'Play today’s ten' }).click();
  for (const [index, card] of dailyCards(2).entries()) {
    await expect(page.getByText(`Name ${index + 1} of ${DAILY_NAMES}`)).toBeVisible();
    await expect(page.getByRole('heading', { name: card.name })).toBeFocused();
    await answer(page, index > 0);
    await expect(page.getByText(card.isReal ? 'It’s real.' : 'We made it up.')).toBeVisible();
    await expect(page.getByText(card.note)).toBeVisible();
    await page.keyboard.press('Enter');
  }
  await expect(page.getByRole('heading', { name: '9 out of 10' })).toBeVisible();
  await expect(page.getByText('Real or Ridiculous #2: 9/10')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'See today’s result' }).click();
  await expect(page.getByRole('heading', { name: '9 out of 10' })).toBeVisible();
});

test('the arrow keys answer, and so does the clock', async ({ page }) => {
  await page.goto(PATH);
  await page.getByRole('button', { name: 'Play today’s ten' }).click();
  await page.keyboard.press(dailyCards(2)[0]!.isReal ? 'ArrowRight' : 'ArrowLeft');
  await expect(page.getByText('Correct.')).toBeVisible();
  await page.getByRole('button', { name: 'Next name' }).click();
  await expect(page.getByRole('timer')).toContainText('7');
  await page.clock.setFixedTime(TODAY.getTime() + DAILY_SECONDS * 1000);
  await expect(page.getByText('Too slow.')).toBeVisible();
});

test('Sudden death ends at the first mistake and copies a confession', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(PATH);
  await page.getByRole('switch', { name: 'Against the clock' }).click();
  await page.getByRole('button', { name: 'Sudden death' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await answer(page, true);
  await page.getByRole('button', { name: 'Next name' }).click();
  await answer(page, false);
  await page.getByRole('button', { name: 'See how you did' }).click();
  await expect(page.getByRole('heading', { name: '1 in a row' })).toBeVisible();
  await page.getByRole('button', { name: 'Share' }).click();
  await expect(page.getByText('Copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('I called 1 name right in a row.');
});

test('no screen has axe violations in either theme', async ({ page }) => {
  await page.goto(PATH);
  await expect(page.getByRole('button', { name: 'Play today’s ten' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Sudden death' }).click();
  await expectNoViolations(page);
  await answer(page, false);
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'See how you did' }).click();
  await expectNoViolations(page);
});
