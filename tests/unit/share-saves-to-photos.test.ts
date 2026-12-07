import { describe, expect, it } from 'vitest';

import { savesToPhotos } from '~/lib/share/savesToPhotos';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';

describe('savesToPhotos', () => {
  it('saves through the share sheet on an iPhone, and on an iPad that reports a Mac', () => {
    expect(savesToPhotos(IPHONE, 5)).toBe(true);
    expect(savesToPhotos(MAC, 5)).toBe(true);
  });

  it('downloads on a Mac, Android and anything else', () => {
    expect(savesToPhotos(MAC, 0)).toBe(false);
    expect(savesToPhotos(ANDROID, 5)).toBe(false);
  });
});
