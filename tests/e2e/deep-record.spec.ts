/** Deep Record: playing the first day's dive to the end. */
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

test('a dive scores answers, forgives wrong ones, survives a reload and ends in a result to copy @mobile', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.clock.setFixedTime(new Date('2026-12-24T12:00:00'));
  await page.goto('/play/deep-record/');
  await page.getByRole('switch', { name: 'Timer' }).click();
  await page.getByRole('button', { name: 'Start the dive' }).click();

  const box = page.getByRole('textbox', { name: /^Name / });
  await expect(page.getByLabel('Name a wild mammal recorded in the UK')).toBeFocused();
  await box.fill('unicorn');
  await box.press('Enter');
  await expect(page.getByText('“unicorn” isn’t on the list')).toBeVisible();
  await box.fill('bat');
  await box.press('Enter');
  await expect(page.getByText('Which “bat”?')).toBeVisible();
  await box.fill('walrus');
  await box.press('Enter');
  await expect(page.getByRole('heading', { name: 'Walrus' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'See them on the map' })).toHaveAttribute('href', /taxon=5218819/);
  await expectNoViolations(page);

  await page.reload();
  await page.getByRole('button', { name: 'Carry on from question 2' }).click();
  for (let question = 2; question <= 5; question++) {
    await page.getByRole('button', { name: 'Skip this question' }).click();
    await expect(page.getByRole('heading', { name: 'No dive this time' })).toBeVisible();
    await page.getByRole('button', { name: question < 5 ? 'Next question' : 'See your dive' }).click();
  }

  await expect(page.getByRole('heading', { name: /^You dived [\d,]+ m$/ })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Copy result' }).click();
  await expect(page.getByText('Copied.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^Deep Record #1: [\d,]+ m \(no timer\)\n.*🫧🫧🫧🫧\nhttp.*\/play\/deep-record\/$/u);
  expect(copied).not.toContain('Walrus');
});

test('the clock ends a question', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-24T12:00:00') });
  await page.goto('/play/deep-record/');
  await page.getByRole('button', { name: 'Start the dive' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.clock.runFor(31_000);
  await expect(page.getByRole('heading', { name: 'No dive this time' })).toBeVisible();
});
