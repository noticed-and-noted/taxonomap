// @vitest-environment jsdom
/** Which still formats the share card offers: those this browser can write. */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { encodableFormats } from '~/lib/share/format';

describe('encodableFormats', () => {
  afterEach(() => vi.restoreAllMocks());

  it('offers only the formats the canvas writes, as one it cannot write comes back a PNG', () => {
    const writable = new Set(['image/png', 'image/jpeg', 'image/webp']);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation((type = 'image/png') =>
      writable.has(type) ? `data:${type};base64,` : 'data:image/png;base64,',
    );
    expect(encodableFormats()).toEqual(['png', 'jpg', 'webp']);
  });
});
