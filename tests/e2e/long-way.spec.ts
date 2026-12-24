/** The Long Way: a run from setting off to its story, races, runs picked up again, and the keyboard. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const PAGE = '/play/long-way/';
/** More choices than any run holds. */
const MOST_CHOICES = 400;

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The weather is the day's, so a fixed date plays the same run every time.
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00'));
});

const panel = (page: Page) => ({
  roam: page.getByRole('region', { name: 'Where next' }),
  stop: page.getByRole('region', { name: 'This stop' }),
  happening: page.getByRole('region', { name: 'Something happens' }),
  lesson: page.getByRole('region', { name: 'Something learnt' }),
  story: page.getByRole('heading', { name: /^The story of/ }),
});

async function setOff(page: Page, name: string): Promise<void> {
  await page.getByLabel(/^Name your/).fill(name);
  await page.getByRole('button', { name: 'Set off' }).click();
  await expect(panel(page).stop).toBeVisible();
}

/** Goes to a suggested place. */
async function goOn(page: Page): Promise<void> {
  const { roam, stop } = panel(page);
  if (await stop.isVisible()) await stop.getByRole('button', { name: 'Set off' }).click();
  await roam.getByRole('listitem').getByRole('button').first().click();
  await roam.getByRole('button', { name: /energy, \d+ days/ }).click();
}

/** Eats only when hungry, and otherwise takes the first of whatever is on offer, until the run is over. */
async function playToTheEnd(page: Page): Promise<void> {
  const { roam, stop, happening, lesson, story } = panel(page);
  const energy = page.getByRole('meter', { name: 'Energy' });
  for (let choice = 0; choice < MOST_CHOICES; choice++) {
    await expect(roam.or(stop).or(happening).or(lesson).or(story)).toBeVisible();
    if (await story.isVisible()) return;
    const isFed = Number(await energy.getAttribute('aria-valuenow')) > 30;
    if ((await roam.isVisible()) || (isFed && (await stop.isVisible()))) await goOn(page);
    else await stop.or(happening).or(lesson).getByRole('listitem').getByRole('button').first().click();
  }
  throw new Error('The run never ended');
}

test('a run ends in a story, a score and a link to race it', { tag: '@mobile' }, async ({ page, context }) => {
  test.slow(); // Dozens of choices.
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(PAGE);
  await setOff(page, 'Pip');
  await expect(page.getByRole('meter', { name: 'Energy' })).toBeVisible();
  await expectNoViolations(page);
  await playToTheEnd(page);

  await expect(page.getByText(/[\d,]+ points\./)).toBeVisible();
  await expect(page.getByRole('img', { name: /^Pip .*the route on a globe$/ })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Copy the link' }).click();
  await expect(page.getByText('Link copied. Whoever opens it races you.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());

  // The friend who opens it sees who they are up against, and who won.
  await page.goto('about:blank');
  await page.goto(copied.slice(copied.indexOf('http')));
  await expect(page.getByText(/^Pip (made|ran|was)/)).toBeVisible();
  await setOff(page, 'Rival');
  await playToTheEnd(page);
  await expect(page.getByText('Level with Pip.')).toBeVisible();
});

test('a run is picked up where it was left', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('radio', { name: /Leatherback/ }).check({ force: true });
  await setOff(page, 'Shelly');
  await goOn(page);
  await expect(panel(page).stop.or(panel(page).happening)).toBeVisible();
  const shown = await page.getByRole('heading', { level: 2 }).first().innerText();
  await page.reload();
  await page.getByRole('button', { name: /^Carry on with Shelly/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: shown })).toBeVisible();
  await page.getByRole('button', { name: 'Leave this journey' }).click();
  await expect(page.getByRole('button', { name: /^Carry on with Shelly/ })).toBeVisible();
});

test('the globe is played with the keyboard', async ({ page }) => {
  await page.goto(PAGE);
  await setOff(page, 'Pip');
  const { roam, stop } = panel(page);
  await stop.getByRole('button', { name: 'Set off' }).click();
  await page.getByRole('application', { name: /^Globe/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(roam.getByRole('button', { name: /energy, \d+ days/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(roam).toBeHidden();
});

test('a world that does not load can be tried again', async ({ page }) => {
  await page.route('**/data/long-way/world.json', (route) => route.abort());
  await page.goto(PAGE);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await page.unroute('**/data/long-way/world.json');
  await retry.click();
  await expect(page.getByRole('button', { name: 'Set off' })).toBeEnabled();
});
