/**
 * The share card: whether it is open, the shape the viewer last picked (remembered per browser), and what the image
 * says about the map in each mode. Explore and Near me save a still; Analyse, with a species, a GIF of its timeline.
 */
import { atom, computed } from 'nanostores';
import {
  getOccurrence,
  getOrganization,
  MONTHS_IN_YEAR,
  occurrenceFacets,
  usableImages,
  type OccurrenceFilter,
  type Rank,
} from '~/lib/gbif';
import { aboutKey, recordScientificName } from '~/lib/record-fields';
import { SHARE_FORMATS } from '~/lib/share/format';
import { shareRecord, type ShareRecord } from '~/lib/share/record';
import { loadPhoto, type SharePhoto } from '~/lib/share/topSpecies';
import { photosForTaxon } from '~/lib/species/groups';
import { capitalise, compact, countryName, MONTH_NAMES } from '~/lib/format';
import { BASEMAPS, type BasemapId, type Theme } from '~/lib/basemaps';
import {
  clampCustomSide,
  DEFAULT_CUSTOM_SIZE,
  SHARE_RESOLUTIONS,
  SHARE_SHAPES,
  SHARE_UI_SCALES,
  type ImageSize,
  type ShareCaption,
  type ShareShape,
  type ShareTimelineBars,
  type TimelineBar,
} from '~/lib/share/compose';
import { migrationValueText, spreadValueText } from '~/lib/analyse/effort';
import { STARTING_SPECIES } from '~/lib/analyse/starting-species';
import { PLAYBACK_SPEEDS, type PlaybackSpeed } from '~/lib/analyse/timeline';
import type { PhotoTaxon } from '~/lib/photos/taxon-photos';
import { slugify } from '~/lib/species/names';
import type { MapFrame } from '~/lib/map/frameLayers';
import { EMPTY } from '~/lib/map/style';
import { currentTheme } from '~/lib/theme';
import {
  $analyseGroup,
  $analysePlayback,
  $analyseTaxon,
  $analyseView,
  $analyseYears,
  $spreadHeat,
  $spreadYearOnly,
  yearsIncluded,
} from './analyse';
import { $dotGroup, $dotsState } from './dots';
import { $basemap, $openRecord } from './explorer';
import { $filterPills } from './filters';
import { $mode } from './mode';
import { $nearAt, $nearRadius, $nearThisMonth, $nearTotal } from './near';
import { $nearFilter } from './near-filter';
import { $spreadBars, $spreadMap, $spreadRange, spreadMapAt } from './spread';
import { $mapBaseline, $mapFilter } from './map-filter';
import { $densityPeak } from './map-messages';
import { $migrationMinRecords, $migrationMonths, $migrationRecordScale, migrationRecordScaleAt } from './migration';
import { rememberedChoice } from './remembered-choice';
import { $shareBars } from './share-bars';
import { $taxa, lookupTaxon, type TaxonInfo } from './taxon';

export const SHARE_SHAPE_KEY = 'share-shape';
const DEFAULT_SHAPE: ShareShape = 'landscape';

/** Each basemap's credit, which the image has to carry as the map's own credits do. */
export const BASEMAP_CREDITS: Record<BasemapId, string> = {
  plain: 'Map © OpenStreetMap contributors, OpenFreeMap',
  // Its place names are the plain map's.
  satellite: 'Sentinel-2 cloudless by EOX (Copernicus data) · Labels © OpenStreetMap contributors, OpenFreeMap',
};

/** The image's shape. */
const shapeChoice = rememberedChoice(SHARE_SHAPE_KEY, SHARE_SHAPES);

export const $shareShape = computed(shapeChoice.$choice, (shape) => shape ?? DEFAULT_SHAPE);

/** Picks the image's shape and remembers it for next time. */
export const setShareShape = shapeChoice.choose;

// The card's settings, each remembered as picked; until then each starts as its default (or the page's own).
export const shareResolutionChoice = rememberedChoice('share-resolution', { ...SHARE_RESOLUTIONS, custom: true });
export const shareFormatChoice = rememberedChoice('share-format', SHARE_FORMATS);
export const shareBasemapChoice = rememberedChoice('share-basemap', BASEMAPS);
export const shareThemeChoice = rememberedChoice<Theme>('share-theme', { dark: true, light: true });
export const shareUiScaleChoice = rememberedChoice('share-ui-scale', SHARE_UI_SCALES);
/** Whether the image's map shows the basemap's place names. */
export const sharePlaceNamesChoice = rememberedChoice('share-place-names', { on: true, off: false });
/** Whether a still has the Top 5 species panel. */
export const shareTopSpeciesChoice = rememberedChoice('share-top-species', { on: true, off: false });
const shareSpeedChoice = rememberedChoice('share-speed', PLAYBACK_SPEEDS);

