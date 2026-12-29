/** GIS mode's map layers: what each shows, whether it is on and how strongly, in the order they are stacked. */

/** What a layer colours the hexagons by: how well recorded a group is, or how many records there are. */
export type LayerSubject =
  | {
      kind: 'recorded';
      /** The group, as a link names it (`groupRef`); null for all life. */
      group: string | null;
    }
  | { kind: 'records' };

export interface MapLayer {
  subject: LayerSubject;
  isOn: boolean;
  /** How strongly it is drawn, in percent. */
  strength: number;
}

export const MIN_STRENGTH = 10;
export const MAX_STRENGTH = 100;
export const DEFAULT_STRENGTH = 90;
/** Each layer that is on loads and draws maps of its own. */
export const MAX_LAYERS = 8;

/** Records at which each colour after the first starts, on the "How many records" layer. */
export const RECORD_BINS = [10, 100, 1000, 10_000, 50_000, 200_000];

const BIRDS = 'Aves.class.Chordata';

const layer = (subject: LayerSubject, isOn: boolean): MapLayer => ({ subject, isOn, strength: DEFAULT_STRENGTH });

/** What the mode opens with, the top layer first. */
export const DEFAULT_LAYERS: readonly MapLayer[] = [
  layer({ kind: 'recorded', group: BIRDS }, true),
  layer({ kind: 'recorded', group: null }, false),
  layer({ kind: 'records' }, false),
];

const LAYER_SEPARATOR = '*';
const ALL_LIFE_NAME = 'life';
const RECORDS_NAME = 'records';
/** A layer in the address: its subject, `~` when it is off, and its strength. */
const LAYER_PATTERN = /^([A-Za-z.-]+?)(~?)_(\d{2,3})$/;
const GROUP_PATTERN = /^[A-Za-z-]+\.[a-z]+\.[A-Za-z-]+$/;

/** A layer's subject as one name, which no two layers of a map share. */
export function subjectName(subject: LayerSubject): string {
  return subject.kind === 'records' ? RECORDS_NAME : (subject.group ?? ALL_LIFE_NAME);
}

function subjectOf(name: string): LayerSubject | undefined {
  if (name === RECORDS_NAME) return { kind: 'records' };
  if (name === ALL_LIFE_NAME) return { kind: 'recorded', group: null };
  return GROUP_PATTERN.test(name) ? { kind: 'recorded', group: name } : undefined;
}

function decodeLayer(text: string): MapLayer | undefined {
  const [, name = '', off = '', strengthText = ''] = LAYER_PATTERN.exec(text) ?? [];
  const subject = subjectOf(name);
  const strength = Number(strengthText);
  if (!subject || strength < MIN_STRENGTH || strength > MAX_STRENGTH) return undefined;
  return { subject, isOn: !off, strength };
}

/** Layers as the page's address holds them. */
export function encodeLayers(layers: readonly MapLayer[]): string {
  return layers
    .map(({ subject, isOn, strength }) => `${subjectName(subject)}${isOn ? '' : '~'}_${strength}`)
    .join(LAYER_SEPARATOR);
}

/**
 * The layers in an address, each subject once.
 * @returns Undefined when none can be read.
 */
export function decodeLayers(text: string): MapLayer[] | undefined {
  const bySubject = new Map<string, MapLayer>();
  for (const part of text.split(LAYER_SEPARATOR)) {
    const decoded = decodeLayer(part);
    if (decoded && !bySubject.has(subjectName(decoded.subject))) bySubject.set(subjectName(decoded.subject), decoded);
  }
  return bySubject.size ? [...bySubject.values()].slice(0, MAX_LAYERS) : undefined;
}

/** The layers with one changed. */
export function withLayer(layers: readonly MapLayer[], index: number, change: Partial<MapLayer>): MapLayer[] {
  return layers.map((entry, position) => (position === index ? { ...entry, ...change } : entry));
}

/** The layers with one moved up (-1) or down (1) the stack; as they were when it is already at that end. */
export function withLayerMoved(layers: readonly MapLayer[], index: number, step: -1 | 1): MapLayer[] {
  const next = [...layers];
  const other = next[index + step];
  if (!other) return next;
  next[index + step] = next[index]!;
  next[index] = other;
  return next;
}

/** Whether a layer shows how well recorded a group is. */
const isRated = ({ subject }: MapLayer): boolean => subject.kind === 'recorded';

/** The layers with one showing and the others off, as they would cover it; added at the top if it isn't among them. */
export function showingOnly(layers: readonly MapLayer[], subject: LayerSubject): MapLayer[] {
  const wanted = subjectName(subject);
  const others = layers.map((entry) => ({ ...entry, isOn: subjectName(entry.subject) === wanted }));
  if (others.some(({ isOn }) => isOn)) return others;
  return [layer(subject, true), ...others].slice(0, MAX_LAYERS);
}

/** The group the panel's ratings are for: the top one showing, else the top one listed, else all life. */
export function ratedGroup(layers: readonly MapLayer[]): string | null {
  const rated = layers.filter(isRated);
  const top = rated.find(({ isOn }) => isOn) ?? rated[0];
  return top?.subject.kind === 'recorded' ? top.subject.group : null;
}

/** The groups of the first two ratings layers, for the table's columns; all life makes up the number. */
export function tableGroups(layers: readonly MapLayer[]): (string | null)[] {
  const groups = layers.flatMap(({ subject }) => (subject.kind === 'recorded' ? [subject.group] : []));
  return [...new Set([ratedGroup(layers), ...groups, null])].slice(0, 2);
}
