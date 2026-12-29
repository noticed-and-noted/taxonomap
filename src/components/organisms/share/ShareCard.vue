<script setup lang="ts">
/**
 * The share card, opened by the map's share button: a modal dialog in the middle of the page over a dimmed backdrop.
 * Its preview is a flat map to drag and zoom; the image (a still, or a GIF of Analyse's timeline) is made from that
 * framing once it stops moving, ready for Download (Save to Photos on iPhone and iPad), Share (where the device can share files) and Copy link.
 */
import { useStore } from '@nanostores/vue';
import type { Map as MlMap } from 'maplibre-gl';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import WindowHeader from '~/components/molecules/WindowHeader.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SettingsCard from '~/components/molecules/SettingsCard.vue';
import AnalysePlaybackControls from '~/components/organisms/analyse/AnalysePlaybackControls.vue';
import { useRememberedChoice } from '~/composables/useRememberedChoice';
import { useShareImage } from '~/composables/useShareImage';
import { useTimedNotice } from '~/composables/useTimedNotice';
import { BASEMAPS, BASEMAP_IDS, type Theme } from '~/lib/basemaps';
import { capitalise } from '~/lib/format';
import { dotColours } from '~/lib/map/dotColours';
import { dotLabels } from '~/lib/map/dotScale';
import { PLAYBACK_SPEED_NAMES, PLAYBACK_SPEEDS, type PlaybackSpeed } from '~/lib/analyse/timeline';
import { rampColors } from '~/lib/ramp';
import {
  CUSTOM_SIDE,
  imageSize,
  loadShareFonts,
  readShareTheme,
  resizedCustom,
  scaledSize,
  SHARE_RESOLUTION_NAMES,
  SHARE_SHAPE_NAMES,
  SHARE_SHAPES,
  SHARE_UI_SCALE_NAMES,
  shownBesideSpecies,
  type ImageSize,
  type ShareCaption,
  type ShareLegend,
  type SharePanel,
  type ShareShape,
  type ShareTheme,
} from '~/lib/share/compose';
import { encodableFormats, SHARE_FORMATS, type ShareFormat } from '~/lib/share/format';
import { withPhotoFocus } from '~/lib/share/record';
import { savesToPhotos } from '~/lib/share/savesToPhotos';
import { LOADING_SPECIES } from '~/lib/share/speciesPanel';
import { CENTRED_FOCUS, loadTopSpecies, shownArea, shownBounds, type PhotoFocus } from '~/lib/share/topSpecies';
import { currentTheme, readThemeStyle } from '~/lib/theme';
import { debounce } from '~/lib/util/debounce';
import { $analyseView } from '~/stores/analyse';
import { $basemap } from '~/stores/explorer';
import { legendScaleAt } from '~/stores/legend';
import { $dotsDrawMap, $dotsState } from '~/stores/dots';
import { $gridLevel, $hexGeometry, type HexGeometry } from '~/stores/map-messages';
import { $mode } from '~/stores/mode';
import { prefersReducedMotion } from '~/stores/reading';
import {
  BASEMAP_CREDITS,
  inThisHex,
  loadShareRecord,
  $shareCustomSize,
  $shareMakesGif,
  $shareRecord,
  $shareShape,
  $shareSpeed,
  closeShare,
  setShareCustomSize,
  setShareShape,
  setShareSpeed,
  shareBasemapChoice,
  shareFormatChoice,
  sharePlaceNamesChoice,
  shareRatioChoice,
  shareResolutionChoice,
  shareThemeChoice,
  shareTopSpeciesChoice,
  shareUiScaleChoice,
  shareWords,
  filtersOneSpecies,
  topSpeciesFilter,
  withTitle,
  type ShareWords,
} from '~/stores/share';
import { $shareBars, loadShareBars } from '~/stores/share-bars';
import { $spreadHeatShowing, $spreadMap } from '~/stores/spread';
import SharePreview from './SharePreview.vue';