const CUSTOM_SIZE_KEY = 'share-custom-size';

/** The custom size last set, stored as "WIDTHxHEIGHT" and kept to the allowed range. */
function savedCustomSize(): ImageSize {
  if (typeof window === 'undefined') return DEFAULT_CUSTOM_SIZE;
  try {
    const stored = localStorage.getItem(CUSTOM_SIZE_KEY);
    if (stored === null) return DEFAULT_CUSTOM_SIZE;
    const [width = Number.NaN, height = Number.NaN] = stored.split('x').map(Number);
    return {
      width: clampCustomSide(width, DEFAULT_CUSTOM_SIZE.width),
      height: clampCustomSide(height, DEFAULT_CUSTOM_SIZE.height),
    };
  } catch {
    return DEFAULT_CUSTOM_SIZE;
  }
}

/** The image's size, in pixels, when its resolution is Custom. */
export const $shareCustomSize = atom<ImageSize>(savedCustomSize());

/** Sets the custom size, already kept to the allowed range, and remembers it. */
export function setShareCustomSize(size: ImageSize): void {
  try {
    localStorage.setItem(CUSTOM_SIZE_KEY, `${size.width}x${size.height}`);
  } catch {
    /* Storage unavailable (private mode, blocked): keep the in-memory size. */
  }
  $shareCustomSize.set(size);
}

/** Whether the custom width and height keep their ratio as either is typed. */
export const shareRatioChoice = rememberedChoice('share-custom-ratio', { linked: true, free: false });

/** Picks the GIF's speed and remembers it, leaving Analyse's Playback as it is. */
export function setShareSpeed(speed: PlaybackSpeed): void {
  shareSpeedChoice.choose(speed);
  $shareSpeed.set(speed);
}

/** Whether the share card is open. */
export const $shareOpen = atom(false);

/** The record the share card shows in place of the map's own view: set only by a record's own Share button. */
export const $shareRecord = atom<number | null>(null);

/** How fast a GIF steps through its frames: the speed last picked, or Analyse's Playback until one is, never changing it. */
export const $shareSpeed = atom<PlaybackSpeed>('normal');

/**
 * Opens the share card, on a record when one is given, or on the map's view.
 * @param recordKey The GBIF key of the record to share, from a record's own Share button.
 */
export function openShare(recordKey: number | null = null): void {
  $shareRecord.set(recordKey);
  $shareSpeed.set(shareSpeedChoice.$choice.get() ?? $analysePlayback.get());
  $shareOpen.set(true);
}

/** Opens the share card from a Share this view button: on the record open in Explore's or Near me's list, else the view. */
export function openMapShare(): void {
  // Analyse lists no records, so a record left in the address from another mode isn't the one on show.
  openShare($mode.get() === 'analyse' ? null : $openRecord.get());
}

/** A Share this view button's press: opens the share card, or closes it, unless there is nothing to share yet. */
export function toggleMapShare(): void {
  if ($shareBlockedReason.get() !== null) return;
  if ($shareOpen.get()) closeShare();
  else openMapShare();
}

/** Closes the share card; the next one opens on the map's view unless a record asks again. */
export function closeShare(): void {
  $shareOpen.set(false);
  $shareRecord.set(null);
}

/** The caption less its legend, which depends on the grid the image is drawn with. */
export type ShareWords = Omit<ShareCaption, 'legend'>;

type CaptionWords = Pick<ShareCaption, 'title' | 'scientificName' | 'italicTitle' | 'subtitle' | 'featured'>;
type TitleWords = Pick<CaptionWords, 'title' | 'scientificName' | 'italicTitle'>;

/** A taxon's common name as the title with its scientific name beside it, or the scientific name alone. */
function taxonTitle(taxon: TaxonInfo): TitleWords {
  if (!taxon.commonName) return { title: taxon.scientificName, italicTitle: true };
  return { title: capitalise(taxon.commonName), scientificName: taxon.scientificName };
}

/** Explore's words: the taxa picked, then the other filters set. */
function exploreWords(): CaptionWords {
  const taxa = $taxa.get();
  const subtitle = $filterPills
    .get()
    .map((pill) => pill.text)
    .join(' · ');
  if (taxa.length === 1) return { ...taxonTitle(taxa[0]!), subtitle };
  const names = taxa.map((taxon) => taxon.commonName ?? taxon.scientificName);
  return { title: names.length ? names.join(', ') : 'All recorded life', subtitle };
}

