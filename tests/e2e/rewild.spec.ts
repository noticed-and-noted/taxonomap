/** Rewild: a run from bare ground to its picture, visiting a friend's valley, runs picked up again, and a failed load. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const PAGE = '/play/rewild/';
/** More turns than any run holds. */
const MOST_TURNS = 400;

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The weather is the day's, so a fixed date plays the same run every time.
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00'));
});

async function start(page: Page, name: string): Promise<void> {
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: /^Start in/ }).click();
  await expect(page.getByRole('button', { name: 'Next year' })).toBeVisible();
}

/** Brings back the first species the valley is ready for. */
async function bringBack(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: /Ready to come back/ })
    .first()
    .click();
  await page.getByRole('button', { name: /^Bring back for/ }).click();
  await page.getByRole('button', { name: 'Back to the list' }).click();
}

/** Lets the years run, answering whatever comes up with what is free, until the valley's 50 years are over. */
async function playToTheEnd(page: Page): Promise<void> {
  const choice = page.getByRole('region').filter({ has: page.locator('#rewild-choice') });
  const letRun = page.getByRole('button', { name: 'Let it run' });
  const end = page.getByRole('button', { name: 'Invite a friend' });
  for (let turn = 0; turn < MOST_TURNS; turn++) {
    await expect(choice.or(letRun).or(end)).toBeVisible();
    if (await end.isVisible()) return;
    if (await letRun.isVisible()) await letRun.click();
    else await choice.getByRole('button').and(page.locator(':enabled')).last().click();
  }
  throw new Error('The run never ended');
}

test('a run ends in a picture, a score and a link to visit it', { tag: '@mobile' }, async ({ page, context }) => {
  test.slow(); // Dozens of turns.
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(PAGE);
  await start(page, 'Ada');
  await bringBack(page);
  await bringBack(page);
  await page.getByRole('tab', { name: /Living here/ }).click();
  await expect(page.getByRole('tabpanel').getByRole('button')).toHaveCount(2);
  await expectNoViolations(page);
  await playToTheEnd(page);

  await expect(page.getByRole('heading', { name: 'Ada’s Lamar Valley' })).toBeVisible();
  await expect(page.getByText(/[\d,]+ points\./)).toBeVisible();
  await expect(page.getByRole('img', { name: 'A picture of Ada’s Lamar Valley in year 50' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Copy the link' }).click();
  await expect(page.getByText(/^Link copied\./)).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const score = await page.getByText(/[\d,]+ points\./).innerText();

  // The friend who opens it sees the same valley, can look back through it, and can take it on.
  await page.goto('about:blank');
  await page.goto(copied.slice(copied.indexOf('http')));
  await expect(page.getByText('You’re visiting')).toBeVisible();
  await expect(page.getByText(score.split(' ')[0]!)).toBeVisible();
  await page.getByRole('slider', { name: 'Year' }).fill('100');
  await expect(page.getByText('50 years alone')).toBeVisible();
  await page.getByRole('button', { name: 'Take on the same valley' }).click();
  await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
  await start(page, 'Rival');
});

test('a run is picked up where it was left', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('radio', { name: /Glen Affric/ }).check({ force: true });
  await start(page, 'Ada');
  await bringBack(page);
  await page.getByRole('button', { name: 'Next year' }).click();
  await expect(page.getByText('Year 1 of 50')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /^Carry on in Glen Affric/ }).click();
  await expect(page.getByText('Year 1 of 50')).toBeVisible();
  await page.getByRole('button', { name: 'Leave this valley' }).click();
  await expect(page.getByRole('button', { name: /^Carry on in Glen Affric/ })).toBeVisible();
});

test('the food web leads from one species to the next', async ({ page }) => {
  await page.goto(PAGE);
  await start(page, 'Ada');
  await page.getByText('Food web', { exact: true }).click();
  await page.getByRole('button', { name: 'Grey wolf, not here' }).click();
  await expect(page.getByRole('region', { name: 'Grey wolf' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('region', { name: 'Grey wolf' }).getByRole('button', { name: /^Elk/ }).click();
  await expect(page.getByRole('region', { name: 'Elk' })).toBeVisible();
});

test('a link that leads nowhere says so', async ({ page }) => {
  await page.goto(`${PAGE}#valley=1~lamar~7~zz~Ada`);
  await expect(page.getByText(/That link doesn’t lead to a valley/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start in Lamar Valley' })).toBeEnabled();
});

test('a valley that does not load can be tried again', async ({ page }) => {
  await page.route('**/data/rewild/lamar.json', (route) => route.abort());
  await page.goto(PAGE);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await page.unroute('**/data/rewild/lamar.json');
  await retry.click();
  await expect(page.getByRole('button', { name: 'Start in Lamar Valley' })).toBeEnabled();
});
