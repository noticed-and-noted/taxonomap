/**
 * Makes the share card's image as the preview frames it: a still, or in Analyse with a species a GIF of its timeline
 * (one frame per month or year, each drawn apart from the page, whose own month or year never moves). A new `make`
 * cancels the one before it, so moving the preview or picking a new shape mid-GIF starts again, and closing the card
 * cancels it too.
 */
import { onScopeDispose, ref } from 'vue';
import { boundsTiles, SPREAD_GRID_LEVEL } from '~/lib/analyse/spread';
import { PLAYBACK_SPEEDS } from '~/lib/analyse/timeline';
import type { BasemapId, Theme } from '~/lib/basemaps';
import { createFlatRenderer, type FlatRenderer, type FramingMap } from '~/lib/map/flatRender';
import type { MapFrame } from '~/lib/map/frameLayers';
import { viewBounds } from '~/lib/map/screen';
import {
  drawShareImage,
  loadShareFonts,
  readShareTheme,
  imageSize,
  type ImageSize,
  type ShareCaption,
  type ShareLegend,
  type SharePanel,
  type ShareResolution,
  type ShareShape,
  type ShareTheme,
  type ShareUiScale,
} from '~/lib/share/compose';
import { SHARE_FORMATS, type ShareFormat } from '~/lib/share/format';
import { startGif } from '~/lib/share/gif';
import { $analyseView } from '~/stores/analyse';
import { $shareSource } from '~/stores/map-messages';
import {
  $shareSpeed,
  currentShareFrame,
  shareFileName,
  shareTimeline,
  shareWords,
  stepCaption,
  withTitle,
  type ShareTimeline,
  type ShareWords,
} from '~/stores/share';
import { $spreadSummary } from '~/stores/spread';
import { showSpreadTiles } from '~/stores/spread-tiles';

export interface ShareImage {
  blob: Blob;
  /** An object URL for the file, for the download. */
  url: string;
  fileName: string;
  title: string;
}

export type ShareStatus = 'working' | 'ready' | 'failed';

/** The image as made, before it has an object URL. */
type MadeImage = Omit<ShareImage, 'url'>;

/** The legend for hexes of a grid level: the image's own, which is rarely the page map's. */
export type LegendAt = (gridLevel: number) => ShareLegend | null;

/** What every frame shares. */
interface FrameJob {
  renderer: FlatRenderer;
  words: ShareWords;
  legendAt: LegendAt;
  theme: ShareTheme;
  size: ImageSize;
}

/** How a run reports on itself, and learns it has been cancelled. */
interface RunHooks {
  isCurrent: () => boolean;
  onProgress: (done: number, total: number) => void;
}

/**
 * A new canvas of `size` with the map rendered flat, showing the frame, and the caption over it.
 * @param step What a GIF frame's caption says of its step (`stepCaption`).
 */
async function drawFrame(
  job: FrameJob,
  frame: MapFrame,
  step?: Pick<ShareCaption, 'stepLabel' | 'stepValue' | 'timeline'>,
) {
  const map = await job.renderer.render(job.size, frame);
  const canvas = document.createElement('canvas');
  canvas.width = job.size.width;
  canvas.height = job.size.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot draw the image');
  const caption = { ...job.words, legend: job.legendAt(job.renderer.gridLevel()), ...step };
  drawShareImage(context, map, caption, job.theme, job.size);
  return { canvas, context };
}

/** The canvas as a file in the format (at the browser's default quality for the lossy ones). */
function encodeCanvas(canvas: HTMLCanvasElement, format: ShareFormat): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The image could not be saved'))),
      SHARE_FORMATS[format].type,
    ),
  );
}

/**
 * Analyse's timeline once Spread's whole-world picture (which sets its years) and its cells where the image is framed
 * are in, and its bars are counted; null when the image is a still.
 */
async function readyTimeline(framing: FramingMap, loadBars?: () => Promise<void>): Promise<ShareTimeline | null> {
  if (shareTimeline() === null) return null;
  if ($analyseView.get() === 'spread') {
    if ($spreadSummary.get() === null) {
      // The picture starts null, so its first change brings it.
      await new Promise<void>((resolve) => {
        const stop = $spreadSummary.listen(() => {
          stop();
          resolve();
        });
      });
    }
    await showSpreadTiles(boundsTiles(viewBounds(framing), SPREAD_GRID_LEVEL));
  }
  await loadBars?.();
  return shareTimeline();
}

