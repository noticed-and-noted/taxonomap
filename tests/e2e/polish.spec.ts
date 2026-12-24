import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from './fixtures';

const SW_PATH = 'dist/sw.js';

test.describe(() => {
  test.use({ serviceWorkers: 'allow' });
  // One of these rewrites dist/sw.js to stand in for a deploy, which the others' workers would fetch mid-change.
  test.describe.configure({ mode: 'serial' });

  test('offline, every page is the offline page, and it reloads when the connection returns', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // now controlled by the service worker
    // setOffline alone does not stop the service worker's own fetches in Chromium: refuse every request too.
    await context.route('**/*', (route) => route.abort('internetdisconnected'));
    await context.setOffline(true);
    // The page that was open reloads into the offline page.
    await expect(page.getByRole('heading', { name: 'You’re offline' })).toBeVisible();
    // Chromium's emulated offline switch can replace a navigation in flight with a reload of the page it left
    // (seen as the URL staying "/" after the goto), so ask again until the page asked for is the one shown.
    await expect(async () => {
      await page.goto('/tree/?focus=1');
      await expect(page.getByRole('heading', { name: 'You’re offline' })).toBeVisible({ timeout: 2000 });
      await expect(page).toHaveURL('/tree/?focus=1', { timeout: 2000 });
    }).toPass();

    await context.unroute('**/*');
    await context.setOffline(false);
    await expect(page.getByRole('heading', { name: 'Tree of Life' })).toBeVisible();
  });

  test('name searches are saved by the service worker', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // now controlled by the service worker
    await page.getByRole('combobox', { name: 'Search species, places or pages' }).fill('robin');
    await expect(page.getByRole('option', { name: /^European Robin/i }).first()).toBeVisible();
    const isSaved = (path: string) =>
      page.evaluate(async (wanted) => {
        const keys = await (await caches.open('gbif-json')).keys();
        return keys.some((request) => request.url.includes(wanted));
      }, path);
    await expect.poll(() => isSaved('/v1/species/suggest')).toBe(true);
    await expect.poll(() => isSaved('qField=VERNACULAR')).toBe(true);
  });

  test('a new deploy offers a reload, which switches to it', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // now controlled by the service worker
    // Stand in for a deploy by changing one precache revision. Playwright can't route a worker's own script, so
    // the file changes on disk; same length, as the preview server caches each file's size.
    const original = await readFile(SW_PATH, 'utf8');
    await writeFile(
      SW_PATH,
      original.replace(/revision:"(.)/, (_match, first: string) => `revision:"${first === '0' ? '1' : '0'}`),
    );
    try {
      // The browser's own update check, which the page also runs on navigation and on a timer.
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    } finally {
      await writeFile(SW_PATH, original);
    }
    const notice = page.getByRole('status').filter({ hasText: 'A new version of Taxonomap is available.' });
    await expect(notice).toBeVisible();
    await Promise.all([page.waitForEvent('load'), notice.getByRole('button', { name: 'Reload' }).click()]);
    await expect(notice).toBeHidden();
  });
});
