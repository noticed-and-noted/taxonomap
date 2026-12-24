/**
 * What happens on the way. Each happening needs a real setting (cold, wind, open sea, a place nobody has recorded),
 * but the happening itself is made up. In the texts, {name} is the traveller's name.
 */
import { monthOn } from './calendar';
import { grid } from './grid';
import { chance, weighted } from './random';
import { hasKin, isUncharted } from './stop';
import { weatherAt, windSpeed } from './travel';
import type { Game, Happening, Journey, JourneyId, Wildlife, World } from './types';

/** Where the traveller is, as far as a happening cares. */
export interface Setting {
  journey: Journey;
  isAir: boolean;
  isSea: boolean;
  isLand: boolean;
  isCoast: boolean;
  isUncharted: boolean;
  hasKin: boolean;
  celsius: number;
  wind: number;
  lat: number;
  lng: number;
  month: number;
}

interface Template extends Omit<Happening, 'speciesKey'> {
  /** Whose journey it belongs to; anyone's when left out. */
  only?: JourneyId[];
  /** How likely it is in a setting; 0 rules it out. */
  weight(setting: Setting): number;
}

const when = (isLikely: boolean, weight = 2): number => (isLikely ? weight : 0);

const ANYWHERE: Template[] = [
  {
    id: 'storm',
    title: 'The sky goes the colour of slate',
    text: 'The wind doubles in ten minutes. You can hide from it or use it.',
    cause: 'a storm',
    weight: ({ wind }) => when(wind > 8, wind / 3),
    choices: [
      {
        label: 'Ride the front',
        hint: 'Gain three days, or get thrown about',
        chance: 0.5,
        good: { text: '{name} rode the front of a storm and gained three days.', days: -3 },
        bad: { text: 'A storm threw {name} about like a leaf.', energy: -12, health: -1 },
      },
      {
        label: 'Sit it out',
        hint: 'Safe, but it costs days',
        good: { text: '{name} waited out a storm for four days.', days: 4, energy: -2 },
      },
    ],
  },
  {
    id: 'blank',
    title: 'Nobody has written this place down',
    text: 'Hardly anyone has ever recorded a living thing here. That could mean empty. It could mean unvisited.',
    cause: 'an unrecorded something',
    weight: (setting) => when(setting.isUncharted, 4),
    choices: [
      {
        label: 'Look around',
        hint: 'It might be a feast. It might be nothing.',
        chance: 0.55,
        good: { text: '{name} found a feast in a place nobody has ever surveyed.', energy: 20, mark: 'charted' },
        bad: { text: '{name} searched a blank on the map and found a blank.', energy: -6, mark: 'charted' },
      },
      {
        label: 'Keep moving',
        hint: 'Leave the blank blank',
        good: { text: '{name} hurried through an empty stretch.' },
      },
    ],
  },
  {
    id: 'kin',
    title: 'You are not the only one',
    text: 'Others of your kind are gathering here. Their records are on the map, and now so are you.',
    weight: (setting) => when(setting.hasKin, 2),
    choices: [
      {
        label: 'Rest among them',
        hint: 'A few days lost, a wound mended',
        good: { text: '{name} rested in good company.', days: 3, energy: 8, health: 1 },
      },
      {
        label: 'Follow the ones leaving',
        hint: 'They seem to know something',
        chance: 0.7,
        good: { text: '{name} followed some old hands to a good spot.', energy: 14 },
        bad: { text: '{name} followed a confident stranger in a large circle.', energy: -8 },
      },
    ],
  },
  {
    id: 'youngster',
    title: 'Something small is following you',
    text: 'A youngster of your own kind, on its first trip, has lost everyone it knew. It has decided you are in charge.',
    weight: (setting) => when(setting.hasKin, 1.5),
    choices: [
      {
        label: 'Let it come',
        hint: 'You share your food. Worth it if you both get there.',
        good: { text: 'A lost youngster joined {name}.', energy: -6, mark: 'companion' },
      },
      {
        label: 'Lose it',
        hint: 'You have your own problems',
        good: { text: '{name} left a lost youngster behind, and thought about it for a while.' },
      },
    ],
  },
];