/** A GIF with a frame for each step of the timeline, the page map untouched; null if cancelled. */
async function makeGif(timeline: ShareTimeline, job: FrameJob, hooks: RunHooks): Promise<Blob | null> {
  const gif = startGif(PLAYBACK_SPEEDS[$shareSpeed.get()].intervalMs);
  let done = 0;
  for (const step of timeline.steps) {
    if (!hooks.isCurrent()) return null;
    const { context } = await drawFrame(job, timeline.frameAt(step), stepCaption(timeline, step));
    gif.addFrame(context.getImageData(0, 0, job.size.width, job.size.height));
    hooks.onProgress(++done, timeline.steps.length);
  }
  return gif.finish();
}

/** What the image is made from. */
export interface ImageRequest {
  shape: ShareShape;
  /** A named resolution, or a custom size in pixels. */
  resolution: ShareResolution | ImageSize;
  /** The still's file format; a GIF is always a GIF. */
  format: ShareFormat;
  /** The preview, whose framing the image follows. */
  framing: FramingMap;
  /** The legend to draw, by the grid level the image comes out with. */
  legendAt: LegendAt;
  /** The preview's basemap, which the image credits. */
  basemap: BasemapId;
  /** The image's theme, as the preview has it. */
  themeName: Theme;
  /** How large what floats over the map is. */
  uiScale: ShareUiScale;
  /** The grid level to draw the hexes at, as the preview draws them. */
  heldLevel: number;
  /** The viewer's own title; blank for the map's. */
  title?: string;
  /** Loads the panel beside the map, its top species or a record; left out for no panel. */
  loadPanel?: (() => Promise<SharePanel>) | undefined;
  /** Counts a GIF's timeline bars in the area the image shows. */
  loadBars?: (() => Promise<void>) | undefined;
}

/** Makes the image for a shape: a still in the chosen format, or a GIF when Analyse has a timeline to play. Null if cancelled. */
async function makeImage(request: ImageRequest, hooks: RunHooks) {
  const {
    shape,
    resolution,
    format,
    framing,
    legendAt,
    basemap,
    themeName,
    uiScale,
    heldLevel,
    title = '',
    loadPanel,
    loadBars,
  } = request;
  const source = $shareSource.get();
  if (!source) throw new Error('The map is not ready');
  const theme = readShareTheme(themeName);
  await loadShareFonts(theme);
  const mapWords = await shareWords(basemap);
  const words = { ...withTitle(mapWords, title), uiScale, ...(await loadPanel?.()) };
  const timeline = await readyTimeline(framing, loadBars);
  const renderer = createFlatRenderer(source.MapClass, framing, heldLevel);
  try {
    const job = { renderer, words, legendAt, theme, size: imageSize(shape, resolution, timeline !== null) };
    if (!timeline) {
      const { canvas } = await drawFrame(job, currentShareFrame(themeName));
      const fileName = shareFileName(mapWords.title, SHARE_FORMATS[format].extension);
      return { blob: await encodeCanvas(canvas, format), fileName, title: words.title };
    }
    const blob = await makeGif(timeline, job, hooks);
    if (!blob) return null;
    return { blob, fileName: shareFileName(mapWords.title, 'gif'), title: words.title };
  } finally {
    renderer.remove();
  }
}

/** The share card's image: its state, progress and the function that makes it. */
export function useShareImage() {
  const status = ref<ShareStatus>('working');
  const progress = ref<{ done: number; total: number } | null>(null);
  const image = ref<ShareImage | null>(null);
  let run = 0;

  /** Keeps a new image (or none), freeing the last one's object URL. */
  function setImage(next: MadeImage | null) {
    if (image.value) URL.revokeObjectURL(image.value.url);
    image.value = next && { ...next, url: URL.createObjectURL(next.blob) };
  }

  /** Drops the image (and stops one being made): the framing or shape it was made for has changed. */
  function clear() {
    run++;
    status.value = 'working';
    progress.value = null;
    setImage(null);
  }

  /**
   * Makes the image afresh, cancelling one still being made.
   */
  async function make(request: ImageRequest) {
    clear();
    const thisRun = run;
    const isCurrent = () => thisRun === run;
    const onProgress = (done: number, total: number) => isCurrent() && (progress.value = { done, total });
    try {
      const made = await makeImage(request, { isCurrent, onProgress });
      if (!made || !isCurrent()) return;
      setImage(made);
      status.value = 'ready';
    } catch {
      // The map didn't draw in time, or the browser couldn't make the file: the card offers to try again.
      if (isCurrent()) status.value = 'failed';
    }
  }

  // Closing the card stops an image being made.
  onScopeDispose(() => {
    run++;
    setImage(null);
  });

  return { status, progress, image, make, clear };
}
