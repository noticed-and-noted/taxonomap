/** The shapes The Long Way passes around. */

/** Who can travel. */
export type JourneyId = 'tern' | 'swallow' | 'monarch' | 'godwit' | 'humpback' | 'leatherback';

export type Role = 'food' | 'hunter' | 'thief';

export interface Photo {
  url: string;
  credit: string;
  licence: string;
}

/** Something the traveller can meet, with the cells it was recorded in and a bit for each month (January lowest). */
export interface Species {
  key: number;
  scientific: string;
  english: string;
  role: Role;
  /** Food: energy a catch gives. Others: how much trouble it is, 1 to 3. */
  value: number;
  ease: number;
  photo?: Photo;
  months: ReadonlyMap<number, number>;
}

/** Wind in metres a second towards the east and north, and the air's temperature. */
export interface Weather {
  east: number;
  north: number;
  celsius: number;
}

/** The board: what every journey shares. */
export interface World {
  /** Land in each cell, 0 (all sea) to 9 (all land). */
  land: Uint8Array;
  /** Digits in each cell's count of records of anything, 0 for none. */
  effort: Uint8Array;
  /** Months each cell is mostly under sea ice. */
  ice: ReadonlyMap<number, number>;
  /** Lines of longitude and latitude. */
  coast: [number, number][][];
  /** A month's average weather at a place; `month` runs 1 to 12. */
  climate(month: number, lng: number, lat: number): Weather;
  name(cell: number): string;
}

/** What one journey adds to the board. */
export interface Wildlife {
  /** Where the traveller's own kind was recorded. */
  kin: ReadonlyMap<number, number>;
  species: Species[];
}

/** A place with a name. */
export interface Place {
  name: string;
  lng: number;
  lat: number;
}

export interface Journey {
  id: JourneyId;
  animal: string;
  scientific: string;
  /** What to call several of them together. */
  crowd: string;
  tagline: string;
  intro: string;
  /** Something true about the real animal, for the end. */
  fact: string;
  level: 'Short' | 'Steady' | 'Hard' | 'Brutal';
  names: string[];
  from: Place;
  to: Place;
  /** Cells from the end that count as getting there. */
  arrivalSteps: number;
  start: { month: number; day: number };
  deadlineDays: number;
  /** Days each leg of travel takes, and each thing done at a stop. */
  travelDays: number;
  stopDays: number;
  /** Tiredness, of 100, from each cell crossed. */
  tiring: number;
  /** What it calls the others it can travel with, and what they make of each step's cost; null if it goes alone. */
  company: { word: string; lift: number } | null;
  /** Cells it can cross in a turn without pushing itself. */
  reach: number;
  /** Energy to cross one cell in still air. */
  moveCost: number;
  startEnergy: number;
  medium: 'air' | 'sea';
  feedsOn: 'land' | 'sea';
  /** Tailwind, in metres a second, that would double its speed; 0 if wind doesn't matter. */
  windPower: number;
  /** Air temperatures it copes with for free. */
  comfort: [number, number];
  /** Extra energy for ending a turn over open sea, for those that can't land on it. */
  seaPenalty: number;
  /** Whether it can rest on open water. */
  floats: boolean;
  verbs: { move: string; stay: string; feed: string; dodge: string };
}

export type GiftId = 'wings' | 'eyes' | 'luck';

/** What a traveller can learn on the way. */
export type LessonId =
  | 'gliding'
  | 'reserves'
  | 'second-wind'
  | 'deep-sleep'
  | 'soft-approach'
  | 'strong-stomach'
  | 'thick-skin'
  | 'slippery'
  | 'good-company';

/** How a run ended, if it has. */
export type Ending =
  | { kind: 'arrived' }
  | { kind: 'late' }
  | { kind: 'starved' }
  | { kind: 'hunted'; by: string }
  | { kind: 'lost'; to: string };

/** One line of the traveller's diary. */
export interface Entry {
  day: number;
  cell: number;
  text: string;
  /** How much it belongs in the story: 0 hardly, 3 surely. */
  weight: number;
  tone: 'good' | 'bad' | 'plain';
}

/** What a choice can do. */
export interface Outcome {
  text: string;
  energy?: number;
  health?: number;
  days?: number;
  /** Something to remember for the score and the story. */
  mark?: 'companion' | 'ringed' | 'charted' | 'equator';
}

export interface Choice {
  label: string;
  hint: string;
  /** Chance that it goes well, 0 to 1; left out when it always does. */
  chance?: number;
  good: Outcome;
  bad?: Outcome;
}

/** Something that happens and asks for a decision. */
export interface Happening {
  id: string;
  title: string;
  text: string;
  choices: Choice[];
  /** The hunter or thief behind it. */
  speciesKey?: number;
  /** What to blame if it kills. */
  cause?: string;
}

/** One way to spend some of a stop. */
export interface StopOption {
  kind: 'food' | 'blind' | 'rest' | 'join';
  label: string;
  note: string;
  chance: number;
  energy: number;
  /** Chance that somebody turns up while it is at it. */
  risk: number;
  speciesKey?: number;
}

/** A run, all of it plain data so it can be saved. */
export interface Game {
  journey: JourneyId;
  seed: number;
  name: string;
  gift: GiftId;
  phase: 'roam' | 'lesson' | 'event' | 'stop' | 'over';
  turn: number;
  day: number;
  cell: number;
  energy: number;
  health: number;
  /** 0 fresh to 100 worn out. */
  tired: number;
  /** How many travel with it, and how many more things they will wait for at this stop. */
  company: number;
  patience: number;
  /** How much notice its feeding here has drawn: about one for each try. */
  notice: number;
  /** Things done at this stop. */
  deeds: number;
  /** Keys of what it has eaten in this cell, 0 for something unnamed. */
  plate: number[];
  /** How often it has caught each species, by key. */
  practice: Record<string, number>;
  lessons: LessonId[];
  /** Lessons to choose from now. */
  offers: LessonId[];
  /** The cell at the end of each turn, the start first, and the day it got there. */
  path: number[];
  dates: number[];
  /** Every cell passed through, for drawing. */
  track: number[];
  /** Keys of species eaten or met. */
  met: number[];
  eaten: number[];
  marks: NonNullable<Outcome['mark']>[];
  /** Happenings already used, as each comes once. */
  used: string[];
  diary: Entry[];
  options: StopOption[];
  happening: Happening | null;
  /** What the last choice did, to show before moving on. */
  result: { text: string; tone: Entry['tone']; energy: number; health: number } | null;
  ending: Ending | null;
}
