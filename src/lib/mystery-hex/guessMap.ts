/** Mystery Hex's globe: a plain basemap to put a pin on, with no records drawn that could give the answer away. */
import type { Map as MlMap, Marker, MapMouseEvent } from 'maplibre-gl';
import { readMapColors } from '~/lib/map/mapColors';
import { buildStyle, EMPTY } from '~/lib/map/style';
import { currentTheme } from '~/lib/theme';
import { mapPixelRatio, prefersReducedMotion } from '~/stores/reading';
import type { Place } from './geo';
import type { Puzzle } from './puzzles';

type MapLibre = typeof import('maplibre-gl');

const OPENING_VIEW = { center: [10, 20] as [number, number], zoom: 1.2 };
const MIN_ZOOM = 0.5;
/** Close enough to pick out a hexagon, and no closer: there is nothing more to see. */
const MAX_ZOOM = 8;
const ANSWER_ZOOM = 4.5;
const FLIGHT_MS = 2500;
/** How far, in pixels, a point may come back from the globe and still be on it. */
const ON_GLOBE_PX = 1;

/** What the game asks of its globe. */
export interface GuessMap {
  /** Shows the pin being placed, or takes it away. */
  showPin: (place: Place | null) => void;
  /** Shows the guesses made so far, numbered. */
  showGuesses: (guesses: readonly Place[]) => void;
  /** Outlines the answer and flies to it. */
  showAnswer: (puzzle: Puzzle) => void;
  zoomBy: (steps: number) => void;
  destroy: () => void;
}

function answerOutline(puzzle: Puzzle | null): GeoJSON.FeatureCollection {
  if (!puzzle) return EMPTY;
  const geometry = { type: 'Polygon' as const, coordinates: [puzzle.ring] };
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry }] };
}

const styleWith = (puzzle: Puzzle | null) =>
  buildStyle('plain', currentTheme(), readMapColors(), { hexes: null, selected: answerOutline(puzzle), near: EMPTY });

/** Clicks and taps on the globe, and Enter or Space at its middle, as places. */
function listenForPicks(map: MlMap, onPick: (place: Place) => void): void {
  map.on('click', ({ point, lngLat }: MapMouseEvent) => {
    // Off the globe, MapLibre answers with the horizon, which doesn't come back to the same point.
    const back = map.project(lngLat);
    if (Math.hypot(back.x - point.x, back.y - point.y) > ON_GLOBE_PX) return;
    const { lng, lat } = lngLat.wrap();
    onPick([lng, lat]);
  });
  map.getCanvas().addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    const { lng, lat } = map.getCenter().wrap();
    onPick([lng, lat]);
  });
}

function markerAt(maplibre: MapLibre, map: MlMap, place: Place, label: string): Marker {
  const element = document.createElement('div');
  element.className = label ? 'guess-marker' : 'guess-marker pending';
  element.textContent = label;
  return new maplibre.Marker({ element }).setLngLat([...place]).addTo(map);
}

/** Opens an empty globe in an element. */
async function openGlobe(maplibre: MapLibre, container: HTMLElement): Promise<MlMap> {
  const map = new maplibre.Map({
    container,
    style: await styleWith(null),
    ...OPENING_VIEW,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    attributionControl: { compact: true },
    maxPitch: 0,
    dragRotate: false,
    renderWorldCopies: false,
    pixelRatio: mapPixelRatio(),
  });
  map.touchZoomRotate.disableRotation();
  map.getCanvas().setAttribute('aria-label', 'Globe. Arrow keys move it, plus and minus zoom, Enter places your pin.');
  return map;
}

/**
 * Draws the globe in an element.
 * @param onPick Told each place the player picks.
 */
export async function createGuessMap(
  maplibre: MapLibre,
  container: HTMLElement,
  onPick: (place: Place) => void,
): Promise<GuessMap> {
  let answer: Puzzle | null = null;
  let pin: Marker | undefined;
  let guessMarkers: Marker[] = [];
  const map = await openGlobe(maplibre, container);
  listenForPicks(map, onPick);
  const restyle = async () => map.setStyle(await styleWith(answer), { diff: false });
  const themeObserver = new MutationObserver(() => void restyle());
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return {
    showPin(place) {
      pin?.remove();
      pin = place ? markerAt(maplibre, map, place, '') : undefined;
    },
    showGuesses(guesses) {
      guessMarkers.forEach((marker) => marker.remove());
      guessMarkers = guesses.map((guess, index) => markerAt(maplibre, map, guess, String(index + 1)));
    },
    showAnswer(puzzle) {
      answer = puzzle;
      void restyle();
      const duration = prefersReducedMotion() ? 0 : FLIGHT_MS;
      map.flyTo({ center: [...puzzle.centre], zoom: ANSWER_ZOOM, duration });
    },
    zoomBy: (steps) => void map.zoomTo(map.getZoom() + steps),
    destroy() {
      themeObserver.disconnect();
      map.remove();
    },
  };
}
