/** The share card: a still of the map (PNG or another format), framed by dragging its preview, and a GIF of Analyse's months (see fixtures.ts). */
import type { Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { BRITAIN_VIEW } from './map';

/** Drawing waits for every tile, so it can take a while on a slow machine. */
const MAKING_MS = 30_000;

// A journey makes up to three images, each allowed MAKING_MS: the default 30 s budget ran out on CI's software WebGL.
test.describe.configure({ timeout: 3 * MAKING_MS });

/** Opens the map's share card and waits for its first image. */
async function openReadyShare(page: Page) {
  await page.goto('/');
  await openMapShare(page);
  const dialog = page.getByRole('dialog', { name: 'Share this view' });
  const ready = dialog.getByText('Ready', { exact: true });
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
  return { dialog, ready };
}

test('the share dialog downloads a PNG, then a JPG, and Escape closes it', { tag: '@mobile' }, async ({ page }) => {
  const { dialog, ready } = await openReadyShare(page);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download PNG' }).click();
  expect((await download).suggestedFilename()).toBe('taxonomap-all-recorded-life.png');

  // Every browser writes JPG, which then names the file.
  await dialog.getByRole('button', { name: 'Settings' }).click();
  await dialog.getByText('JPG', { exact: true }).click();
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
  const jpgDownload = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download JPG' }).click();
  expect((await jpgDownload).suggestedFilename()).toBe('taxonomap-all-recorded-life.jpg');

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Share this view' })).toBeFocused();
});

test('dragging the preview or a new title makes the image again, leaving the page map be', async ({ page }) => {
  const { dialog, ready } = await openReadyShare(page);
  const pageView = new URL(page.url()).searchParams.get('view');
  const preview = (await dialog.getByRole('region', { name: /^Image preview map/ }).boundingBox())!;
  await page.mouse.move(preview.x + preview.width / 2, preview.y + preview.height / 2);
  await page.mouse.down();
  await page.mouse.move(preview.x + preview.width / 4, preview.y + preview.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(dialog.getByRole('button', { name: 'Download PNG' })).toBeDisabled();
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
  expect(new URL(page.url()).searchParams.get('view')).toBe(pageView);

  // Escape ends the title's edit, not the dialog.
  await dialog.getByLabel('Image title').fill('My patch');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Download PNG' })).toBeDisabled();
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
});

test(
  'the image has a shape, size and theme of its own, leaving the page’s theme be',
  { tag: '@mobile' },
  async ({ page }) => {
    const { dialog, ready } = await openReadyShare(page);
    // The shape sits outside Settings, which open for the rest.
    await dialog.getByText('Square', { exact: true }).click();
    await dialog.getByRole('button', { name: 'Settings' }).click();
    await expect(dialog.getByText('1080 × 1080').first()).toBeVisible();
    // High doubles the pixels shown.
    await dialog.getByText('High', { exact: true }).click();
    await expect(dialog.getByText('2160 × 2160').first()).toBeVisible();
    await dialog.getByText('Large', { exact: true }).click();
    await dialog.getByText('Light', { exact: true }).click();
    await expect(dialog.locator('[data-theme="light"]')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(ready).toBeVisible({ timeout: MAKING_MS });
  },
);

test('Custom takes a width and height, kept in ratio until unlinked', async ({ page }) => {
  const { dialog, ready } = await openReadyShare(page);
  await dialog.getByText('Square', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Settings' }).click();
  await dialog.getByText('Custom', { exact: true }).click();
  const width = dialog.getByRole('spinbutton', { name: 'Width in pixels' });
  const height = dialog.getByRole('spinbutton', { name: 'Height in pixels' });
  await width.fill('900');
  await width.press('Enter');
  await expect(height).toHaveValue('900');
  await dialog.getByRole('button', { name: 'Keep width and height in ratio' }).click();
  await height.fill('600');
  await height.press('Enter');
  await expect(width).toHaveValue('900');
  await expect(dialog.getByText('900 × 600').first()).toBeVisible();
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
});

test('a hexagon picked on the preview shows its species, until it is unselected', async ({ page }) => {
  await page.goto(`/?taxon=212&${BRITAIN_VIEW}`);
  await openMapShare(page);
  const dialog = page.getByRole('dialog', { name: 'Share this view' });
  await expect(dialog.getByText('Ready', { exact: true })).toBeVisible({ timeout: MAKING_MS });
  const map = dialog.getByRole('region', { name: /^Image preview map/ });
  const { width, height } = (await map.boundingBox())!;
  await map.click({ position: { x: width * 0.3, y: height * 0.6 } });
  await expect(dialog.getByText('The selected hexagon stays in view.')).toBeVisible();
  await expect(dialog.getByText('Ready', { exact: true })).toBeVisible({ timeout: MAKING_MS });
  await dialog.getByRole('button', { name: 'Unselect hex' }).click();
  await expect(dialog.getByText('Select a hexagon to show its species.')).toBeVisible();
  // The page has no cell selected throughout.
  await expect(page).not.toHaveURL(/hex=/);
});

test('Copy link copies the page’s address, and says when it can’t', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { dialog } = await openReadyShare(page);
  const copy = dialog.getByRole('button', { name: 'Copy link' });
  await copy.click();
  await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await expect(copy).toBeVisible();
  await copy.click();
  await expect(dialog.getByText('Couldn’t copy the link').first()).toBeVisible();
});

test('the share button appears once Near me has an area and Analyse a species', async ({ page }) => {
  const shareButton = page.getByRole('button', { name: 'Share this view' });
  for (const [empty, picked] of [
    ['/?near=1', '/?near=1&at=51.507,-0.128&r=2'],
    ['/?analyse=1', '/?analyse=1&ak=2490719'],
  ] as const) {
    await page.goto(empty);
    await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible();
    await expect(shareButton).toHaveCount(0);
    await page.goto(picked);
    await expect(shareButton).toBeEnabled();
  }
});

test("Near me's preview moves, keeping the area in view", async ({ page }) => {
  await page.goto('/?near=1&at=51.507,-0.128&r=2');
  await page.getByRole('button', { name: 'Share this view' }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this view' });
  const ready = dialog.getByText('Ready', { exact: true });
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
  await expect(dialog.getByText('The image and link both show this location.')).toBeVisible();
  await expect(dialog.getByText('Your area stays in view.')).toBeVisible();

  // A drag far past the area moves the map only as far as keeps it in view, and makes the image again.
  const download = dialog.getByRole('button', { name: 'Download PNG' });
  await noteDisabled(download);
  const preview = (await dialog.getByRole('region', { name: /^Image preview map/ }).boundingBox())!;
  await page.mouse.move(preview.x + preview.width * 0.4, preview.y + preview.height / 2);
  await page.mouse.down();
  await page.mouse.move(preview.x + 2, preview.y + preview.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(download).toHaveAttribute('data-was-disabled', 'yes');
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
  // The page's own pin stays put.
  expect(new URL(page.url()).searchParams.get('at')).toBe('51.507,-0.128');
});

test("Analyse makes a GIF of the species' months without moving the page's month", async ({ page }) => {
  await page.goto('/?analyse=1&ak=2490719&am=3');
  await page.getByRole('button', { name: 'Share this view' }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this view' });
  await expect(dialog.getByRole('button', { name: 'Download GIF' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Pause' })).toBeDisabled();
  await expect(dialog.getByText('GIF · 12 frames, ready')).toBeVisible({ timeout: MAKING_MS });
  await expect(page).toHaveURL(/am=3/);

  // The preview plays the months until paused, and the page's month stays put throughout.
  await dialog.getByRole('button', { name: 'Pause' }).click();
  await expect(dialog.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Next month' }).click();
  await expect(page).toHaveURL(/am=3/);

  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download GIF' }).click();
  expect((await download).suggestedFilename()).toMatch(/^taxonomap-.+-migration\.gif$/);

  // A click on the dimmed backdrop, outside the card, closes it.
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
});

test('Spread makes a GIF of its years', async ({ page }) => {
  await page.goto('/?analyse=1&ak=2490719&av=spread&ayr=2018-2020');
  await page.getByRole('button', { name: 'Share this view' }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this view' });
  await expect(dialog.getByText('GIF · 3 frames, ready')).toBeVisible({ timeout: MAKING_MS });
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download GIF' }).click();
  expect((await download).suggestedFilename()).toMatch(/^taxonomap-.+-spread\.gif$/);
});

/** Opens the share dialog from the map's Share, which sits in the Explore panel (a sheet on phones) and so needs it out first. */
async function openMapShare(page: Page) {
  const explore = page.getByRole('button', { name: /^Explore\b/ }).filter({ visible: true });
  const shareButton = page.getByRole('button', { name: 'Share this view' });
  // The page hydrates after load, so wait for either control before asking whether the panel needs opening.
  await expect(explore.or(shareButton).first()).toBeVisible();
  // The side panel's tab says whether it is out, even while its contents are in the page; the phone's button has no
  // such state and opens a sheet.
  const isPanelTab = (await explore.count()) > 0 && (await explore.getAttribute('aria-expanded')) !== null;
  const isOut = isPanelTab ? (await explore.getAttribute('aria-expanded')) === 'true' : await shareButton.isVisible();
  if (!isOut) await explore.click();
  await shareButton.click();
}

/** Notes on a button each time it is disabled, as the fake tiles make an image too quickly to catch it. */
async function noteDisabled(button: Locator) {
  await button.evaluate((element) => {
    delete element.dataset['wasDisabled'];
    new MutationObserver(() => {
      if (element.hasAttribute('disabled')) element.dataset['wasDisabled'] = 'yes';
    }).observe(element, { attributes: true, attributeFilter: ['disabled'] });
  });
}

test('a record’s photo moves in its frame by the arrow keys or a drag', async ({ page }) => {
  // The site's own image route, which the preview server lacks: a photo wider than its frame, so it has room to move.
  await page.route('**/gbif-image/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"/>',
    }),
  );
  await page.goto('/?taxon=212&view=-1.50,52.50,5.0&hex=-1.5000,52.5000&panel=hex');
  await shareFirstRecord(page);
  const dialog = page.getByRole('dialog', { name: 'Share this view' });
  const ready = dialog.getByText('Ready', { exact: true });
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
  const download = dialog.getByRole('button', { name: 'Download PNG' });
  const photo = dialog.getByRole('button', { name: /^Frame the photo/ });

  await noteDisabled(download);
  await photo.press('ArrowLeft');
  await expect(download).toHaveAttribute('data-was-disabled', 'yes');
  await expect(ready).toBeVisible({ timeout: MAKING_MS });

  await noteDisabled(download);
  const box = (await photo.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 4, box.y + box.height / 4, { steps: 5 });
  await page.mouse.up();
  await expect(download).toHaveAttribute('data-was-disabled', 'yes');
  await expect(ready).toBeVisible({ timeout: MAKING_MS });
});

/** Opens the first record in the list on the page, and its own Share from the row's Actions menu. */
async function shareFirstRecord(page: Page) {
  await page.getByRole('tab', { name: 'Records' }).click();
  await page.getByRole('table', { name: 'Records' }).locator('tbody tr').first().getByRole('button').first().click();
  await page.getByRole('button', { name: /^Actions for/ }).click();
  await page.getByRole('menuitem', { name: 'Share this record' }).click();
}

for (const [mode, url] of [
  ['Explore', '/?taxon=212&view=-1.50,52.50,5.0&hex=-1.5000,52.5000&panel=hex'],
  ['Near me', '/?near=1&at=51.507,-0.128&r=2'],
] as const) {
  test(`in ${mode}, a record's Share opens the card on it, and so does the map's share while it is open`, async ({
    page,
  }) => {
    await page.goto(url);
    await shareFirstRecord(page);
    const dialog = page.getByRole('dialog', { name: 'Share this view' });
    const settings = dialog.getByRole('button', { name: /^Settings/ });
    await settings.click();
    await expect(dialog.getByRole('checkbox', { name: 'Record details' })).toBeVisible();
    await expect(dialog.getByText('The record stays in view.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // The record is still open on the page, so the map's own share opens on it too.
    await page.getByRole('button', { name: 'Share this view' }).click();
    await settings.click();
    await expect(dialog.getByRole('checkbox', { name: 'Record details' })).toBeVisible();
  });
}

test.describe('on an iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' });

  test('Save to Photos hands the image to the share sheet, whose Save Image puts it in Photos', async ({ page }) => {
    // Headless Chromium has no share sheet: stand one in that records what it was given.
    await page.addInitScript(() => {
      const shared: string[] = [];
      Object.assign(window, { shared });
      Object.assign(navigator, {
        canShare: () => true,
        share: async ({ files, title }: { files: File[]; title?: string }) =>
          void shared.push(...files.map((file) => file.name), ...(title === undefined ? [] : [title])),
      });
    });
    await page.goto('/');
    await openMapShare(page);
    const dialog = page.getByRole('dialog', { name: 'Share this view' });
    await expect(dialog.getByText('Ready', { exact: true })).toBeVisible({ timeout: MAKING_MS });
    await expect(dialog.getByRole('button', { name: /^Download/ })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Save to Photos' }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { shared: string[] }).shared))
      .toEqual(['taxonomap-all-recorded-life.png']);
  });

  test('a share sheet that refuses says so, or saves a download instead', async ({ page }) => {
    await page.addInitScript(() => {
      Object.assign(navigator, {
        canShare: () => true,
        share: () => Promise.reject(new DOMException('', 'NotAllowedError')),
      });
    });
    const { dialog } = await openReadyShare(page);
    await dialog.getByRole('button', { name: 'Share', exact: true }).click();
    await expect(dialog.getByText('Sharing didn’t work. Download it instead.').first()).toBeVisible();
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Save to Photos' }).click();
    expect((await download).suggestedFilename()).toBe('taxonomap-all-recorded-life.png');
  });
});
