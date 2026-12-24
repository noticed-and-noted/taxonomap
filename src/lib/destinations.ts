/** Where the header search can go: the map's modes, Analyse's two tabs and the app's other pages. */
import type { AnalyseTab } from '~/stores/analyse';
import type { MapMode } from '~/stores/mode';
import { MODE_OPTIONS } from './map-modes';
import { APP_PAGES } from './site-pages';

/** The map page's destinations: its modes, with Analyse as its two tabs. */
export type MapDestinationId = Exclude<MapMode, 'analyse'> | AnalyseTab;

export type DestinationId = MapDestinationId | 'tree';

export interface Destination {
  id: DestinationId;
  label: string;
  /** A few words on what it shows, beside its name. */
  description: string;
  /** 24×24 stroke path. */
  icon: string;
  /** Other words that find it by typing. */
  relatedWords: readonly string[];
}

/** The Tree of Life's address. */
export const TREE_PATH = '/tree/';

/** Fewer typed characters start too many species' names to put a page ahead of them. */
const MIN_MATCH_LENGTH = 3;

const modeIcon = (mode: MapMode) => MODE_OPTIONS.find((option) => option.value === mode)!.icon;

/** Every destination, in the order they are listed. */
export const DESTINATIONS: readonly Destination[] = [
  {
    id: 'explore',
    label: 'Explore',
    description: 'Species and records',
    icon: modeIcon('explore'),
    relatedWords: ['map', 'records', 'filter'],
  },
  {
    id: 'near',
    label: 'Near me',
    description: 'Records around you',
    icon: modeIcon('near'),
    relatedWords: ['nearby', 'local', 'radius', 'around'],
  },
  {
    id: 'richness',
    label: 'Richness',
    description: 'How well recorded',
    // A hexagon within a hexagon.
    icon: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9zM12 8l3.5 2v4L12 16l-3.5-2v-4z',
    relatedWords: ['analyse', 'recorded', 'coverage'],
  },
  {
    id: 'series',
    label: 'Time series',
    description: 'Migration and spread',
    icon: modeIcon('analyse'),
    relatedWords: ['analyse', 'migration', 'spread', 'years', 'months'],
  },
  {
    id: 'areas',
    label: 'Areas',
    description: 'Draw and compare places',
    icon: modeIcon('areas'),
    relatedWords: ['draw', 'compare', 'polygon'],
  },
  {
    id: 'tree',
    label: 'Tree of Life',
    description: 'Every group',
    icon: APP_PAGES.find((page) => page.href === TREE_PATH)!.icon,
    relatedWords: ['taxonomy', 'groups'],
  },
];

/** The destinations whose name, a word of it, or a related word starts with the typed text. */
export function destinationsMatching(text: string): Destination[] {
  const typed = text.trim().toLowerCase();
  if (typed.length < MIN_MATCH_LENGTH) return [];
  return DESTINATIONS.filter(({ label, relatedWords }) => {
    const name = label.toLowerCase();
    return [name, ...name.split(' '), ...relatedWords].some((word) => word.startsWith(typed));
  });
}
