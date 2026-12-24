/** The valley as a picture: hills, a river, and as many of each species as its numbers call for. */
import type { ValleyColours } from './colours';
import type { Year } from './ecology';
import { isPlant } from './kinds';
import { drawPlant } from './plants';
import { chance } from './random';
import type { Gait, Kind, Shape, Species } from './types';
import type { Valley } from './valleys';

/** How many of each kind a full population draws. */
const CROWD: Readonly<Record<Kind, number>> = {
  grass: 60,
  flower: 26,
  shrub: 18,
  tree: 16,
  insect: 9,
  fish: 6,
  small: 7,
  grazer: 8,
  hunter: 3,
  apex: 2,
};

/** Where the far edge of the valley floor sits, as a share of the height. */
const HORIZON = 0.44;
/** A grown tree at the front, as a share of the height. */
const TREE_HEIGHT = 0.4;
/** How big things look at the back, against 1 at the front. */
const FAR_SIZE = 0.32;
/** Insects and voles are drawn larger than life, or nobody would see them. */
const SMALLEST_PIXELS = 7;
const SHAPE_HEIGHT = 100;
const HILL_STEPS = 48;
const RIVER_STEPS = 24;
/** Plant numbers that make the ground look fully green. */
const FULL_COVER = 2.2;

export interface Size {
  width: number;
  height: number;
}

/** One plant or animal, at the same place every time. */
interface Spot {
  place: number;
  index: number;
  across: number;
  /** From 0 at the back of the valley to 1 at the front. */
  depth: number;
  phase: number;
}

/** A sprite as drawn: its foot, its box, and which way it faces. */
export interface Sprite {
  place: number;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  isFacingRight: boolean;
}

/** Everything needed to draw one valley, worked out once. */
export interface Stage {
  valley: Valley;
  cast: readonly Species[];
  shapes: readonly (Shape | null)[];
  outlines: readonly (Path2D | null)[];
  spots: readonly Spot[];
}

/** What to draw at one moment. */
export interface Moment {
  year: Year;
  /** Seconds since the scene opened. */
  time: number;
  /** The species picked out, if any. */
  picked: number | null;
}

/** A step from what is shown towards what should be, so the valley changes smoothly. */
export function easeYear(shown: Year, goal: Year, share: number): Year {
  const towards = (from: number, to: number) => from + (to - from) * share;
  return {
    numbers: goal.numbers.map((number, place) => towards(shown.numbers[place]!, number)),
    land: {
      soil: towards(shown.land.soil, goal.land.soil),
      water: towards(shown.land.water, goal.land.water),
      shade: towards(shown.land.shade, goal.land.shade),
    },
  };
}

/** Works out where everything could stand. */
export function setStage(valley: Valley, cast: readonly Species[], shapes: readonly (Shape | null)[]): Stage {
  const spots = cast.flatMap(({ kind, scientific }, place) =>
    Array.from({ length: CROWD[kind] }, (_item, index) => ({
      place,
      index,
      across: chance(scientific, index, 'across'),
      depth: chance(scientific, index, 'depth'),
      phase: chance(scientific, index, 'phase') * Math.PI * 2,
    })),
  );
  return {
    ...{ valley, cast, shapes },
    outlines: shapes.map((shape) => shape && new Path2D(shape.path)),
    spots: spots.toSorted((back, front) => back.depth - front.depth),
  };
}

/** The river's middle and half its width at a depth, as shares of the width. */
function riverAt(depth: number, water: number): { middle: number; half: number } {
  return {
    middle: 0.52 + 0.16 * Math.sin(depth * 4.2 + 0.6) * (0.4 + depth),
    half: (0.006 + 0.075 * depth) * (0.25 + water),
  };
}

const sizeAt = (depth: number) => FAR_SIZE + (1 - FAR_SIZE) * depth;

const groundAt = (depth: number) => HORIZON + 0.03 + (1 - HORIZON - 0.05) * depth;