/** How long "Link copied" shows. */
const NOTICE_MS = 2000;

const LINK_COPIED = 'Link copied';
/** The longer side the preview draws a custom size at, as a standard image's: the caption's units follow the width. */
const FRAME_LONG_SIDE = 1200;
/** How long the preview must rest before the image is made, so a drag doesn't start a new one every frame. */
const SETTLE_MS = 500;

const SHAPE_OPTIONS = SHARE_SHAPE_NAMES.map((shape) => ({ value: shape, label: capitalise(shape) }));

const RESOLUTION_OPTIONS = [...SHARE_RESOLUTION_NAMES, 'custom' as const].map((name) => ({
  value: name,
  label: capitalise(name),
}));

/** Only the formats this browser can write: AVIF, and WebP in older Safari, often can't be. */
const ENCODABLE_FORMATS = encodableFormats();

const FORMAT_OPTIONS = ENCODABLE_FORMATS.map((name) => ({ value: name, label: SHARE_FORMATS[name].label }));

const UI_SCALE_OPTIONS = SHARE_UI_SCALE_NAMES.map((name) => ({ value: name, label: capitalise(name) }));

const SPEED_OPTIONS = PLAYBACK_SPEED_NAMES.map((speed) => ({ value: speed, label: PLAYBACK_SPEEDS[speed].label }));

const BASEMAP_OPTIONS = BASEMAP_IDS.map((id) => ({ value: id, label: BASEMAPS[id].label }));

const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const dialog = ref<HTMLDialogElement>();
const storedShape = useStore($shareShape);
const shape = computed<ShareShape>({ get: () => storedShape.value, set: setShareShape });
const isGif = useStore($shareMakesGif);
const mode = useStore($mode);
const { status, progress, image, make, clear } = useShareImage();
const { notice, announce } = useTimedNotice(NOTICE_MS);

// The copy button says this itself, so it isn't repeated under it.
const isLinkCopied = computed(() => notice.value === LINK_COPIED);
const words = ref<ShareWords | null>(null);
/** The image's title as the viewer has it: the map's own until edited. */
const title = ref('');
/** The grid level the preview's hexes are drawn at. */
const gridLevel = ref($gridLevel.get());
/** The image's theme: the one last picked, or the page's, which stays as it is. */
const themeName = useRememberedChoice(shareThemeChoice, currentTheme());
/** Its colours and fonts, once the fonts are in. */
const theme = ref<ShareTheme | null>(null);
/** The image's basemap: the one last picked, or the page's, which stays as it is. */
const basemapChoice = useRememberedChoice(shareBasemapChoice, $basemap.get());
const isDots = $dotsDrawMap.get();
/** Dots has one map of its own. */
const basemap = computed({
  get: () => (isDots ? 'plain' : basemapChoice.value),
  set: (picked) => (basemapChoice.value = picked),
});
const placeNamesChoice = useRememberedChoice(sharePlaceNamesChoice, 'on');
/** Whether the image's map shows place names, as a checkbox can bind to. */
const showsPlaceNames = computed({
  get: () => placeNamesChoice.value === 'on',
  set: (isShown: boolean) => (placeNamesChoice.value = isShown ? 'on' : 'off'),
});
/** Whether the preview plays the GIF once it is made, as it does at first unless the viewer asked for less motion. */
const isPlaying = ref(isGif.value && !prefersReducedMotion());
const stepIndex = ref(0);
const view = useStore($analyseView);
/** Plays the GIF in the preview, or steps through it, as Analyse's own player does. */
const playback = {
  isPlaying,
  toggle: () => (isPlaying.value = !isPlaying.value),
  step: (delta: number) => (stepIndex.value += delta),
  unit: computed(() => (view.value === 'migration' ? ('month' as const) : ('year' as const))),
};
const storedSpeed = useStore($shareSpeed);
/** How fast the GIF steps through its frames. */
const speed = computed<PlaybackSpeed>({ get: () => storedSpeed.value, set: setShareSpeed });
const resolution = useRememberedChoice(shareResolutionChoice, 'standard');
const customSize = useStore($shareCustomSize);
const ratioChoice = useRememberedChoice(shareRatioChoice, 'linked');
/** Whether typing the custom width or height changes the other to keep their ratio. */
const isRatioLinked = computed(() => ratioChoice.value === 'linked');
/** The resolution the image is made at: a named one, or the custom size. */
const imageResolution = computed(() => (resolution.value === 'custom' ? customSize.value : resolution.value));
/** The image's proportions, which the preview and the layout follow: the shape's, or the custom size's. */
const frame = computed<ImageSize>(() =>
  resolution.value === 'custom' ? scaledSize(customSize.value, FRAME_LONG_SIDE) : SHARE_SHAPES[shape.value],
);
const storedFormat = useStore(shareFormatChoice.$choice);
/** The still's file format: the one last picked, or PNG, as where it was picked in a browser that writes more. */
const format = computed<ShareFormat>({
  get: () => (storedFormat.value && ENCODABLE_FORMATS.includes(storedFormat.value) ? storedFormat.value : 'png'),
  set: shareFormatChoice.choose,
});
/** The image file's type and the name it goes by on the Download button. */
const fileKind = computed(() =>
  isGif.value ? { type: 'image/gif', extension: 'gif', label: 'GIF' } : SHARE_FORMATS[format.value],
);
/** How large the image's title, legend, credits and species panel are. */
const uiScale = useRememberedChoice(shareUiScaleChoice, 'medium');
/** The image's size in pixels, as its settings have it. */
const pixelSize = computed(() => imageSize(shape.value, imageResolution.value, isGif.value));
const sizeText = computed(() => `${pixelSize.value.width} × ${pixelSize.value.height}`);
/** The record whose own Share opened the card, which the panel shows in place of the top species. */
const openRecord = $shareRecord.get();
/**
 * Whether the image has the species panel: never a GIF, whose map is one species already; a record's details always
 * to start with; the top species as last picked.
 */
