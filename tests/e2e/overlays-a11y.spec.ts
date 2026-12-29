/** Accessibility scans of what opens over a page (panels, dialogs, sheets) and of the phone layouts, in both themes. */
import type { Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { chooseMode, expect, test } from './fixtures';
import { BRITAIN_VIEW, mapWithCells } from './map';

const CELL = `/?taxon=212&${BRITAIN_VIEW}&hex=-1.5000,52.5000&panel=hex`;
const DRAWING_MS = 30_000;

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

test('a cell’s species, its records and an open photo have no axe violations', async ({ page }) => {
  // Many scans, which overrun the default limit on a CI runner.
  test.slow();
  await page.goto(CELL);
  await expect(page.getByRole('list', { name: 'Species' }).getByText('Common Blackbird').first()).toBeVisible();
  await expectNoViolations(page);

  await page.getByRole('tab', { name: 'Records' }).click();
  const row = page.getByRole('table', { name: 'Records' }).locator('tbody tr').first().getByRole('button').first();
  await row.click();
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  await expectNoViolations(page);

  await page.getByRole('button', { name: /^Enlarge photo, 1 of/ }).click();
  await expect(page.getByRole('dialog', { name: /photos$/ })).toBeVisible();
  await expectNoViolations(page, '.lightbox');
});

test('Near me with an area has no axe violations', async ({ page }) => {
  await page.goto('/?near=1&at=51.507,-0.128&r=2');
  await expect(page.getByRole('list', { name: 'Species' }).getByText('Common Blackbird').first()).toBeVisible();
  await expectNoViolations(page);
});

test('Dots’ title screen, card, panel, groups and Settings have no axe violations', async ({ page }) => {
  test.slow();
  await page.goto('/?dots=1');
  await expect(page.getByRole('button', { name: 'Look around' })).toBeVisible();
  await expectNoViolations(page);

  await page.goto(`/?dots=1&${BRITAIN_VIEW}`);
  const { centre } = await mapWithCells(page);
  await page.mouse.click(centre.x, centre.y);
  await expect(page.getByTestId('dot-card').getByRole('link')).toBeVisible();
  await expectNoViolations(page);

  await page.goto('/?dots=1&view=-1.50,52.50,13.0');
  await mapWithCells(page);
  await page.mouse.click(centre.x, centre.y);
  await expect(page.getByRole('tab', { name: 'Sources' })).toBeVisible();
  await expectNoViolations(page);
  for (const name of ['Group', 'Settings']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expectNoViolations(page);
  }
});

test('the share dialog has no axe violations', async ({ page }) => {
  test.setTimeout(2 * DRAWING_MS);
  await page.goto('/?near=1&at=51.507,-0.128&r=2');
  await page.getByRole('button', { name: 'Share this view' }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this view' });
  await expect(dialog.getByText('Ready', { exact: true })).toBeVisible({ timeout: DRAWING_MS });
  await expectNoViolations(page, '.share-card');
});

test('each filter group and Settings have no axe violations', async ({ page }) => {
  // Many scans, which overrun the default limit on a CI runner.
  test.slow();
  await page.goto('/');
  for (const group of ['What', 'Where', 'When', 'How recorded']) {
    await test.step(group, async () => {
      await page.getByRole('button', { name: group, exact: true }).click();
      await expect(page.locator('#filter-flyout')).toContainText(/\w/);
      // The months show as "Jan" and are named "January", which axe takes for another word.
      await expectNoViolations(page, '#filter-flyout', group === 'When' ? ['label-content-name-mismatch'] : []);
    });
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Go to search results' })).toBeVisible();
  await expectNoViolations(page);
});

test('a pinned Analyse cell has no axe violations', async ({ page }) => {
  await page.goto(`/?analyse=1&ak=2490719&${BRITAIN_VIEW}`);
  const { centre } = await mapWithCells(page);
  await page.mouse.click(centre.x, centre.y);
  await expect(page.getByRole('img', { name: /^Records by month/ })).toBeVisible();
  await expectNoViolations(page);
});

test.describe('for a first visit', () => {
  test.use({ showTour: true });

  test('the welcome card and a tour step have no axe violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('dialog', { name: 'Welcome to Taxonomap' })).toBeVisible();
    await expectNoViolations(page);
    await page.getByRole('button', { name: /^Take the tour/ }).click();
    await expect(page.getByRole('dialog', { name: 'Every hex contains records' })).toBeVisible();
    await expectNoViolations(page);
  });
});

/** Each phone layout: how to reach it, ready to scan. */
const PHONE_LAYOUTS: Record<string, (page: Page) => Promise<void>> = {
  'the map and its filters sheet': async (page) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: /Filters/ })).toBeVisible();
    await expectNoViolations(page);
    await page.getByRole('button', { name: /Filters/ }).click();
    await expect(page.getByRole('region', { name: 'Filters', exact: true })).toBeVisible();
  },
  'the tree and its details sheet': async (page) => {
    await page.goto('/tree?focus=729');
    await expect(page.getByRole('group', { name: /^Blocks of/ })).toBeVisible();
    await expectNoViolations(page);
    await page.getByRole('button', { name: 'Details' }).click();
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
  },
  'Analyse’s list and a species': async (page) => {
    await page.goto('/');
    await chooseMode(page, 'Analyse');
    await expect(page.getByRole('list', { name: 'Species' })).toBeVisible();
    await expectNoViolations(page);
    await page.goto('/?analyse=1&ak=2490719');
    await expect(page.getByRole('group', { name: 'Records by month' })).toBeVisible();
  },
};

for (const [layout, open] of Object.entries(PHONE_LAYOUTS)) {
  test(`on a phone, ${layout} have no axe violations`, { tag: '@mobile' }, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'desktop pages are scanned in a11y.spec.ts');
    // Up to four scans over two pages, which come near the default limit on a CI runner.
    test.slow();
    await open(page);
    await expectNoViolations(page);
  });
}
