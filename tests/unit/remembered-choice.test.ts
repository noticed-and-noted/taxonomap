// @vitest-environment jsdom
/** A setting remembered in localStorage across visits. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';

import { useRememberedChoice } from '~/composables/useRememberedChoice';
import { rememberedChoice } from '~/stores/remembered-choice';

import { memoryStorage } from './helpers/storage';

const SIZES = { small: 1, large: 2 };

describe('rememberedChoice', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('starts null, then remembers a pick for the next visit', () => {
    const first = rememberedChoice('size', SIZES);
    expect(first.$choice.get()).toBeNull();
    first.choose('large');
    expect(first.$choice.get()).toBe('large');
    expect(rememberedChoice('size', SIZES).$choice.get()).toBe('large');
  });

  it('ignores a stored name that is no longer a choice', () => {
    localStorage.setItem('size', 'huge');
    expect(rememberedChoice('size', SIZES).$choice.get()).toBeNull();
  });

  it('binds as a ref that reads the fallback until a pick, and remembers what is set', () => {
    const choice = rememberedChoice('size', SIZES);
    const scope = effectScope();
    const picked = scope.run(() => useRememberedChoice(choice, 'small'))!;
    expect(picked.value).toBe('small');
    picked.value = 'large';
    expect(picked.value).toBe('large');
    expect(localStorage.getItem('size')).toBe('large');
    scope.stop();
  });

  it('keeps the pick for the visit when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const choice = rememberedChoice('size', SIZES);
    expect(choice.$choice.get()).toBeNull();
    choice.choose('small');
    expect(choice.$choice.get()).toBe('small');
  });
});