/** The words for the record open in Explore's list: its species' name, then "record". */
async function recordWords(key: number): Promise<CaptionWords> {
  const occurrence = await getOccurrence(key);
  const taxonKey = aboutKey(occurrence);
  const taxon = taxonKey === undefined ? null : await lookupTaxon(taxonKey);
  const name = taxon?.commonName ? capitalise(taxon.commonName) : recordScientificName(occurrence);
  return { title: name ? `${name} record` : 'Record', subtitle: '' };
}

/** GBIF's code for records with no known country. */
const UNKNOWN_COUNTRY = 'ZZ';

/**
 * The country most of Near me's records are in, by name: the same GBIF search, already sent the area, as the panel's.
 * @returns Null with no area or no records, or when GBIF can't say now.
 */
async function nearCountry(): Promise<string | null> {
  if (!$nearAt.get()) return null;
  try {
    const { facets } = await occurrenceFacets(topSpeciesFilter(undefined), ['country'], { facetLimit: 1 });
    const code = facets['country']?.[0]?.name;
    return code && code !== UNKNOWN_COUNTRY ? countryName(code) : null;
  } catch {
    // The title does without the country rather than fail the image.
    return null;
  }
}

/** Near me's words: the country, then the records inside the radius, the radius and whether it keeps to this month. */
async function nearWords(): Promise<CaptionWords> {
  const total = $nearTotal.get();
  const details = [
    total === null ? '' : `${compact(total)} records`,
    `${$nearRadius.get()} km radius`,
    $nearThisMonth.get() ? 'This month, any year' : '',
  ];
  const country = await nearCountry();
  return { title: country ? `Records in ${country}` : 'Records nearby', subtitle: details.filter(Boolean).join(' · ') };
}

/** A taxon's lead photo, as the tables show it; null when it has none a canvas may draw, or the lookup fails. */
async function taxonPhoto(taxon: PhotoTaxon): Promise<SharePhoto | null> {
  try {
    const photos = await photosForTaxon(taxon);
    return await loadPhoto(photos.images.get(taxon.key), '800x');
  } catch {
    // The title card does without a photo rather than fail the image.
    return null;
  }
}

/**
 * Analyse's words: the species, which names the file, and for the panel its photo, names and years.
 */
async function analyseWords(speciesKey: number): Promise<CaptionWords> {
  const taxon = await lookupTaxon(speciesKey);
  // A link can name any taxon; a failed lookup is most likely a species, as the picker offers.
  const photo = await taxonPhoto({ key: speciesKey, rank: taxon?.rank ?? 'SPECIES' });
  const names = analyseTitle(speciesKey, taxon);
  const [first, last] = yearsIncluded($analyseYears.get());
  const details = [{ label: 'Years', value: `${first}–${last}` }];
  const featured = {
    name: names.title,
    isScientific: Boolean(names.italicTitle),
    scientificName: names.scientificName,
    photo,
    details,
  };
  return { ...names, subtitle: '', featured };
}

/** The species' names as Analyse's panel shows them: the starting list's own, else as Explore names it. */
function analyseTitle(speciesKey: number, taxon: TaxonInfo | null): TitleWords {
  const picked = STARTING_SPECIES.find((species) => species.key === speciesKey);
  if (picked) return taxonTitle({ ...picked, rank: 'SPECIES' });
  return taxon ? taxonTitle(taxon) : { title: `Species ${speciesKey}` };
}

/** Why there is no view to share yet, in words: Near me needs an area, Analyse a species, and Dots its dots, first; null when there is. */
export const $shareBlockedReason = computed(
  [$mode, $nearAt, $analyseTaxon, $dotsState],
  (mode, area, speciesKey, dots) => {
    if (mode === 'near' && area === null) return 'Choose an area to share this view';
    if (mode === 'analyse' && speciesKey === null) return 'Choose a species to share this view';
    if (mode === 'dots' && !dots.totals) return 'The dots have not loaded yet';
    return null;
  },
);

/** Whether the image is a GIF: Analyse with a species, whose timeline it plays. */
export const $shareMakesGif = computed(
  [$mode, $analyseTaxon],
  (mode, speciesKey) => mode === 'analyse' && speciesKey !== null,
);