/** How far each gait strays from its spot, as a share of the width, and how fast. */
const ROAMING: Readonly<Record<Gait, { reach: number; pace: number }>> = {
  rooted: { reach: 0, pace: 0 },
  walks: { reach: 0.05, pace: 0.16 },
  hops: { reach: 0.04, pace: 0.3 },
  flies: { reach: 0.09, pace: 0.45 },
  soars: { reach: 0.22, pace: 0.12 },
  swims: { reach: 0.012, pace: 0.4 },
};

/** Where a spot is on the page at a moment, as shares of the width and height, and which way it is heading. */
function whereabouts({ across, depth, phase }: Spot, gait: Gait, { year, time }: Moment) {
  const { reach, pace } = ROAMING[gait];
  const swing = time * pace + phase;
  const drift = reach * Math.sin(swing);
  const isHeadingRight = Math.cos(swing) > 0;
  const ground = groundAt(depth);
  const { middle, half } = riverAt(depth, year.land.water);
  if (gait === 'swims') return { x: middle + (across - 0.5) * half + drift * depth, y: ground, isHeadingRight };
  if (gait === 'soars')
    return { x: 0.12 + across * 0.76 + drift, y: 0.12 + 0.2 * depth + 0.02 * Math.cos(swing * 2), isHeadingRight };
  // Everything on land keeps to its own side of the river.
  const side = across < middle ? -1 : 1;
  const bank = middle + side * (half + 0.02);
  const dry = side < 0 ? Math.min(across + drift, bank) : Math.max(across + drift, bank);
  const lift = gait === 'flies' ? 0.05 + 0.03 * Math.sin(swing * 3) : 0;
  const hop = gait === 'hops' ? 0.012 * Math.max(0, Math.sin(time * 5 + phase)) * depth : 0;
  return { x: dry, y: ground - lift - hop, isHeadingRight };
}

/** Everything alive at a moment, from the back of the valley to the front. */
export function spritesAt(stage: Stage, moment: Moment, { width, height }: Size): Sprite[] {
  return stage.spots.flatMap((spot) => {
    const { place, index, depth } = spot;
    const species = stage.cast[place]!;
    // The last of the crowd is part grown, so numbers rise and fall smoothly.
    const grown = Math.min(1, moment.year.numbers[place]! * CROWD[species.kind] - index);
    if (grown <= 0) return [];
    const { x, y, isHeadingRight } = whereabouts(spot, species.gait, moment);
    const distance = species.gait === 'soars' ? 0.7 : sizeAt(depth);
    const tall = species.height * TREE_HEIGHT * height * distance;
    const shape = stage.shapes[place];
    // Long, low silhouettes would dwarf the rest at their full height.
    const stretch = shape ? shape.width / SHAPE_HEIGHT : 0.6;
    const size = Math.max(tall, isPlant(species.kind) ? 0 : SMALLEST_PIXELS) * (0.4 + 0.6 * grown);
    return [
      { place, depth, x: x * width, y: y * height, height: size, width: size * stretch, isFacingRight: isHeadingRight },
    ];
  });
}

/** The topmost species drawn at a point, or null. */
export function speciesAt(sprites: readonly Sprite[], left: number, top: number, slack = 6): number | null {
  const hit = sprites.findLast(
    (sprite) =>
      Math.abs(left - sprite.x) <= sprite.width / 2 + slack &&
      top <= sprite.y + slack &&
      top >= sprite.y - sprite.height - slack,
  );
  return hit?.place ?? null;
}

/** How green the valley is, from 0 to 1. */
export const coverOf = (cast: readonly Species[], { numbers }: Year): number =>
  Math.min(1, cast.reduce((sum, { kind }, place) => sum + (isPlant(kind) ? numbers[place]! : 0), 0) / FULL_COVER);

/** One line of hills: how high it stands, from the left (0) to the right (1). */
function ridge({ id, relief }: Valley, layer: number, across: number): number {
  const phase = chance(id, layer) * Math.PI * 2;
  const broad = Math.sin(across * 4 + phase) * 0.5 + Math.sin(across * 7.3 + phase * 2) * 0.3;
  const jagged = (Math.sin(across * 23 + phase) + Math.sin(across * 41 + phase * 3)) * 0.5 * relief.jaggedness;
  return HORIZON - relief.height * (0.3 - layer * 0.1) * (0.85 + 0.5 * broad + 0.25 * jagged);
}

