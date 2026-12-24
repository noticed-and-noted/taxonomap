/** Closer Cousin: a run from a friend's link, played to its end and shared. */
import type { Page } from '@playwright/test';
import { roundsFor } from '../../src/lib/closer-cousin/run';
import { labelOf, type SpeciesId } from '../../src/lib/closer-cousin/species';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const SEED = 42;
const LINK = `/closer-cousin/?run=${SEED.toString(36)}&beat=1`;
const [first, second] = roundsFor(SEED);

/** The button of a choice, named by the species' names. */
const choice = (page: Page, id: SpeciesId) =>
  page.locator('.choices').getByRole('button', { name: new RegExp(`^${labelOf(id)}`) });

test('a streak grows with right answers, ends on a wrong one and can be sent on @mobile', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(navigator, { share: undefined });
    Object.assign(navigator.clipboard, {
      writeText: async (text: string) => void (document.documentElement.dataset['copied'] = text),
    });
  });
  await page.goto(LINK);
  await expect(page.getByText('A friend got 1 in a row')).toBeVisible();

  await choice(page, first!.closer).click();
  await expect(page.getByText('Right!')).toBeVisible();
  await expect(page.getByText(first!.note)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeFocused();
  await page.keyboard.press('Enter');

  // The second by keyboard, and wrong.
  await expect(page.getByRole('button', { name: 'Next' })).toBeHidden();
  await page.keyboard.press(String(second!.choices.indexOf(second!.farther) + 1));
  await expect(page.getByText('Not this time.')).toBeVisible();
  await expect(page.getByText('You matched their 1.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Save picture' })).toHaveAttribute('download', 'closer-cousin.png');

  await page.getByRole('button', { name: 'Challenge a friend' }).click();
  await expect(page.getByText('Copied.')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-copied', /1 in a row[\s\S]*\?run=16&beat=1$/);

  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page).toHaveURL(/\/closer-cousin\/$/);
  await expect(page.getByText('Streak 0')).toBeVisible();
});

test('has no axe violations, asking or answered', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(LINK);
  await expect(choice(page, first!.farther)).toBeVisible();
  await expectNoViolations(page);
  await choice(page, first!.farther).click();
  await expect(page.getByRole('link', { name: 'Save picture' })).toBeVisible();
  await expectNoViolations(page);
});
