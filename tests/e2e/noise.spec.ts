/** What On Earth Was That?: a round from noise to pin, a whole game to its challenge, and its accessibility. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const FIRST_LINK = '/what-on-earth/?pack=abc123&beat=4000';

const answers = (page: Page) => page.getByRole('region', { name: 'What on earth was that?' }).getByRole('listitem');

test('a noise is guessed, then pinned, and gives nothing away before the guess @mobile', async ({ page }) => {
  await page.goto(FIRST_LINK);
  await expect(page.getByText('4,000 to beat')).toBeVisible();
  await expect(answers(page)).toHaveCount(4);
  await expect(page.getByRole('link', { name: /©/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Play sound' }).click();
  await expect(page.getByRole('button', { name: 'Pause sound' })).toBeVisible();

  await answers(page).first().getByRole('button').click();
  await expect(page.getByText('It was this')).toBeVisible();
  const check = page.getByRole('button', { name: 'It lives here' });
  await expect(check).toBeDisabled();
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(async () => {
    await page.getByTestId('noise-globe').click();
    await expect(check).toBeEnabled({ timeout: 500 });
  }).toPass();
  await check.click();
  await expect(page.getByText(/Your pin was/)).toBeVisible();
  await page.getByRole('button', { name: 'Next noise' }).click();
  await expect(page.getByText('Noise 2 of 5')).toBeVisible();
});

test('a whole game ends in a challenge that names no animal', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await page.goto(FIRST_LINK);
  for (let round = 1; round <= 5; round++) {
    await expect(page.getByText(`Noise ${round} of 5`)).toBeVisible();
    await answers(page).first().getByRole('button').click();
    await page.getByRole('button', { name: 'Skip the pin' }).click();
    await page.getByRole('button', { name: round < 5 ? 'Next noise' : 'See the damage' }).click();
  }
  await expect(page.getByText(/Your friend wins by/)).toBeVisible();
  await page.getByRole('button', { name: 'Challenge a friend' }).click();
  await expect(page.getByText('Copied.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^What On Earth Was That\?\n[\d,]+ \/ 5,000 · .+\n.+\nhttp.+pack=abc123&beat=\d+$/);

  await page.getByRole('button', { name: 'Five more noises' }).click();
  await expect(page.getByText('Noise 1 of 5')).toBeVisible();
  await expect(page).not.toHaveURL(/abc123/);
});

test('the game has no axe violations in either theme', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(FIRST_LINK);
  await expect(answers(page)).toHaveCount(4);
  await expectNoViolations(page);
  await answers(page).first().getByRole('button').click();
  await page.getByRole('button', { name: 'Skip the pin' }).click();
  await expect(page.getByText('No pin this time.')).toBeVisible();
  await expectNoViolations(page);
});
