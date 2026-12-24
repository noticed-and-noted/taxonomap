/** The header search as a way round the app: its modes, pages and recent searches. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

const searchBox = (page: Page) => page.getByRole('combobox', { name: 'Search species, places or pages' });
const goToRow = (page: Page, name: RegExp) => page.getByRole('group', { name: 'Go to' }).getByRole('option', { name });

test('the empty search lists the modes and pages, and goes to them', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/');
  await searchBox(page).click();
  await expect(goToRow(page, /^Explore\s*\(you’re here\)/)).toBeVisible();
  await goToRow(page, /^Richness/).click();
  await expect(page).toHaveURL(/analyse=1&atab=richness/);
  await expect(page.getByRole('listbox')).toBeHidden();

  await searchBox(page).click();
  await goToRow(page, /^Tree of Life/).click();
  await expect(page).toHaveURL(/\/tree\/?$/);
  await searchBox(page).click();
  await expect(goToRow(page, /^Tree of Life\s*\(you’re here\)/)).toBeVisible();
  await goToRow(page, /^Near me/).click();
  await expect(page).toHaveURL(/\/\?near=1$/);
});

test('the shortcut opens the search, and the arrows and Enter pick a mode', async ({ page }) => {
  await page.goto('/');
  // The hint shows once the search is listening.
  await expect(page.locator('.shortcut-hint')).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(searchBox(page)).toBeFocused();
  // Explore is where the map is, so the highlight starts past it.
  await expect(goToRow(page, /^Near me/)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\?analyse=1$/);
  await page.goBack();
  await expect(page).not.toHaveURL(/analyse/);
});

test('typing a page’s name or a related word lists it first', async ({ page }) => {
  await page.goto('/');
  await searchBox(page).fill('migration');
  const pages = page.getByRole('group', { name: 'Modes and pages' });
  await expect(pages.getByRole('option')).toHaveText(/^Time series/);
  await searchBox(page).fill('tree');
  await expect(pages.getByRole('option')).toHaveText(/^Tree of Life/);
  await searchBox(page).press('Enter');
  await expect(page).toHaveURL(/\/tree\/?$/);
});

test('picks come back as recent searches, on this and later visits', { tag: '@mobile' }, async ({ page }, info) => {
  await page.goto('/');
  await searchBox(page).fill('european robin');
  await page
    .getByRole('option', { name: /^European Robin/i })
    .first()
    .click();
  await expect(page).toHaveURL(/taxon=2492462/);
  await page.goto('/');
  await searchBox(page).click();
  const recent = page.getByRole('group', { name: 'Recent' }).getByRole('option', { name: /^European Robin/i });
  await expect(recent).toBeVisible();
  if (info.project.name === 'mobile') {
    // A first tap previews it, as a result's does.
    await recent.tap();
    await expect(page.getByRole('region', { name: /^Preview: European Robin/ })).toBeInViewport();
    await recent.tap();
  } else await recent.click();
  await expect(page).toHaveURL(/taxon=2492462/);
});

test('a recent species is previewed, and opens from there', async ({ page }) => {
  await page.addInitScript(() => {
    const taxon = { key: 2492462, scientificName: 'Erithacus rubecula', commonName: 'European Robin', rank: 'SPECIES' };
    const place = { name: 'Kenya', detail: 'Country', lng: 37.9, lat: 0.02 };
    const recent = [
      { kind: 'taxon', taxon },
      { kind: 'place', place },
    ];
    localStorage.setItem('recent-searches', JSON.stringify(recent));
  });
  const robin = page.getByRole('region', { name: /^Preview: European Robin/ });
  await page.goto('/');
  await searchBox(page).click();
  await expect(robin).toBeHidden();
  await page.getByRole('option', { name: /^European Robin/i }).hover();
  await expect(robin).toContainText('records');
  // Places have no preview.
  await searchBox(page).press('ArrowDown');
  await expect(robin).toBeHidden();
  await searchBox(page).press('ArrowUp');
  await expect(robin).toBeVisible();
  await searchBox(page).press('Alt+2');
  await expect(page).toHaveURL(/ak=2492462&analyse=1/);

  await searchBox(page).click();
  await page.getByRole('option', { name: /^European Robin/i }).hover();
  await searchBox(page).press('Control+Enter');
  await expect(page).toHaveURL(/panel=about/);
});

test('the open search has no axe violations', { tag: '@mobile' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const place = { name: 'Kenya', detail: 'Country', lng: 37.9, lat: 0.02 };
    localStorage.setItem('recent-searches', JSON.stringify([{ kind: 'place', place }]));
  });
  await page.goto('/');
  await searchBox(page).click();
  await expect(page.getByRole('option', { name: /^Kenya/ })).toBeVisible();
  await expectNoViolations(page, '.omnibox');
  await searchBox(page).fill('tree');
  await expect(page.getByRole('group', { name: 'Modes and pages' })).toBeVisible();
  await expectNoViolations(page, '.omnibox');
});

test('rank tags line up at the right edge, each after its record count', async ({ page }) => {
  await page.goto('/');
  await searchBox(page).fill('robin');
  const row = page.getByRole('option', { name: /^European Robin/i }).first();
  await expect(row).toHaveText(/\dM?\s*Species$/);
  const genus = page.getByRole('option', { name: /Genus$/ }).first();
  const rightOf = async (option: typeof row) => {
    const box = await option.locator('.dot-tag').boundingBox();
    return box!.x + box!.width;
  };
  expect(await rightOf(row)).toBeCloseTo(await rightOf(genus), 0);
});

const openIn = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Open in' }).getByRole('button', { name, exact: true });

/** Searches for some text and waits for a result's preview. */
async function preview(page: Page, text: string, name: RegExp) {
  await searchBox(page).fill(text);
  await expect(page.getByRole('region', { name })).toBeVisible();
}

