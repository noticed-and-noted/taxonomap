/** The shapes Patient Zero passes around. */
import type { Port } from './ports';

export type InvaderId = 'rat' | 'starling' | 'toad' | 'hyacinth' | 'mosquito' | 'mussel';

/** The climate an invader can live in. */
export interface Needs {
  /** Mean of the coldest month it lives through, in °C. */
  coldest: number;
  /** Mean of the warmest month it needs at least, in °C. */
  summer: number;
  /** Mean of the warmest month it stands at most, in °C. */
  hottest: number;
  /** Millimetres of rain a year it is comfortable with. */
  rain: number;
}

/** A species to play, its strengths from 0 to 1. */
export interface Invader {
  id: InvaderId;
  taxonKey: number;
  english: string;
  plural: string;
  scientific: string;
  /** What the first one is called unless the player has a better idea. */
  nickname: string;
  /** One line on what it is like to play. */
  pitch: string;
  needs: Needs;
  /** Chance a full cell reaches each neighbour in a turn. */
  spread: number;
  /** How fast a new colony fills its cell. */
  growth: number;
  /** Chance a full cell throws a colony two cells away. */
  leap: number;
  /** How well it lives through 8,000 km at sea. */
  voyage: number;
  stealth: number;
  toughness: number;
  /** Ports in or by its native range. */
  starts: readonly string[];
  /** The enemy the world lets loose on it. */
  hunter: string;
  /** What the real one did. */
  fact: string;
}

export type Continent = 'EUROPE' | 'AFRICA' | 'ASIA' | 'OCEANIA' | 'NORTH_AMERICA' | 'SOUTH_AMERICA';

/** A cell that can be lived in. Everything about the land is listed in the same order, so a place is one number. */
export interface Place {
  /** The cell's number on the globe. */
  cell: number;
  /** Mean temperatures of the coldest and warmest months, in °C. */
  coldest: number;
  warmest: number;
  /** Millimetres a year. */
  rain: number;
  country: string;
  continent: Continent;
  name: string;
  /** Places over a shared edge. */
  neighbours: readonly number[];
}

export interface PortPlace extends Port {
  place: number;
}

export interface World {
  places: readonly Place[];
  /** How much of each cell of the globe is land, from 0 to 9. */
  land: Uint8Array;
  ports: readonly PortPlace[];
  /** Coast lines as longitudes and latitudes. */
  coast: readonly (readonly [number, number])[][];
  /** For each invader, the turn by which the real one had been recorded in each place, or -1. */
  records: Readonly<Record<InvaderId, Int8Array>>;
}

/** What a game is played on. */
export interface Table {
  world: World;
  invader: Invader;
}

export type TraitId =
  | 'litters'
  | 'restless'
  | 'leaps'
  | 'anywhere'
  | 'stowaway'
  | 'crate'
  | 'unseen'
  | 'cargo'
  | 'hardy'
  | 'night'
  | 'resistant'
  | 'survivors';

/** Something to do once, for points. */
export type ActId = 'swarm' | 'blend';

export interface Ship {
  id: string;
  from: PortPlace;
  to: PortPlace;
  km: number;
  /** Chance that a stowaway founds a colony. */
  chance: number;
  /** What stands in its way most. */
  risk: 'climate' | 'voyage' | 'inspection';
}

export type Outcome = 'landed' | 'lost' | 'caught';

/** How a ship with a stowaway fared. */
export interface Landing {
  from: string;
  to: string;
  outcome: Outcome;
  /** Nobody planned it. */
  isStray: boolean;
}

export type NewsTone = 'good' | 'bad' | 'plain';

export interface NewsItem {
  text: string;
  tone: NewsTone;
}

/** A country, or a continent, that has fallen: most of what could be lived in is held. */
export interface Conquest {
  name: string;
  turn: number;
  /** Turns since the first colony there. */
  took: number;
}

/** What a choice in an event does. */
export interface Effect {
  text: string;
  points?: number;
  /** Added to every country's notice. */
  notice?: number;
  /** Colonies founded at ports it doesn't hold yet. */
  landings?: number;
  /** Share of its densest country's population lost. */
  cull?: number;
}

export interface EventChoice {
  label: string;
  /** Chance of `good`; 1 when left out. */
  chance?: number;
  good: Effect;
  bad?: Effect;
}

export interface GameEvent {
  id: string;
  title: string;
  text: string;
  choices: readonly [EventChoice, EventChoice];
}

export type EndingKind = 'planet' | 'time' | 'wiped';

export interface Game {
  invader: InvaderId;
  /** What the player calls the first of its kind. */
  name: string;
  seed: number;
  /** The port it started from. */
  start: string;
  turn: number;
  /** How full each place is, 0 to 1. */
  population: readonly number[];
  /** The turn each place was first reached, or -1. */
  since: readonly number[];
  points: number;
  traits: readonly TraitId[];
  /** Every act done so far. */
  acts: readonly ActId[];
  /** Breeding and spreading faster until the turn ends. */
  isSwarming: boolean;
  /** How far each country has noticed, 0 to 100. */
  notice: Readonly<Record<string, number>>;
  /** How far the world as a whole has, 0 to 100. */
  alarm: number;
  /** Where the enemies let loose on it are. */
  hunters: readonly number[];
  countries: readonly Conquest[];
  continents: readonly Conquest[];
  /** The share of its world held at the end of each turn. */
  shares: readonly number[];
  landings: readonly Landing[];
  news: readonly NewsItem[];
  event: string | null;
  seenEvents: readonly string[];
  ending: EndingKind | null;
}

/** What the globe shows once a game is over: the game's invasion, the real one, or the real one outlined over it. */
export type OutbreakLayer = 'yours' | 'real' | 'both';
