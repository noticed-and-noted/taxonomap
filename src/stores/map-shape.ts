/** Whether the map is a globe or flat (a map button, and map settings), remembered per browser. A globe until picked. */
import { computed } from 'nanostores';
import { rememberedChoice } from './remembered-choice';

/** The map's shapes, by name, with the words they go by. */
export const MAP_SHAPES = { globe: 'Globe', flat: 'Flat' } as const;
export type MapShape = keyof typeof MAP_SHAPES;

const DEFAULT_SHAPE: MapShape = 'globe';

const { $choice, choose } = rememberedChoice<MapShape>('map-shape', MAP_SHAPES);

export const $mapShape = computed($choice, (choice): MapShape => choice ?? DEFAULT_SHAPE);

/** Draws the map as a globe or flat, and remembers it. */
export const setMapShape = choose;

/** Whether the map is drawn flat, where a zoom is one size at every latitude. */
export const isMapFlat = (): boolean => $mapShape.get() === 'flat';
