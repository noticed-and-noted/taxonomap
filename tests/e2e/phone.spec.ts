/** Phone-only interactions: the bottom sheet and touch on charts. */
import { expect, test } from './fixtures';

test.skip(({ isMobile }) => !isMobile, 'phones only');

test(
  'the bottom sheet snaps by tap, keys and drag, and a long drag down closes it',
  { tag: '@mobile' },
  async ({ page }) => {
    await page.goto('/?taxon=2492462&view=-1.50,52.50,5.0&hex=-1.5000,52.5000&panel=hex');
    const handle = page.getByRole('button', { name: /^Resize panel/ });
    await expect(handle).toHaveAccessibleName('Resize panel (currently half height)');
    await handle.click();
    await expect(handle).toHaveAccessibleName('Resize panel (currently full height)');
    // Fully open it covers the header, as far from the top as the search bar's 12px.
    const sheet = page.locator('.bottom-sheet');
    await expect.poll(async () => (await sheet.boundingBox())?.y).toBeCloseTo(12, 0);
    await handle.click({ trial: true });
    await handle.press('ArrowDown');
    await handle.press('ArrowDown');
    await expect(handle).toHaveAccessibleName('Resize panel (currently collapsed)');
    await handle.press('ArrowUp');
    await expect(handle).toHaveAccessibleName('Resize panel (currently half height)');

    // A short drag up snaps to the nearest height; a long one down closes the sheet.
    const drag = async (fromY: number, toY: number) => {
      await handle.dispatchEvent('pointerdown', { clientY: fromY, pointerId: 1, isPrimary: true });
      await handle.dispatchEvent('pointermove', { clientY: (fromY + toY) / 2, pointerId: 1 });
      await handle.dispatchEvent('pointermove', { clientY: toY, pointerId: 1 });
      await handle.dispatchEvent('pointerup', { clientY: toY, pointerId: 1 });
    };
    await drag(400, 200);
    await expect(handle).toHaveAccessibleName('Resize panel (currently full height)');
    await drag(100, 100 + page.viewportSize()!.height);
    await expect(handle).toBeHidden();
    await expect(page).not.toHaveURL(/panel=hex/);
  },
);

test('Escape on the sheet’s handle closes it', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/?taxon=2492462&view=-1.50,52.50,5.0&hex=-1.5000,52.5000&panel=hex');
  const handle = page.getByRole('button', { name: /^Resize panel/ });
  await handle.press('Escape');
  await expect(handle).toBeHidden();
});