const showsSpecies = ref(
  !isGif.value && !isDots && (openRecord !== null || shareTopSpeciesChoice.$choice.get() !== 'off'),
);
/** The filter picks one species, so the panel holds it alone. */
const isLoneSpecies = openRecord === null && filtersOneSpecies();
/** Whether a hex can be picked for the panel: Near me's counts its radius, and a record is the record. */
const picksHex = computed(() => showsSpecies.value && mode.value !== 'near' && openRecord === null);
const hexHint = ref<HTMLElement>();
/** The hex whose species the panel lists, starting with the one open on the page; null for the whole view's. */
/** The page's selected hex, which only Explore carries over: the other modes share their whole view. */
const pageHex = () => (mode.value === 'explore' ? $hexGeometry.get() : null);
const hex = shallowRef<HexGeometry | null>(pageHex());
/** The panel's species for the hex or the area framed, or the open record, once loaded. */
const panel = shallowRef<SharePanel>();

/** The legend for hexes of a grid level, or dots from tiles of a zoom, as the map's shows it: Spread's first records, or the density ramp. */
function shareLegend(level: number): ShareLegend {
  if (isDots) {
    const { name, totals } = $dotsState.get();
    const set = { name, share: totals?.share ?? 1, theme: themeName.value };
    return { title: 'Records per dot', colours: dotColours(set, level), labels: dotLabels(level, set.share) };
  }
  if ($spreadMap.get() && !$spreadHeatShowing.get()) {
    const colours = readThemeStyle(themeName.value, (style) =>
      ['--ramp-2', '--spread-new'].map((token) => style.getPropertyValue(token).trim()),
    );
    return {
      title: 'Cells by first record',
      colours,
      labels: ['Recorded before', 'New that year'],
      hasEndLabels: true,
    };
  }
  const { title, labels } = legendScaleAt(level);
  return { title, colours: rampColors(), labels };
}

