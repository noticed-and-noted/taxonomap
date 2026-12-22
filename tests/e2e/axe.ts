/** Accessibility scans with axe, for a page or one part of it. */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect } from './fixtures';

/** The WebGL canvas and the third-party attribution, which are outside our control. */
const NOT_OURS = '.maplibregl-canvas-container';
const THEMES = ['dark', 'light'] as const;

/**
 * Expects no violations in either theme. The journey must ask for reduced motion before it loads its page: colours
 * fade in over the motion tokens, and axe would sometimes measure them mid-fade.
 * @param part A selector for the part to scan; the whole page without one.
 * @param allowedRules Axe rules not to hold the part to; say why where they are passed.
 */
export async function expectNoViolations(page: Page, part?: string, allowedRules: string[] = []): Promise<void> {
  const found: string[] = [];
  for (const theme of THEMES) {
    await page.evaluate((value) => (document.documentElement.dataset['theme'] = value), theme);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    // Legacy mode skips opening a second page for each scan, which only frames from other sites need; there are none.
    const scan = new AxeBuilder({ page }).exclude(NOT_OURS).disableRules(allowedRules).setLegacyMode(true);
    const { violations } = await (part ? scan.include(part) : scan).analyze();
    for (const { id, nodes } of violations) {
      found.push(`${theme}: ${id}: ${nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    }
  }
  expect(found).toEqual([]);
}
