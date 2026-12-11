// @vitest-environment jsdom
/** The new-release dot on the logo menu, remembered per version. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isReleaseUnseen, markReleaseSeen } from '~/stores/release-dot';

import { memoryStorage } from './helpers/storage';

describe('release dot', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('shows on a first visit and stays away once seen', () => {
    expect(isReleaseUnseen()).toBe(true);
    markReleaseSeen();
    expect(isReleaseUnseen()).toBe(false);
  });

  it('comes back when the version seen is an older one', () => {
    localStorage.setItem('seen-release', '0.0.1');
    expect(isReleaseUnseen()).toBe(true);
  });

  it('stays away when storage is unavailable, as it could never be put away', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => markReleaseSeen()).not.toThrow();
    expect(isReleaseUnseen()).toBe(false);
  });
});