/** The map's words, as for the hex picked once there is one. */
const shownWords = computed(() => (words.value && picksHex.value && hex.value ? inThisHex(words.value) : words.value));

// The title follows the hex being picked or let go, unless the viewer has typed their own.
watch(
  () => shownWords.value?.title,
  (next, previous) => {
    if (next && title.value === previous) title.value = next;
  },
);

/** Where the record's photo is cropped, as the viewer dragged it in the preview. */
const photoFocus = ref<PhotoFocus>(CENTRED_FOCUS);
/** The panel as the image shows it, the record's photo cropped where the viewer put it. */
const focusedPanel = computed<SharePanel | undefined>(() =>
  panel.value?.record ? { record: withPhotoFocus(panel.value.record, photoFocus.value) } : panel.value,
);

/** The preview's caption, its legend following the preview's hexes. */
const caption = computed<ShareCaption | null>(
  () =>
    words.value && {
      ...withTitle(shownWords.value!, title.value),
      credit: BASEMAP_CREDITS[basemap.value],
      legend: shareLegend(gridLevel.value),
      uiScale: uiScale.value,
      ...(showsSpecies.value &&
        (focusedPanel.value ??
          (openRecord === null ? { species: LOADING_SPECIES, isLoneSpecies } : { isRecordLoading: true }))),
    },
);

/** The preview as last framed; the image follows it. */
let framing: MlMap | null = null;
let panelLoad: AbortController | undefined;
let barsLoad: AbortController | undefined;
// Bars counted for the last time the card was open are for another framing.
$shareBars.set(null);

/** Counts the GIF's timeline bars in the area the image shows, clear of the species tray. */
function loadBars(map: MlMap) {
  barsLoad = new AbortController();
  return loadShareBars(
    shownBounds(map, shownBesideSpecies(frame.value, uiScale.value, caption.value ?? {})),
    barsLoad.signal,
  );
}

/** The open record, or the top species of the hex picked or the area framed, shown in the preview once loaded. */
/**
 * The area's top species. A picked hex with one species shows it alone, as its card, rather than a panel of empty
 * rows; only a held hex, as elsewhere the smaller card would move the map and so load the panel again.
 */
async function loadSpeciesPanel(area: string | undefined, signal: AbortSignal): Promise<SharePanel> {
  const species = await loadTopSpecies(topSpeciesFilter(area), signal);
  return { species, isLoneSpecies: isLoneSpecies || (hex.value !== null && species.length === 1) };
}

async function loadPanel(map: MlMap): Promise<SharePanel> {
  panelLoad = new AbortController();
  const { signal } = panelLoad;
  const area = hex.value?.wkt ?? shownArea(map, shownBesideSpecies(frame.value, uiScale.value, { isLoneSpecies }));
  const loaded =
    openRecord === null
      ? await loadSpeciesPanel(area, signal)
      : { record: withPhotoFocus(await loadShareRecord(openRecord), photoFocus.value) };
  signal.throwIfAborted();
  panel.value = loaded;
  return loaded;
}

/** Stores a typed custom side once the field is left or Enter pressed (which not every browser counts as a change), then shows it as kept to the range. */
function commitCustomSide(event: Event, side: keyof ImageSize) {
  const field = event.target as HTMLInputElement;
  if (field.value !== '') {
    setShareCustomSize(resizedCustom(customSize.value, { [side]: Number(field.value) }, isRatioLinked.value));
  }
  field.value = String(customSize.value[side]);
}

/** Links or unlinks the custom width and height. */
function toggleRatioLink() {
  ratioChoice.value = isRatioLinked.value ? 'free' : 'linked';
}