/** The species Analyse shows, or null outside Analyse or before one is picked. */
const analysedSpecies = () => ($shareMakesGif.get() ? $analyseTaxon.get() : null);

/**
 * What the image says about the map as it is now.
 * @param basemap The image's basemap, which it credits.
 */
export async function shareWords(basemap: BasemapId = $basemap.get()): Promise<ShareWords> {
  const speciesKey = analysedSpecies();
  const recordKey = $shareRecord.get();
  let words: CaptionWords;
  if (speciesKey !== null) words = await analyseWords(speciesKey);
  // A record that can't be looked up now leaves the view's own words.
  else if (recordKey !== null) words = await recordWords(recordKey).catch(viewWords);
  else words = await viewWords();
  return { ...words, credit: BASEMAP_CREDITS[basemap] };
}

/** What Dots shows: every record's place, or a group's, and how many there are. */
function dotWords(): CaptionWords {
  const group = $dotGroup.get();
  const { totals } = $dotsState.get();
  return {
    title: group ? `${group.label}, everywhere they are recorded` : 'Every place life has been recorded',
    subtitle: totals ? `${compact(totals.records)} records at ${compact(totals.places)} places` : '',
  };
}

/** The words for Near me's area, Dots' group or Explore's filters. */
const viewWords = async (): Promise<CaptionWords> => {
  if ($mode.get() === 'dots') return dotWords();
  return $mode.get() === 'near' ? nearWords() : exploreWords();
};

/**
 * The words with the viewer's own title, which is plain text: only the map's own title is a scientific name.
 * @param title What the viewer typed; blank keeps the map's own title.
 */
export function withTitle(words: ShareWords, title: string): ShareWords {
  const typed = title.trim();
  if (!typed || typed === words.title) return words;
  return { ...words, title: typed, italicTitle: false };
}

/** The words for a hex picked on the preview: the map's title, then "in this hex", upright as it is no longer a name alone. */
export function inThisHex(words: ShareWords): ShareWords {
  return { ...words, title: `${words.title} in this hex`, italicTitle: false };
}

/** @returns The file name for the image, from its title (and Analyse's view). */
export function shareFileName(title: string, extension: string): string {
  const view = analysedSpecies() === null ? '' : `-${$analyseView.get()}`;
  return `taxonomap-${slugify(title)}${view}.${extension}`;
}

/** Ranks that hold one species: a species, or a form of one. */
const ONE_SPECIES_RANKS: readonly Rank[] = ['SPECIES', 'SUBSPECIES', 'VARIETY', 'FORM'];

/** Whether the What filter picks one species, so the image's panel holds it alone. */
export function filtersOneSpecies(): boolean {
  const taxa = $taxa.get();
  return taxa.length === 1 && ONE_SPECIES_RANKS.includes(taxa[0]!.rank);
}

/**
 * The records the species panel counts: those inside Near me's radius, or the map's inside the area given (the hex
 * picked, or what the image shows).
 * @param area The area's WKT; undefined for the whole world.
 */
export function topSpeciesFilter(area: string | undefined): OccurrenceFilter {
  const near = $mode.get() === 'near' ? $nearFilter.get() : null;
  return near ?? { ...$mapFilter.get(), geometry: area };
}

/**
 * The record open in Explore's list, for the image's panel: its common name looked up and its first photo loaded.
 * @throws When GBIF can't send the record.
 */
export async function loadShareRecord(key: number): Promise<ShareRecord> {
  const occurrence = await getOccurrence(key);
  const taxonKey = aboutKey(occurrence);
  const publisherKey = occurrence.publishingOrgKey;
  const [taxon, photo, organization] = await Promise.all([
    taxonKey === undefined ? null : lookupTaxon(taxonKey),
    loadPhoto(usableImages(occurrence)[0], '800x'),
    // A failed lookup just leaves the publisher out, as in the record view.
    publisherKey ? getOrganization(publisherKey).catch(() => null) : null,
  ]);
  return shareRecord(occurrence, { commonName: taxon?.commonName, publisher: organization?.title }, photo);
}

/** The steps a GIF runs through (Migration's months or Spread's years), each one's name and what its frame shows. */
export interface ShareTimeline {
  steps: number[];
  label: (step: number) => string;
  frameAt: (step: number) => MapFrame;
  /** A bar for each step, as on the Analyse panel's chart; at 0 while they are counted. */
  bars: readonly TimelineBar[];
  /** The bars are still being counted for the area the image shows. */
  isLoading: boolean;
  /** A bar's value in the words of its measure ("0.4% of bird records"). */
  valueText: (value: number) => string;
  /** Spread by first record: each bar its new cells on those recorded before. */
  isStacked: boolean;
  /** Spread counts each year alone, so a bar's cells are those recorded that year, not every one so far. */
  isYearOnly: boolean;
}