test('a result opens in any mode, from any other', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/');
  await preview(page, 'erithacus rubecula', /^Preview: European Robin/);
  await openIn(page, 'Time series').click();
  await expect(page).toHaveURL(/ak=2492462&analyse=1/);
  await preview(page, 'aves', /^Preview: Birds/);
  await openIn(page, 'Richness').click();
  await expect(page).toHaveURL(/atab=richness&rg=Aves\.class\./);
  await preview(page, 'erithacus rubecula', /^Preview: European Robin/);
  await expect(openIn(page, 'Richness')).toHaveCount(0);
  await openIn(page, 'Tree of Life').click();
  await expect(page).toHaveURL(/\/tree\/\?focus=2492462/);
  await preview(page, 'erithacus rubecula', /^Preview: European Robin/);
  await openIn(page, 'Explore').click();
  await expect(page).toHaveURL(/\/\?(.*&)?taxon=2492462/);
  await expect(page).not.toHaveURL(/analyse/);
});

test('Enter opens a result in the mode you are in', async ({ page }) => {
  await page.goto('/?analyse=1');
  await preview(page, 'erithacus rubecula', /^Preview: European Robin/);
  await searchBox(page).press('Enter');
  await expect(page).toHaveURL(/ak=2492462&analyse=1/);
  await expect(page).not.toHaveURL(/taxon=/);
});

test('a group Richness has no map of can’t open there', async ({ page }) => {
  await page.goto('/');
  await preview(page, 'erithacus', /^Preview: /);
  await expect(openIn(page, 'Richness')).toHaveAttribute('aria-disabled', 'true');
});

test('Alt and a number opens the preview’s other choices', async ({ page }) => {
  await page.goto('/');
  await preview(page, 'erithacus rubecula', /^Preview: European Robin/);
  await searchBox(page).press('Alt+2');
  await expect(page).toHaveURL(/ak=2492462&analyse=1/);
  // In Time series, that comes first and Explore second.
  await preview(page, 'turdus philomelos', /^Preview: Song Thrush/);
  await searchBox(page).press('Alt+2');
  await expect(page).toHaveURL(/taxon=2490680/);
  // Straight after typing, it opens what is typed, not the result still on screen.
  await preview(page, 'erithacus rubecula', /^Preview: European Robin/);
  await searchBox(page).fill('turdus philomelos');
  await searchBox(page).press('Alt+4');
  await expect(page).toHaveURL(/panel=about&taxon=2490680/);
});

test('Alt and a number does nothing for a choice that can’t open', async ({ page }) => {
  await page.goto('/');
  await preview(page, 'erithacus', /^Preview: /);
  await expect(openIn(page, 'Richness')).toHaveAttribute('aria-disabled', 'true');
  await searchBox(page).press('Alt+2');
  await searchBox(page).press('Alt+9');
  await expect(openIn(page, 'Richness')).toBeVisible();
  await expect(searchBox(page)).toHaveValue('erithacus');
});