const IN_THE_AIR: Template[] = [
  {
    id: 'ringers',
    title: 'You have flown into a very fine net',
    text: 'A person with cold hands and a head torch says "ooh". They want to weigh you and put a ring on your leg.',
    only: ['tern', 'swallow', 'godwit'],
    weight: (setting) => when(!setting.isSea, 2),
    choices: [
      {
        label: 'Hold still',
        hint: 'A day lost, but you go on the record',
        good: {
          text: '{name} was weighed, ringed and written down. Somewhere, {name} is a record.',
          days: 1,
          mark: 'ringed',
        },
      },
      {
        label: 'Bite',
        hint: 'It is a very small bite',
        good: { text: '{name} bit an ornithologist and was let go.', energy: -4 },
      },
    ],
  },
  {
    id: 'ship',
    title: 'A trawler, lit up like a town',
    text: 'Scraps are going over the side. So are hooks.',
    cause: 'a fishing line',
    only: ['tern'],
    weight: (setting) => when(setting.isSea),
    choices: [
      {
        label: 'Follow the scraps',
        hint: 'Free food, sharp edges',
        chance: 0.68,
        good: { text: '{name} followed a trawler and ate like royalty.', energy: 20 },
        bad: { text: '{name} was caught by a hook behind a trawler, and tore free.', energy: -5, health: -1 },
      },
      { label: 'Give it room', hint: 'Safe', good: { text: '{name} flew wide around a trawler.', energy: -2 } },
    ],
  },
  {
    id: 'wave-of-light',
    title: 'A light sweeps the cloud',
    text: 'There is no moon. A lighthouse is turning, and every bird in the sky is circling it.',
    cause: 'a lighthouse',
    only: ['tern', 'swallow', 'godwit'],
    weight: (setting) => when(setting.isCoast),
    choices: [
      {
        label: 'Steer by the stars',
        hint: 'If you can find any',
        chance: 0.65,
        good: { text: '{name} found the stars through a gap and left the light behind.', energy: -2 },
        bad: { text: '{name} circled a lighthouse until dawn.', energy: -11 },
      },
      {
        label: 'Land and wait for day',
        hint: 'Two days gone',
        good: { text: '{name} slept on a harbour wall until the light went out.', days: 2, energy: 3 },
      },
    ],
  },
  {
    id: 'hurricane',
    title: 'The barometer falls off the wall',
    text: 'A hurricane, straight ahead, 600 km across. Warm sea, wrong month.',
    cause: 'a hurricane',
    weight: ({ isAir, isLand, lat, lng, month }) =>
      when(isAir && !isLand && lat > 8 && lat < 33 && lng > -100 && lng < -20 && month >= 8 && month <= 10, 5),
    choices: [
      {
        label: 'Go around',
        hint: 'Long, dull, alive',
        good: { text: '{name} flew the long way around a hurricane.', energy: -9, days: 3 },
      },
      {
        label: 'Aim for the eye',
        hint: 'Birds really do get carried in the eye',
        chance: 0.45,
        good: { text: '{name} crossed a hurricane by way of its eye.', days: -3, energy: -4 },
        bad: { text: '{name} met the wall of a hurricane.', energy: -16, health: -1 },
      },
    ],
  },
  {
    id: 'doze',
    title: 'It is 3 a.m. and there is nothing below but water',
    text: 'You could sleep with half your brain at a time. You have always assumed you could.',
    only: ['godwit', 'tern'],
    weight: (setting) => when(setting.isSea, 2),
    choices: [
      {
        label: 'Half sleep',
        hint: 'Restful, slightly lower',
        chance: 0.75,
        good: { text: '{name} slept on the wing, one half at a time.', energy: 8 },
        bad: { text: '{name} woke up with wet feet.', energy: -8 },
      },
      {
        label: 'Stay awake',
        hint: 'Hum something',
        good: { text: '{name} stayed up all night over the ocean.', energy: -3 },
      },
    ],
  },
  {
    id: 'kitchen',
    title: 'A door has been left open',
    text: 'A cool dark building, full of flies. There may also be a person with a broom.',
    only: ['swallow'],
    weight: (setting) => when(setting.isLand),
    choices: [
      {
        label: 'Go in',
        hint: 'Flies!',
        chance: 0.7,
        good: { text: '{name} cleared a cowshed of flies and left without paying.', energy: 17 },
        bad: { text: '{name} met a broom.', energy: -4, health: -1 },
      },
      { label: 'Stay out', hint: 'Buildings are a trap', good: { text: '{name} distrusted a doorway.' } },
    ],
  },
  {
    id: 'oasis',
    title: 'Green, on the horizon',
    text: 'A line of palms in the heat. Either water, or the idea of water.',
    cause: 'the desert',
    only: ['swallow'],
    weight: ({ isLand, celsius, lat }) => when(isLand && celsius > 22 && lat > 14 && lat < 33, 5),
    choices: [
      {
        label: 'Go and see',
        hint: 'A detour that may not exist',
        chance: 0.6,
        good: { text: '{name} found an oasis, and every fly in the Sahara.', energy: 22 },
        bad: { text: '{name} flew to a mirage.', energy: -10 },
      },
      {
        label: 'Fly on through the night',
        hint: 'Cooler, and it is what most do',
        good: { text: '{name} crossed the sand by night.', energy: -3 },
      },
    ],
  },
];

