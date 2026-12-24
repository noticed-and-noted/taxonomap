/** The pictures a finished game of Patient Zero offers: its card, drawn on the page, and a GIF of the conquest. */
import { onMounted, ref, watch, type Ref } from 'vue';
import { readColours } from '~/lib/patient-zero/board';
import { drawCard, drawFrame, FRAME_SIZE, type CardLook } from '~/lib/patient-zero/card';
import type { Game, Table } from '~/lib/patient-zero/types';
import { startGif } from '~/lib/share/gif';

const FRAME_MS = 160;
/** The last frame stays up, so the end can be seen before it starts again. */
const LAST_FRAMES = 8;

/** The page's colours and fonts, once the fonts have loaded: a canvas doesn't wait for them. */
async function pageLook(): Promise<CardLook> {
  const style = getComputedStyle(document.documentElement);
  const fonts = { serif: style.getPropertyValue('--font-serif'), sans: style.getPropertyValue('--font-sans') };
  await Promise.all([document.fonts.load(`600 60px ${fonts.serif}`), document.fonts.load(`30px ${fonts.sans}`)]);
  return { colours: readColours(style), fonts };
}

const nextTask = () => new Promise((resolve) => setTimeout(resolve));

function download(url: string, name: string): void {
  const anchor = document.createElement('a');
  anchor.download = name;
  anchor.href = url;
  anchor.click();
}

/** Draws the card on a canvas and makes the files to save. */
export function useOutbreakPictures(canvas: Ref<HTMLCanvasElement | undefined>, game: () => Game, table: () => Table) {
  /** How much of the GIF is made, 0 to 1, or null while none is being made. */
  const progress = ref<number | null>(null);

  async function paint(): Promise<void> {
    const look = await pageLook();
    const context = canvas.value?.getContext('2d');
    if (context) drawCard(context, game(), table(), look);
  }

  async function saveReplay(): Promise<void> {
    progress.value = 0;
    const look = await pageLook();
    const sheet = Object.assign(document.createElement('canvas'), { width: FRAME_SIZE, height: FRAME_SIZE });
    const context = sheet.getContext('2d', { willReadFrequently: true })!;
    const gif = startGif(FRAME_MS);
    const frames = game().turn + LAST_FRAMES;
    for (let frame = 0; frame <= frames; frame++) {
      drawFrame(context, game(), table(), Math.min(frame, game().turn), look);
      gif.addFrame(context.getImageData(0, 0, FRAME_SIZE, FRAME_SIZE));
      progress.value = frame / frames;
      // Lets the page draw its progress between frames.
      await nextTask();
    }
    const url = URL.createObjectURL(gif.finish());
    download(url, 'patient-zero.gif');
    URL.revokeObjectURL(url);
    progress.value = null;
  }

  onMounted(paint);
  watch(game, paint);

  return {
    ...{ progress, saveReplay },
    saveCard: () => download(canvas.value!.toDataURL('image/png'), 'patient-zero.png'),
    cardBlob: () => new Promise<Blob | null>((resolve) => canvas.value!.toBlob(resolve, 'image/png')),
  };
}
