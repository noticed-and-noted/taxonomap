import type { Page } from '@playwright/test';
import boards from '../../src/data/four-of-a-kind/boards.json' with { type: 'json' };
import { expectNoViolations } from './axe';
import { expect, openSiteMenu, test } from './fixtures';

const GAME = '/play/four-of-a-kind/';
const board = boards[0]!;
const answers = board.map((group) => group.tiles.map((tile) => tile.label));

/** Picks four tiles and submits them. */
async function guess(page: Page, labels: readonly string[]) {
  const grid = page.getByRole('group', { name: 'Species to sort' });
  for (const label of labels) await grid.getByRole('button', { name: label, exact: true }).click();
  await page.getByRole('button', { name: 'Submit' }).click();
}

test('a board is solved group by group, each lighting up on the map', { tag: '@mobile' }, async ({ page }) => {
  await page.goto(`${GAME}?board=1`);
  await guess(page, [...answers[0]!.slice(0, 3), answers[1]![0]!]);
  await expect(page.getByText('So close: three of those go together.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();

  const tiles = page.waitForRequest((request) => request.url().includes(`taxonKey=${board[0]!.tiles[0]!.key}`));
  await guess(page, answers[0]!);
  await tiles;
  await expect(page.getByRole('heading', { name: board[0]!.title })).toBeVisible();
  await expect(page.getByRole('button', { name: `Show on the map: ${board[0]!.title}` })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  for (const labels of answers.slice(1)) await guess(page, labels);
  await expect(page.getByRole('heading', { name: 'Solved with 1 mistake' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Fox Moth' })).toHaveAttribute('href', /\?panel=about&taxon=\d+$/);
  await expectNoViolations(page);
});

test('today’s board is kept over a reload, and a loss shows the answers', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T12:00:00'));
  await page.goto(GAME);
  await expectNoViolations(page);
  await guess(page, [...answers[0]!.slice(0, 3), answers[1]![0]!]);
  await page.reload();
  await expect(page.getByText('3 mistakes left')).toBeAttached();
  for (const label of answers[1]!.slice(1)) {
    await guess(page, [...answers[0]!.slice(0, 3), label]);
    const clear = page.getByRole('button', { name: 'Clear' });
    if (await clear.isVisible()) await clear.click();
  }
  await expect(page.getByRole('heading', { name: 'Not this time' })).toBeVisible();
  await expect(page.getByText('Missed')).toHaveCount(4);
  await expect(page.getByText(/Streak 1 · Solved 0 of 1/)).toBeVisible();
});

test('the map’s own filters come back after a game', async ({ page }) => {
  await page.goto('/?taxon=212');
  await openSiteMenu(page);
  await page.getByRole('link', { name: 'Four of a Kind' }).click();
  await expect(page.getByRole('group', { name: 'Species to sort' })).toBeVisible();
  await openSiteMenu(page);
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(page).toHaveURL(/taxon=212(&|$)/);
});
