/** Turf War: dealing a hand, sending a challenge, answering it, and watching the result come back. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const ROUNDS = 5;

const linkOn = (page: Page) => page.getByRole('textbox', { name: 'Link', exact: true }).inputValue();
const firstCard = (page: Page) => page.getByRole('list', { name: 'Your cards' }).getByRole('button').first();

test('a challenge goes out, a friend answers it, and the result plays back', { tag: '@mobile' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/turf-war/');
  await expect(page.getByRole('heading', { level: 1, name: 'Turf War' })).toBeVisible();
  await expectNoViolations(page);

  await page.getByRole('searchbox', { name: 'Which town are you fighting for?' }).fill('London');
  await page
    .getByRole('list', { name: 'Places' })
    .getByRole('button', { name: /London/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Today’s hand for London' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Your cards' }).getByText('Red Fox').first()).toBeVisible();
  await expectNoViolations(page);

  await page.getByRole('button', { name: 'Challenge a friend' }).click();
  await expectNoViolations(page);
  for (let round = 0; round < ROUNDS; round++) await firstCard(page).click();
  await page.getByRole('button', { name: 'Lock it in' }).click();
  const challenge = await linkOn(page);

  await page.goto('about:blank');
  await page.goto(challenge);
  await expect(page.getByText('London has picked a fight')).toBeVisible();
  await page.getByRole('button', { name: 'Whitby' }).click();
  await expect(page.getByText(`Round 1 of ${ROUNDS}`)).toBeVisible();
  await expectNoViolations(page);
  for (let round = 1; round <= ROUNDS; round++) {
    await firstCard(page).click();
    // Focus follows the card that has gone, so the keyboard can carry on.
    const next = page.getByRole('button', { name: round === ROUNDS ? 'See who won' : 'Next round' });
    await expect(next).toBeFocused();
    if (round === 1) await expectNoViolations(page);
    await next.click();
  }
  const headline = page.getByRole('heading', { level: 2, name: /takes the turf|standstill/ });
  const outcome = await headline.textContent();
  await expectNoViolations(page);
  const result = await linkOn(page);

  await page.goto('about:blank');
  await page.goto(result);
  for (let round = 1; round <= ROUNDS; round++) {
    await page.getByRole('button', { name: 'Turn the cards over' }).click();
    await page.getByRole('button', { name: round === ROUNDS ? 'See who won' : 'Next round' }).click();
  }
  await expect(headline).toHaveText(outcome!);
});

test('a rival town is always ready, and a damaged link says so', async ({ page }) => {
  await page.goto('/turf-war/#v=1&ac=broken');
  await expect(page.getByText('That challenge link is damaged')).toBeVisible();
  await page.getByRole('button', { name: 'Whitby' }).click();
  await page.getByRole('button', { name: 'Fight a rival town now' }).click();
  await expect(page.getByRole('heading', { name: 'Cairns v Whitby' })).toBeVisible();
});
