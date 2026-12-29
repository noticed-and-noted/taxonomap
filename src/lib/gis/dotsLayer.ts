/** GIS mode's layer of dots, one for every place with a record: which it shows, whether it is on and how strongly. */
import { EVERY_DOT } from '~/lib/map/dotTiles';
import { DEFAULT_STRENGTH, MAX_STRENGTH, MIN_STRENGTH } from './layers';

/** There is one, always over the hexagons, so it isn't among the layers that can be stacked. */
export interface DotsLayer {
  /** The set of dots, by its files' name (`DOT_SETS`). */
  set: string;
  isOn: boolean;
  /** How strongly it is drawn, in percent. */
  strength: number;
}

/** Off until asked for, as its files are a download of their own. */
export const DEFAULT_DOTS: DotsLayer = { set: EVERY_DOT, isOn: false, strength: DEFAULT_STRENGTH };

/** The layer in the address: its set, `~` when it is off, and its strength. */
const DOTS_PATTERN = /^([a-z]+)(~?)_(\d{2,3})$/;

/** The layer as the page's address holds it. */
export const encodeDots = ({ set, isOn, strength }: DotsLayer): string => `${set}${isOn ? '' : '~'}_${strength}`;

/**
 * The layer in an address.
 * @param sets The names of the sets there are.
 * @returns Undefined when it can't be read.
 */
export function decodeDots(text: string, sets: readonly string[]): DotsLayer | undefined {
  const [, set = '', off = '', strengthText = ''] = DOTS_PATTERN.exec(text) ?? [];
  const strength = Number(strengthText);
  if (!sets.includes(set) || strength < MIN_STRENGTH || strength > MAX_STRENGTH) return undefined;
  return { set, isOn: !off, strength };
}