/** What a GIF frame's caption says of its step: its name, and the timeline's bars with its own picked out. */
export function stepCaption(
  timeline: ShareTimeline,
  step: number,
): Pick<ShareCaption, 'stepLabel' | 'stepValue' | 'timeline'> {
  const { bars, isLoading, isStacked, isYearOnly } = timeline;
  const current = timeline.steps.indexOf(step);
  const barsShown: ShareTimelineBars = { bars, isLoading, isStacked, isYearOnly, current };
  const bar = bars[current];
  const stepValue = isLoading || !bar ? '' : timeline.valueText(bar.value);
  return { stepLabel: timeline.label(step), stepValue, timeline: barsShown };
}

/** The species' group as it reads before "records" ("bird"). */
const groupName = () => $analyseGroup.get()?.name ?? 'group';

/**
 * A bar for each step, from the bars counted for the area the image shows, each with the word under it.
 * @param labelOf The word under a step's bar, if any.
 */
function timelineBars(steps: readonly number[], labelOf: (step: number) => string | undefined) {
  const counted = $shareBars.get();
  const bars = steps.map((step, index) => ({
    value: counted?.[index]?.value ?? 0,
    fresh: counted?.[index]?.fresh ?? 0,
    label: labelOf(step),
  }));
  return { bars, isLoading: counted === null };
}

/** The whole numbers from `first` to `last`. */
const span = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_unused, index) => first + index);

/** A month on Migration's map: its records (and baseline), loaded for the frame alone, and how they're coloured. */
function migrationFrame(month: number): MapFrame {
  const baseline = $mapBaseline.get();
  return {
    kind: 'hexes',
    tiles: { filter: { ...$mapFilter.get(), months: [month] }, baseline: baseline && { ...baseline, months: [month] } },
    recordScale: migrationRecordScaleAt(month),
    peak: null,
    minRecords: $migrationMinRecords.get(),
  };
}

/**
 * What the map shows now, for the share card's preview and a still image, which load it for their own view: Spread's
 * cells for its year, the dots, or the hexes as the page draws them.
 * @param theme The image's theme, which the dots have colours of their own in.
 */
export function currentShareFrame(theme: Theme = currentTheme()): MapFrame {
  if ($mode.get() === 'dots') {
    const { name, totals } = $dotsState.get();
    return { kind: 'dots', set: { name, share: totals?.share ?? 1, theme } };
  }
  // Spread's cells while they load too, so the preview never starts the occurrence hexes in their place.
  const spreadCells = $spreadMap.get();
  if (spreadCells) return { kind: 'spread', cells: spreadCells };
  return {
    kind: 'hexes',
    tiles: { filter: $mapFilter.get(), baseline: $mapBaseline.get() },
    recordScale: $migrationRecordScale.get(),
    peak: $densityPeak.get(),
    minRecords: $migrationMinRecords.get(),
  };
}

/**
 * Analyse's timeline when it has a species to play, so the image is a GIF. The page's month or year stays put: each
 * frame says what to draw for its own step.
 * @returns The timeline, or null for a still.
 */
export function shareTimeline(): ShareTimeline | null {
  if (analysedSpecies() === null) return null;
  if ($analyseView.get() === 'migration') {
    return {
      steps: span(1, MONTHS_IN_YEAR),
      label: (month) => MONTH_NAMES[month - 1]!,
      frameAt: migrationFrame,
      ...timelineBars(span(1, MONTHS_IN_YEAR), (month) => MONTH_NAMES[month - 1]![0]!),
      valueText: (value) => migrationValueText($migrationMonths.get()?.measure ?? 'none', groupName(), value),
      isStacked: false,
      isYearOnly: false,
    };
  }
  const years = span(...$spreadRange.get());
  return {
    steps: years,
    label: String,
    frameAt: (year) => ({ kind: 'spread', cells: spreadMapAt(year) ?? EMPTY }),
    ...timelineBars(years, (year) => (year === years[0] || year === years.at(-1) ? String(year) : undefined)),
    valueText: (value) => spreadValueText($spreadBars.get()?.measure ?? 'cells', groupName(), value),
    isStacked: !$spreadHeat.get(),
    isYearOnly: $spreadYearOnly.get(),
  };
}