/** Makes the image as the preview is framed now. */
function remake() {
  const map = framing;
  if (!map) return;
  const panelLoader = showsSpecies.value ? () => loadPanel(map) : undefined;
  void make({
    shape: shape.value,
    resolution: imageResolution.value,
    format: format.value,
    framing: map,
    legendAt: shareLegend,
    basemap: basemap.value,
    themeName: themeName.value,
    uiScale: uiScale.value,
    // The hexes stay the size they are in the preview.
    heldLevel: gridLevel.value,
    title: title.value || (shownWords.value?.title ?? ''),
    loadPanel: panelLoader,
    loadBars: isGif.value ? () => loadBars(map) : undefined,
  });
}
const remakeWhenSettled = debounce(remake, SETTLE_MS);

/** The image no longer matches the preview: drop it at once, so it can't be saved, and make it again once it rests. */
function reframe() {
  clear();
  panelLoad?.abort();
  barsLoad?.abort();
  remakeWhenSettled();
}

/** The preview moved (or loaded). */
function onFramed(map: MlMap, level: number) {
  framing = map;
  // The bars are for the last framing: they load again for this one.
  $shareBars.set(null);
  gridLevel.value = level;
  // A hex's species, or a record, stay the same wherever the preview moves.
  if (!hex.value && openRecord === null) panel.value = undefined;
  reframe();
}

/** How the image is coming along, for screen readers; the buttons' spinners show it. */
const statusText = computed(() => {
  if (status.value === 'failed') return '';
  if (status.value === 'ready') return isGif.value ? `GIF · ${progress.value?.total} frames, ready` : 'Ready';
  if (showsSpecies.value && !panel.value) return openRecord === null ? 'Finding the top species' : 'Loading the record';
  return progress.value ? `Making frame ${progress.value.done} of ${progress.value.total}` : 'Making the image';
});

/** How much of the GIF is made, for the preview's bar; null for a still, or once it is made. */
const madeShare = computed(() =>
  status.value === 'working' && progress.value ? progress.value.done / progress.value.total : null,
);

const close = () => dialog.value?.close();

/** The dialog closed (by a button, the backdrop or Escape): the store follows. */
const onClosed = () => closeShare();

/** A click on the backdrop, outside the card, closes it. */
function onBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) close();
}

/** Saves the file through a link the browser downloads. */
function download() {
  if (!image.value) return;
  const link = document.createElement('a');
  link.href = image.value.url;
  link.download = image.value.fileName;
  link.click();
}

/** The image as a file, for the device's share sheet. */
const imageFile = computed(() =>
  image.value ? new File([image.value.blob], image.value.fileName, { type: image.value.blob.type }) : null,
);
/** Whether the device can share a file of the image's type; asked of an empty one, so Share shows while it is made. */
const canShareFiles = computed(() => {
  const { type, extension } = fileKind.value;
  const probe = new File([], `image.${extension}`, { type });
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
});
/** On iPhone and iPad, saving goes through the share sheet, whose Save Image puts it in Photos rather than Files. */
const isSavedToPhotos = computed(
  () => canShareFiles.value && savesToPhotos(navigator.userAgent, navigator.maxTouchPoints),
);
/** The image is being made, so there is nothing to save or share yet. */
const isMaking = computed(() => status.value === 'working');

/** The caption posted with the image: its title and a link back to the view (in Near me that holds the viewer's place, theirs to share). */
const postText = (title: string) => `${title}, mapped on Taxonomap\n${window.location.href}`;

/**
 * Hands the file to the device's share sheet.
 * @param hasCaption Whether to send a caption too, for apps that take one (a post's text, say).
 * @returns Whether the sheet opened, or was closed by the viewer; false when the device refused it.
 */
async function openShareSheet(hasCaption: boolean): Promise<boolean> {
  if (!imageFile.value || !image.value) return true;
  try {
    // No title: Safari heads the sheet with a plain file card when one comes with the file.
    await navigator.share(
      hasCaption ? { files: [imageFile.value], text: postText(image.value.title) } : { files: [imageFile.value] },
    );
    return true;
  } catch (error) {
    // Closing the share sheet rejects with AbortError: the viewer changed their mind, which needs no message.
    return error instanceof DOMException && error.name === 'AbortError';
  }
}

