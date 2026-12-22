/**
 * About: a species or group's own view in the map's side panel (or phone sheet), over a map of only its records.
 * The taxon is the What filter's one taxon, so the link, the back button and the filter controls all follow it.
 */
import { atom, computed } from 'nanostores';
import { ABOUT_LINK_START } from '~/lib/species/links';
import { ABOUT_TABS } from '~/lib/species/about';
import { $panel, $selectedHex, $taxonKey, $taxonKeys, clearHexSelection } from './explorer';
import { flyToRecords, shouldFitTaxa } from './fly-to-taxa';
import { setMapMode } from './mode';
import { codecs, hrefWith, isApplyingUrl, settleLink, urlAtom, visitLink } from './url-sync';

/** The open tab. Replaced, not pushed: stepping through the tabs adds no history. */
export const $aboutTab = urlAtom(codecs.enumOf('about', ABOUT_TABS, 'overview', { history: 'replace', scope: 'map' }));

/** The taxon About is open on, or null. */
export const $openAboutKey = computed([$panel, $taxonKey], (panel, taxonKey) => (panel === 'about' ? taxonKey : null));

/** The taxon About last showed, until it is closed; what its tucked panel and the way back to it go by. */
const $lastAboutKey = atom<number | null>(null);
const rememberAbout = () => $lastAboutKey.set($openAboutKey.get() ?? $lastAboutKey.get());
$openAboutKey.subscribe(() => {
  // The URL sets the stores one at a time, so wait for them all: part way, About can seem open on another filter's taxon.
  if (isApplyingUrl()) queueMicrotask(rememberAbout);
  else rememberAbout();
});

/** The taxon whose About is tucked aside (or its sheet slid down), or null. */
export const $tuckedAboutKey = computed(
  [$panel, $selectedHex, $taxonKey, $lastAboutKey],
  (panel, hex, taxonKey, lastKey) => (panel === 'none' && !hex && taxonKey === lastKey ? taxonKey : null),
);

/** Whether the results on show were reached from About: one of its cells, or all its records. */
export const $isAboutBehind = computed(
  [$panel, $taxonKey, $lastAboutKey],
  (panel, taxonKey, lastKey) => (panel === 'hex' || panel === 'results') && taxonKey !== null && taxonKey === lastKey,
);

/** Counts the flights About's range makes, so the phone's sheet can make room for each. */
export const $aboutFlights = atom(0);

// Clearing the species' filter (or adding another) leaves About nothing to show, open or tucked aside.
$taxonKey.listen((taxonKey) => {
  if (isApplyingUrl()) return;
  $aboutTab.set('overview');
  if (taxonKey !== null) return;
  forgetAbout();
  if ($panel.get() === 'about') $panel.set('results');
});

/** Where each About was opened from this visit, oldest first: the map's link just before. */
let origins: { openedKey: number; link: string }[] = [];

/** Puts Explore on About for a taxon, dropping any cell and other mode. */
function showAbout(taxonKey: number) {
  setMapMode('explore');
  clearHexSelection();
  $taxonKeys.set([taxonKey]);
  $panel.set('about');
}

/** Opens About on a taxon in one history step, and moves the map to its records. */
export function openAbout(taxonKey: number): void {
  if ($openAboutKey.get() === taxonKey) return;
  origins.push({ openedKey: taxonKey, link: hrefWith('/') });
  showAbout(taxonKey);
  if (shouldFitTaxa()) void flyToRecords();
}

/** Forgets the last About, so the panel's tab and the phone's button go back to Explore. */
export function forgetAbout(): void {
  $lastAboutKey.set(null);
  $aboutTab.set('overview');
}

/** Closes About, back to the panel, filters and view it was opened from, or to all records when a link opened it. */
export function closeAbout(): void {
  const openKey = $openAboutKey.get();
  // The browser's own Back may have passed over some, so find this one rather than taking the last.
  const position = origins.map((origin) => origin.openedKey).lastIndexOf(openKey ?? 0);
  const origin = origins[position];
  forgetAbout();
  if (!origin) {
    $taxonKeys.set([]);
    $panel.set('results');
    return;
  }
  origins = origins.slice(0, position);
  visitLink(origin.link);
}

/** Goes back to About from its cell's results or from all its records. */
export function returnToAbout(): void {
  clearHexSelection();
  $panel.set('about');
}

/** Flies to the taxon's records in one country, or to all of them. */
export function flyToAboutCountry(country: string | null): void {
  const taxonKey = $openAboutKey.get();
  if (taxonKey === null) return;
  $aboutFlights.set($aboutFlights.get() + 1);
  void flyToRecords({ taxonKey, ...(country && { country }) });
}

/** Tidies a link that opens About, in place: it wins over another mode or cell the link (or the last visit) left on. */
export function settleAboutLink(): void {
  if ($panel.get() !== 'about') return;
  const taxonKey = $taxonKey.get();
  settleLink(() => (taxonKey === null ? $panel.set('results') : showAbout(taxonKey)));
}

/** Opens a clicked About link in place on the map, rather than loading the page again. A new-tab click is left alone. */
export function openAboutFromLink(event: MouseEvent): void {
  const isNewTab = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  const link = (event.target as Element).closest<HTMLAnchorElement>(`a[href^="${ABOUT_LINK_START}"]`);
  if (!link || isNewTab) return;
  event.preventDefault();
  openAbout(Number(link.getAttribute('href')!.slice(ABOUT_LINK_START.length)));
}