const SMALL_WINGS: Template[] = [
  {
    id: 'garden',
    title: 'Somebody has planted this for you',
    text: 'A back garden with a sign: MONARCH WAYSTATION. There is also a cat asleep under it.',
    cause: 'a garden cat',
    only: ['monarch'],
    weight: (setting) => when(!setting.isSea, 3),
    choices: [
      {
        label: 'Drink everything',
        hint: 'The cat looks very asleep',
        chance: 0.8,
        good: { text: '{name} emptied a garden somebody had planted for monarchs.', energy: 24 },
        bad: { text: 'The cat was not asleep.', energy: 4, health: -1 },
      },
      {
        label: 'One sip and go',
        hint: 'Safe',
        good: { text: '{name} took one sip and left the cat to it.', energy: 9 },
      },
    ],
  },
  {
    id: 'highway',
    title: 'Twelve lanes',
    text: 'Interstate 35 runs the same way you do. The trucks are doing 110 and you are doing 15.',
    cause: 'a windscreen',
    only: ['monarch'],
    weight: ({ isLand, lng, lat }) => when(isLand && lng < -88 && lng > -104 && lat > 26 && lat < 47, 4),
    choices: [
      {
        label: 'Use the draught',
        hint: 'Fast, and very close to trucks',
        chance: 0.55,
        good: { text: '{name} surfed the draught of a cattle truck through half of Texas.', days: -4, energy: 6 },
        bad: { text: '{name} lost a piece of wing to a windscreen.', health: -1, energy: -6 },
      },
      {
        label: 'Climb over it',
        hint: 'High and slow',
        good: { text: '{name} crossed the interstate at a safe height.', energy: -5 },
      },
    ],
  },
  {
    id: 'frost',
    title: 'Frost by morning',
    text: 'Below about 13 degrees your wings stop working. It is going to be a good deal below that.',
    cause: 'a frost',
    only: ['monarch'],
    weight: (setting) => when(setting.isLand && setting.celsius < 14, 5),
    choices: [
      {
        label: 'Shiver in a pine',
        hint: 'Costs energy, costs a few days',
        good: { text: '{name} shivered in a pine until the sun came round.', energy: -6, days: 2 },
      },
      {
        label: 'Outrun it tonight',
        hint: 'Monarchs hardly ever fly at night',
        chance: 0.45,
        good: { text: '{name} outran a frost in the dark.', energy: -4, days: -2 },
        bad: { text: 'The frost caught {name} in the open.', health: -1, energy: -8 },
      },
    ],
  },
  {
    id: 'classroom',
    title: 'A jar, a leaf and thirty children',
    text: 'You are in Year 3. They would like to put a tiny numbered sticker on your wing and let you go.',
    only: ['monarch'],
    weight: (setting) => when(setting.isLand && setting.lat > 25, 2),
    choices: [
      {
        label: 'Be brave',
        hint: 'A day lost, thirty friends made',
        good: { text: 'Thirty children tagged {name} and cheered.', days: 1, energy: 5, mark: 'ringed' },
      },
      {
        label: 'Escape through the window',
        hint: 'Dramatic',
        good: { text: '{name} escaped from a primary school.', energy: -3 },
      },
    ],
  },
];

