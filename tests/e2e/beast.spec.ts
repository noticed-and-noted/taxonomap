/** Birthday Beast: the form, the guess, the card and the link a friend opens. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

/** Fills in a birthday in London and asks for its beast. */
async function play(page: Page) {
  await page.getByLabel('Day').selectOption('29');
  await page.getByLabel('Month').selectOption({ label: 'February' });
  await page.getByRole('combobox', { name: 'Search for a place' }).fill('London');
  await page.getByRole('listbox', { name: 'Places' }).getByRole('option').first().click();
  await expect(page.getByText('Looking around London')).toBeVisible();
  await page.getByRole('button', { name: 'Find my beast' }).click();
}

test('a birthday and a place hatch a beast, and neither reaches the link @mobile', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/beast/');
  await expect(page.getByRole('button', { name: 'Find my beast' })).toBeDisabled();
  await play(page);

  await expect(page.getByRole('heading', { name: 'Which one is yours?' })).toBeFocused();
  await page.getByRole('button', { name: 'Just show me' }).click();
  const card = page.getByRole('img', { name: /^Birthday Beast card/ });
  await expect(card).toBeVisible();
  await expect(page.getByText(/29 February \d{4}, about \d+ km|29 February \d{4}, less than 1 km/)).toBeVisible();

  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^My birthday beast is .* What’s yours\? http:\/\/[^ ]+\/beast\/\?species=\d+$/);
  expect(copied).not.toMatch(/London|February/);
  expect(new URL(page.url()).search).toBe('');

  await page.getByRole('switch', { name: /Print my birthday/ }).click();
  await expect(card).toBeVisible();
  await page.getByRole('button', { name: 'Find someone else’s beast' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Birthday Beast' })).toBeFocused();
});

test('wrong guesses crack the egg until the right one hatches it', async ({ page }) => {
  await page.goto('/beast/');
  await play(page);
  await expect(page.getByRole('heading', { name: 'Which one is yours?' })).toBeVisible();
  const card = page.getByRole('img', { name: /^Birthday Beast card/ });
  const options = page.locator('.option');
  for (let index = 0; index < (await options.count()); index++) {
    await options.nth(index).click();
    await expect(card.or(options.nth(index).getByText('Not this one'))).toBeVisible();
    if (await card.isVisible()) break;
  }
  await expect(card).toBeVisible();
});

test('a shared link shows the friend’s beast, then asks for yours', async ({ page }) => {
  await page.goto('/beast/?species=2490719');
  await expect(page.getByRole('heading', { name: 'Your friend’s beast is a Common Blackbird' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find my beast' })).toBeVisible();
  await expectNoViolations(page);
});

test('the guess and the card have no axe violations in either theme', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/beast/');
  await play(page);
  await expect(page.getByRole('heading', { name: 'Which one is yours?' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Just show me' }).click();
  await expect(page.getByRole('img', { name: /^Birthday Beast card/ })).toBeVisible();
  await expectNoViolations(page);
});
