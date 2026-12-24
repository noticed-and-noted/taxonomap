/** Accessibility scans of whole pages, in both themes. Parts that open over a page are scanned in overlays-a11y.spec.ts. */
import { expectNoViolations } from './axe';
import { expect, test } from './fixtures';

for (const path of [
  '/',
  '/tree?focus=1',
  '/tree?focus=729&layout=sunburst',
  '/?near=1',
  '/?analyse=1',
  '/?analyse=1&ak=2490719',
  '/?analyse=1&ak=2490719&av=spread',
  '/play/patient-zero/',
]) {
  test(`${path} has no axe violations in either theme`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached(); // islands hydrate after load
    await expectNoViolations(page);
  });
}
