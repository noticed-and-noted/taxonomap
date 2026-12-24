/** Makes a beast's card as an image file, again whenever what it says changes; the last change wins. */
import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import { CARD_SIZE, drawBeastCard } from '~/lib/beast/card';
import type { Beast } from '~/lib/beast/draw';
import { BEAST_PATH, cardLines, type CardDetails } from '~/lib/beast/words';
import { slugify } from '~/lib/species/names';
import { loadShareFonts, readShareTheme } from '~/lib/share/compose';
import { encodeCanvas } from '~/lib/share/format';
import { loadPhoto } from '~/lib/share/topSpecies';
import { currentTheme } from '~/lib/theme';

export interface BeastCardImage {
  file: File;
  /** An object URL for the file, to show and to download. */
  url: string;
}

/** The card as a PNG, in the page's theme. */
async function makeCard(beast: Beast, details: CardDetails | null): Promise<File> {
  const theme = readShareTheme(currentTheme());
  const [photo] = await Promise.all([loadPhoto(beast.photo, '800x'), loadShareFonts(theme)]);
  const canvas = document.createElement('canvas');
  Object.assign(canvas, CARD_SIZE);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the card');
  const address = `${window.location.host}${BEAST_PATH.replace(/\/$/, '')}`;
  drawBeastCard({ context, theme }, { species: beast, photo, lines: cardLines(beast.sighting, details), address });
  const blob = await encodeCanvas(canvas, 'png');
  // Named for the species alone, as the file is what gets passed around.
  return new File([blob], `birthday-beast-${slugify(beast.name)}.png`, { type: blob.type });
}

/**
 * The beast's card as an image.
 * @param details The birthday and place to print on it, or null for neither.
 * @returns The image (null while it is made) and whether making it failed.
 */
export function useBeastCard(beast: () => Beast, details: () => CardDetails | null) {
  const image = shallowRef<BeastCardImage | null>(null);
  const hasFailed = ref(false);
  let run = 0;

  function setImage(file: File | null) {
    if (image.value) URL.revokeObjectURL(image.value.url);
    image.value = file && { file, url: URL.createObjectURL(file) };
  }

  async function make() {
    const thisRun = ++run;
    hasFailed.value = false;
    // At once: a card with the birthday on it mustn't be shared after the player has asked for it to come off.
    setImage(null);
    try {
      const file = await makeCard(beast(), details());
      if (thisRun === run) setImage(file);
    } catch {
      // The browser couldn't draw or save it: the page says so.
      if (thisRun === run) hasFailed.value = true;
    }
  }

  watch([beast, details], make, { immediate: true });
  onScopeDispose(() => {
    run++;
    setImage(null);
  });

  return { image, hasFailed };
}
