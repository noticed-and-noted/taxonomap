/** Sharing a few lines of text: through the share sheet on phones, else by copying them. */

import { TOUCH_QUERY } from '~/lib/breakpoints';

export type TextShareResult = 'shared' | 'copied' | 'failed';

/**
 * Shares text the way that suits the device.
 * @returns How it went; closing the share sheet counts as shared, as there is nothing more to say.
 */
export async function shareText(text: string): Promise<TextShareResult> {
  // Desktop share sheets offer little for plain text, so only touch screens get one.
  if ('share' in navigator && window.matchMedia(TOUCH_QUERY).matches) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared';
      // The sheet refused: copying may still work.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