const IN_THE_WATER: Template[] = [
  {
    id: 'plastic',
    title: 'It looks exactly like food',
    text: 'Pale, soft, drifting. It is either a jellyfish or a shopping bag.',
    cause: 'a shopping bag',
    only: ['leatherback'],
    weight: () => 4,
    choices: [
      {
        label: 'Swallow it',
        hint: 'You have been wrong before',
        chance: 0.5,
        good: { text: '{name} gambled on a jellyfish and it was a jellyfish.', energy: 14 },
        bad: { text: '{name} swallowed a shopping bag.', energy: -9, health: -1 },
      },
      { label: 'Leave it', hint: 'Safe', good: { text: '{name} let something pale drift by.' } },
    ],
  },
  {
    id: 'net',
    title: 'The water has edges',
    text: 'A drifting net, no boat in sight. You are already partly in it.',
    cause: 'a drifting net',
    only: ['humpback', 'leatherback'],
    weight: () => 2.5,
    choices: [
      {
        label: 'Force through',
        hint: 'Quick, one way or the other',
        chance: 0.6,
        good: { text: '{name} tore through a ghost net.', energy: -5 },
        bad: { text: '{name} came out of a ghost net with scars.', energy: -8, health: -1 },
      },
      {
        label: 'Go limp and back out',
        hint: 'Slow and safe',
        good: { text: '{name} backed out of a ghost net, an inch at a time.', days: 5, energy: -4 },
      },
    ],
  },
  {
    id: 'shipping-lane',
    title: 'Something very big is very loud',
    text: 'A container ship, 400 metres long, coming straight along your road.',
    cause: 'a container ship',
    only: ['humpback', 'leatherback'],
    weight: () => 2,
    choices: [
      {
        label: 'Hold your course',
        hint: 'You were here first',
        chance: 0.65,
        good: { text: '{name} stared down a container ship.' },
        bad: { text: '{name} was clipped by a container ship.', health: -1, energy: -10 },
      },
      { label: 'Dive deep', hint: 'Safe, tiring', good: { text: '{name} went under a container ship.', energy: -6 } },
    ],
  },
  {
    id: 'song',
    title: 'Somebody is singing',
    text: 'Far off, very low, and it has a tune. It is this year’s tune. You know the second verse.',
    only: ['humpback'],
    weight: () => 2.5,
    choices: [
      {
        label: 'Sing back',
        hint: 'It takes all night',
        good: { text: '{name} sang with a stranger until morning.', days: 2, energy: 7, health: 1 },
      },
      {
        label: 'Keep swimming',
        hint: 'Hum it as you go',
        good: { text: '{name} swam on with a tune in its head.', days: -1 },
      },
    ],
  },
  {
    id: 'whale-watchers',
    title: 'Forty people in orange jackets',
    text: 'A small boat has stopped its engine. Everyone on it is holding a phone and holding their breath.',
    only: ['humpback'],
    weight: (setting) => when(setting.isCoast, 3),
    choices: [
      {
        label: 'Breach',
        hint: 'Costs energy. They will never forget it.',
        good: {
          text: '{name} breached for forty tourists. Eleven of them uploaded a record.',
          energy: -8,
          mark: 'ringed',
        },
      },
      {
        label: 'Show them a fin',
        hint: 'Enough for most',
        good: { text: '{name} waved a fin at a boat.', energy: -1 },
      },
    ],
  },
  {
    id: 'bloom',
    title: 'The sea has gone thick',
    text: 'Jelly, from here to the horizon. Something large is also enjoying it.',
    cause: 'something in the bloom',
    only: ['leatherback'],
    weight: () => 3,
    choices: [
      {
        label: 'Eat until you float',
        hint: 'You could eat your own weight. You really could.',
        chance: 0.72,
        good: { text: '{name} ate its own weight in jellyfish.', energy: 28 },
        bad: { text: '{name} was bitten by somebody else at the buffet.', energy: 8, health: -1 },
      },
      { label: 'Skim the edge', hint: 'Safe', good: { text: '{name} grazed the edge of a bloom.', energy: 11 } },
    ],
  },
  {
    id: 'cold-hands',
    title: 'Ice, and it is moving',
    text: 'The gaps are closing. There is krill under there. There is also less and less air.',
    cause: 'the ice',
    only: ['humpback', 'tern'],
    weight: (setting) => when(setting.isSea && setting.celsius < -1, 4),
    choices: [
      {
        label: 'Feed at the edge',
        hint: 'Everybody comes for this',
        chance: 0.7,
        good: { text: '{name} fed along the ice edge as it opened.', energy: 20 },
        bad: { text: 'The ice closed on {name}.', energy: -8, health: -1 },
      },
      { label: 'Wait for a lead', hint: 'Days lost', good: { text: '{name} waited for the ice to open.', days: 4 } },
    ],
  },
];

const TEMPLATES = [...ANYWHERE, ...IN_THE_AIR, ...SMALL_WINGS, ...IN_THE_WATER];

/** How often a turn on the move brings a happening. */
const HAPPENING_CHANCE = 0.42;
const ALL_LAND = 9;

/** The setting a traveller has reached. */
export function settingOf(game: Game, journey: Journey, world: World, wildlife: Wildlife): Setting {
  const weather = weatherAt(game, journey, world, game.cell);
  const month = monthOn(journey, game.day);
  const land = world.land[game.cell]!;
  const place = grid()[game.cell]!;
  return {
    journey,
    isAir: journey.medium === 'air',
    isSea: land === 0,
    isLand: land === ALL_LAND,
    isCoast: land > 0 && land < ALL_LAND,
    isUncharted: isUncharted(world, game.cell),
    hasKin: hasKin(wildlife, game.cell, month),
    celsius: weather.celsius,
    wind: windSpeed(weather),
    lat: place.lat,
    lng: place.lng,
    month,
  };
}

/** What happens on the way this turn, if anything. Each happening comes at most once a run. */
export function happeningFor(game: Game, setting: Setting): Happening | undefined {
  if (chance(game.seed, game.turn, 'happens') >= HAPPENING_CHANCE) return undefined;
  const fitting = TEMPLATES.filter(
    ({ id, only }) => !game.used.includes(id) && (!only || only.includes(setting.journey.id)),
  ).map((template) => ({ template, weight: template.weight(setting) }));
  const picked = weighted(fitting, chance(game.seed, game.turn, 'which'))?.template;
  if (!picked) return undefined;
  const { id, title, text, choices, cause } = picked;
  return { id, title, text, choices, ...(cause && { cause }) };
}