/** Shares the file, saying so when the device won't. */
async function shareFile() {
  if (!(await openShareSheet(true))) announce('Sharing didn’t work. Download it instead.');
}

/** Saves the file where the viewer keeps pictures: Photos through the share sheet on iPhone and iPad, else a download. */
async function save() {
  if (!isSavedToPhotos.value) return download();
  // The sheet refused (it can, if the tap's activation lapsed): a download still saves the file, in Files.
  if (!(await openShareSheet(false))) download();
}

/** Copies the page's address, which holds the whole view. */
async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    announce(LINK_COPIED);
  } catch {
    announce('Couldn’t copy the link');
  }
}

/** Goes back to the whole view's species, keeping the keyboard's place as its button goes. */
function unselectHex() {
  hex.value = null;
  // The button is about to go, so focus stays on its line.
  hexHint.value?.focus();
}

watch(showsSpecies, (isShown) => {
  if (openRecord === null) shareTopSpeciesChoice.choose(isShown ? 'on' : 'off');
  // Without the panel, the outline is the page's again.
  if (!isShown) hex.value = pageHex();
});
// The preview says once it has the new basemap or theme, and the image is made again then.
watch([basemap, themeName], () => {
  clear();
  remakeWhenSettled.cancel();
});
watch(themeName, (name) => {
  if (theme.value) theme.value = readShareTheme(name);
});
// A GIF's frame delay is written into the file, so a new speed needs a new one.
watch([imageResolution, format, speed], reframe);
// Custom starts from the size picked before it, so the image doesn't jump.
watch(resolution, (picked, before) => {
  if (picked === 'custom' && before !== 'custom') setShareCustomSize(imageSize(shape.value, before, isGif.value));
});
// At Custom, a shape sets the custom height to its proportions.
watch(shape, (picked) => {
  if (resolution.value !== 'custom') return;
  const { width, height } = SHARE_SHAPES[picked];
  setShareCustomSize(resizedCustom(customSize.value, { height: (customSize.value.width * height) / width }, false));
});
watch([frame, showsSpecies, hex, uiScale], () => {
  panel.value = undefined;
  reframe();
});

onMounted(async () => {
  dialog.value?.showModal();
  await loadShareFonts(readShareTheme(themeName.value));
  theme.value = readShareTheme(themeName.value);
  const mapWords = await shareWords();
  words.value = mapWords;
  // Kept if the viewer is already typing.
  title.value ||= shownWords.value!.title;
});

onBeforeUnmount(() => {
  remakeWhenSettled.cancel();
  panelLoad?.abort();
});
</script>