function hillPath(pen: CanvasRenderingContext2D, valley: Valley, layer: number, { width, height }: Size): void {
  pen.beginPath();
  pen.moveTo(0, height);
  for (let step = 0; step <= HILL_STEPS; step++) {
    const across = step / HILL_STEPS;
    pen.lineTo(across * width, ridge(valley, layer, across) * height);
  }
  pen.lineTo(width, height);
}

/** Fills the current path bare, then green over it by how much life is back. */
function fillLiving(pen: CanvasRenderingContext2D, bare: string, live: string, life: number, strength = 1): void {
  pen.globalAlpha = strength;
  pen.fillStyle = bare;
  pen.fill();
  pen.globalAlpha = strength * life;
  pen.fillStyle = live;
  pen.fill();
  pen.globalAlpha = 1;
}

function drawRiver(pen: CanvasRenderingContext2D, water: number, { width, height }: Size): void {
  const banks = Array.from({ length: RIVER_STEPS + 1 }, (_item, step) => {
    // From the foot of the hills to past the bottom edge.
    const depth = -0.05 + (step / RIVER_STEPS) * 1.1;
    return { ...riverAt(depth, water), y: groundAt(depth) * height };
  });
  pen.beginPath();
  for (const { middle, half, y } of banks) pen.lineTo((middle - half) * width, y);
  for (const { middle, half, y } of banks.toReversed()) pen.lineTo((middle + half) * width, y);
  pen.fill();
}

function drawLand(
  pen: CanvasRenderingContext2D,
  { valley, cast }: Stage,
  year: Year,
  colours: ValleyColours,
  size: Size,
) {
  const { width, height } = size;
  const cover = coverOf(cast, year);
  pen.fillStyle = colours.sky;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = colours.sun;
  pen.beginPath();
  pen.arc(width * 0.78, height * 0.13, height * 0.045, 0, Math.PI * 2);
  pen.fill();
  [0.45, 0.7, 1].forEach((strength, layer) => {
    hillPath(pen, valley, layer, size);
    fillLiving(pen, colours.hillBare, colours.hillLive, cover, strength);
  });
  pen.beginPath();
  pen.rect(0, HORIZON * height, width, height);
  fillLiving(pen, colours.groundBare, colours.groundLive, cover);
  pen.fillStyle = colours.river;
  drawRiver(pen, year.land.water, size);
}

function drawSprite(
  pen: CanvasRenderingContext2D,
  stage: Stage,
  sprite: Sprite,
  colours: ValleyColours,
  isPicked: boolean,
) {
  const { form, facesRight = false } = stage.cast[sprite.place]!;
  const [shape, outline] = [stage.shapes[sprite.place], stage.outlines[sprite.place]];
  pen.save();
  pen.translate(sprite.x, sprite.y);
  if (form) {
    pen.scale(sprite.height, sprite.height);
    drawPlant(
      pen,
      form,
      sprite.place % 2 ? 'leafPale' : 'leaf',
      isPicked ? { ...colours, leaf: colours.picked, leafPale: colours.picked } : colours,
    );
  } else if (shape && outline) {
    const scale = sprite.height / SHAPE_HEIGHT;
    pen.scale(sprite.isFacingRight === facesRight ? scale : -scale, scale);
    pen.translate(-shape.width / 2, -SHAPE_HEIGHT);
    pen.fillStyle = isPicked ? colours.picked : colours.animal;
    pen.fill(outline, 'evenodd');
  }
  pen.restore();
}

/** Draws the valley and gives back what is in it, for finding what was tapped. */
export function drawScene(
  pen: CanvasRenderingContext2D,
  stage: Stage,
  moment: Moment,
  colours: ValleyColours,
  size: Size,
): Sprite[] {
  drawLand(pen, stage, moment.year, colours, size);
  const sprites = spritesAt(stage, moment, size);
  for (const sprite of sprites) drawSprite(pen, stage, sprite, colours, sprite.place === moment.picked);
  return sprites;
}