<template>
  <dialog
    ref="dialog"
    class="share-card pointer-events-auto m-auto max-h-[94dvh] w-[min(40rem,94vw)] overflow-hidden rounded-lg border border-border-strong bg-surface p-0 text-text shadow-panel backdrop:bg-black/55"
    aria-label="Share this view"
    @click="onBackdrop"
    @close="onClosed"
  >
    <div class="flex max-h-[94dvh] flex-col">
      <WindowHeader title="Share this view" :subtitle="[fileKind.label, sizeText]" close-label="Close" @close="close" />
      <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4">
        <SharePreview
          v-model:title="title"
          v-model:hex="hex"
          v-model:step-index="stepIndex"
          v-model:photo-focus="photoFocus"
          :playing="isPlaying && !isMaking"
          :frame="frame"
          :basemap="basemap"
          :shows-place-names="showsPlaceNames"
          :theme-name="themeName"
          :ui-scale="uiScale"
          :caption="caption"
          :theme="theme"
          :has-species="showsSpecies || isGif"
          :picks-hex="picksHex"
          :progress="madeShare"
          @framed="onFramed"
          @restyled="reframe"
          @update:title="reframe"
          @update:photo-focus="reframe"
        />

        <div class="flex min-h-11 items-center justify-between gap-3 text-xs">
          <span ref="hexHint" tabindex="-1" class="text-subtle">
            <template v-if="picksHex && hex">
              Drag and zoom the map to frame the image. The selected hexagon stays in view.
            </template>
            <template v-else-if="openRecord !== null">
              Drag and zoom the map to frame the image. The record stays in view.
              <template v-if="panel?.record?.photo">Drag the photo to frame it.</template>
            </template>
            <template v-else-if="mode === 'near'">
              Drag and zoom the map to frame the image. Your area stays in view.
            </template>
            <template v-else>
              Drag and zoom the map to frame the image.
              <template v-if="picksHex">Select a hexagon to show its species.</template>
            </template>
          </span>
          <button v-if="picksHex && hex" type="button" class="link-button" @click="unselectHex">Unselect hex</button>
          <AnalysePlaybackControls v-if="isGif" class="shrink-0" :playback="playback" :disabled="isMaking" />
        </div>
        <p class="sr-only" aria-live="polite">{{ statusText }}</p>
        <div v-if="status === 'failed'" class="flex items-center justify-between gap-3 text-xs" role="alert">
          Couldn’t make the image.
          <button type="button" class="retry" @click="remake">Try again</button>
        </div>

        <div class="flex items-center justify-between gap-3 text-[0.8125rem]">
          <span class="font-medium">Shape</span>
          <SegmentedControl v-model="shape" legend="Shape" :options="SHAPE_OPTIONS" class="shape-toggle" />
        </div>

        <SettingsCard>
          <div class="setting-row">
            <span class="flex grow flex-wrap items-center justify-between gap-x-3">
              <span class="setting-label">Resolution</span>
              <span v-if="resolution === 'custom'" class="flex items-center gap-1.5 text-xs text-muted">
                <input
                  type="number"
                  inputmode="numeric"
                  :min="CUSTOM_SIDE.min"
                  :max="CUSTOM_SIDE.max"
                  step="1"
                  :value="customSize.width"
                  aria-label="Width in pixels"
                  class="size-input"
                  @change="commitCustomSide($event, 'width')"
                  @keydown.enter="commitCustomSide($event, 'width')"
                />
                <span aria-hidden="true">×</span>
                <input
                  type="number"
                  inputmode="numeric"
                  :min="CUSTOM_SIDE.min"
                  :max="CUSTOM_SIDE.max"
                  step="1"
                  :value="customSize.height"
                  aria-label="Height in pixels"
                  class="size-input"
                  @change="commitCustomSide($event, 'height')"
                  @keydown.enter="commitCustomSide($event, 'height')"
                />
                <button
                  type="button"
                  class="ratio-link"
                  :class="isRatioLinked ? 'text-accent' : 'text-muted'"
                  :aria-pressed="isRatioLinked"
                  aria-label="Keep width and height in ratio"
                  :title="isRatioLinked ? 'Unlink width and height' : 'Link width and height'"
                  @click="toggleRatioLink"
                >
                  <UiIcon :name="isRatioLinked ? 'link' : 'link-off'" class="size-4" />
                </button>
              </span>
              <span v-else class="whitespace-nowrap text-xs tabular-nums text-muted">{{ sizeText }}</span>
            </span>
            <SegmentedControl
              v-model="resolution"
              legend="Resolution"
              :options="RESOLUTION_OPTIONS"
              class="setting-toggle shrink-0"
            />
          </div>
          <div v-if="!isGif && FORMAT_OPTIONS.length > 1" class="setting-row">
            <span class="setting-label">Format</span>
            <SegmentedControl v-model="format" legend="Format" :options="FORMAT_OPTIONS" class="setting-toggle" />
          </div>
          <div v-if="!isDots" class="setting-row">
            <span class="setting-label">Basemap</span>
            <SegmentedControl v-model="basemap" legend="Basemap" :options="BASEMAP_OPTIONS" class="setting-toggle" />
          </div>
          <label class="setting-row min-h-11 cursor-pointer">
            <span class="setting-label">Place names</span>
            <input v-model="showsPlaceNames" type="checkbox" class="size-4 accent-accent" />
          </label>
          <div class="setting-row">
            <span class="setting-label">Theme</span>
            <SegmentedControl v-model="themeName" legend="Theme" :options="THEME_OPTIONS" class="setting-toggle" />
          </div>
          <div class="setting-row">
            <span class="setting-label">UI scale</span>
            <SegmentedControl v-model="uiScale" legend="UI scale" :options="UI_SCALE_OPTIONS" class="setting-toggle" />
          </div>
          <div v-if="isGif" class="setting-row">
            <span class="setting-label">Speed</span>
            <SegmentedControl v-model="speed" legend="Speed" :options="SPEED_OPTIONS" class="setting-toggle" />
          </div>
          <label v-if="!isGif && !isDots" class="setting-row min-h-11 cursor-pointer">
            <span class="setting-label">{{ openRecord === null ? 'Top 5 species' : 'Record details' }}</span>
            <input v-model="showsSpecies" type="checkbox" class="size-4 accent-accent" />
          </label>
        </SettingsCard>

        <p v-if="mode === 'near'" class="-mt-1 flex gap-1.5 text-xs text-subtle">
          <UiIcon name="info" class="mt-px size-3.5 shrink-0" />
          The image and link both show this location.
        </p>

        <p class="sr-only" aria-live="polite">{{ notice }}</p>
        <p v-if="notice && !isLinkCopied" class="-mt-1 text-xs text-subtle" aria-hidden="true">{{ notice }}</p>
      </div>

      <!-- The window's foot: the link, then the file, then the main action at the right. -->
      <div class="share-foot">
        <button type="button" class="row-action" @click="copyLink">
          <UiIcon name="link" /> {{ isLinkCopied ? LINK_COPIED : 'Copy link' }}
        </button>
        <button
          type="button"
          class="row-action"
          :class="{ primary: !canShareFiles }"
          :disabled="!image"
          :aria-busy="isMaking"
          @click="save"
        >
          <span v-if="isMaking" class="action-spinner animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <UiIcon v-else name="download" />
          {{ isSavedToPhotos ? 'Save to Photos' : `Download ${fileKind.label}` }}
        </button>
        <button
          v-if="canShareFiles"
          type="button"
          class="row-action primary"
          :disabled="!image"
          :aria-busy="isMaking"
          @click="shareFile"
        >
          <span v-if="isMaking" class="action-spinner animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <UiIcon v-else name="share" /> Share
        </button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.size-input {
  width: 4.25rem;
  height: 2rem;
  padding: 0 0.625rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.ratio-link {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--radius);
  transition: background-color var(--dur-fast) var(--ease);
}
.ratio-link:hover {
  background: var(--surface-2);
}
.size-input:hover {
  border-color: var(--border-strong);
}
.size-input:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 1px;
}
/* The foot's buttons are the rows' outlined actions; the main one fills with accent. */
.share-foot {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.375rem;
  padding: 0.5rem;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
}
.share-foot .row-action.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
  font-weight: 500;
}
/* Phones: the three share one line, or fill the lines they need. */
@media (max-width: 639.98px) {
  .share-foot .row-action {
    flex: 1 1 auto;
    justify-content: center;
    padding-inline: 0.625rem;
  }
}
@media (hover: hover) {
  .share-foot .row-action.primary:hover:not(:disabled) {
    background: var(--accent-hover);
  }
}
.share-foot .row-action:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
.share-foot .row-action[aria-busy='true'] {
  cursor: progress;
}
/* In the button's own text colour, as an accent spinner would vanish on the accent button. */
.action-spinner {
  width: 1rem;
  height: 1rem;
  border: 2px solid color-mix(in srgb, currentColor 30%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
}

.shape-toggle {
  font-size: 0.75rem;
}

.link-button {
  flex-shrink: 0;
  min-height: 2.75rem;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 2px;
}
.link-button:hover {
  color: var(--accent);
}

.retry {
  min-height: 2.75rem;
  padding: 0 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
}
</style>
