/** Patient Zero's rules: ships, spreading, the world fighting back, what points buy, events, news and scores. */
import { actCost, ACTS, canAct, perform } from '~/lib/patient-zero/acts';
import { LAST_TURN, yearOf } from '~/lib/patient-zero/calendar';
import { choiceText, eventOf, nextEvent } from '~/lib/patient-zero/events';
import { decide, playTurn } from '~/lib/patient-zero/game';
import { INVADERS } from '~/lib/patient-zero/invaders';
import { tellNews, yearsText } from '~/lib/patient-zero/news';
import * as response from '~/lib/patient-zero/response';
import { boast, headline, peakShare, peakYear, percentText, rankOf } from '~/lib/patient-zero/score';
import { colonySize, crates, riskText, sailAll, shipBetween, shipsInPort } from '~/lib/patient-zero/ships';
import { spreadOverLand } from '~/lib/patient-zero/spread';
import { conquests } from '~/lib/patient-zero/territory';
import { evolve, traitOf } from '~/lib/patient-zero/traits';
import type { Game, Landing, Ship } from '~/lib/patient-zero/types';
import { filling, gameOn, placeOf, placesIn, playOut, tableOf, WORLD } from './helpers/patient-zero';

const rat = tableOf('rat');
const portOf = (id: string) => WORLD.ports.find((port) => port.id === id)!;
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const everywhere = WORLD.places.map((_place, index) => index);
const ORDERS = { aboard: [], isLow: false };

describe('whole games', () => {
  const isSound = (game: Game) =>
    game.population.every((crowd) => crowd >= 0 && crowd <= 1) && game.points >= 0 && game.news.length > 0;

  it('go from one stowaway to an ending', () => {
    const states = playOut(rat, 3);
    expect(states.at(-1)!.ending).not.toBeNull();
    expect(states.at(-1)!.turn).toBeLessThanOrEqual(LAST_TURN);
    expect(peakShare(states.at(-1)!)).toBeGreaterThan(0.1);
    expect(states.every(isSound)).toBe(true);
  });

  it.each(INVADERS.map(({ id }) => id))('get the %s out into the world', (id) => {
    const states = playOut(tableOf(id), 3, 8);
    expect(states.every(isSound)).toBe(true);
    expect(peakShare(states.at(-1)!)).toBeGreaterThan(states[1]!.shares[0]!);
  });

  it('are the same for the same choices and luck, and others for other luck', () => {
    const shares = (seed: number) => playOut(rat, seed, 8).at(-1)!.shares;
    expect(shares(5)).toEqual(shares(5));
    expect(shares(5)).not.toEqual(shares(6));
  });

  it('are not won by doing nothing', () => {
    let game = gameOn(rat);
    while (!game.ending) game = playTurn(game.event ? decide(game, rat, 1) : game, rat, ORDERS);
    expect(game.ending).toBe('time');
    expect(peakShare(game)).toBeLessThan(0.3);
  });

  it('end when nobody is left, and when the planet is taken', () => {
    expect(playTurn(gameOn(rat, { population: filling([]) }), rat, ORDERS).ending).toBe('wiped');
    const won = playTurn(gameOn(rat, { population: filling(everywhere) }), rat, ORDERS);
    expect(won.ending).toBe('planet');
    expect(playTurn(won, rat, ORDERS)).toBe(won);
    expect(shipsInPort(won, rat)).toEqual([]);
  });

  it('wait for an event to be answered', () => {
    const asked = gameOn(rat, { event: 'storm' });
    expect(playTurn(asked, rat, ORDERS)).toBe(asked);
  });
});

describe('ships', () => {
  const settled = gameOn(rat, { population: filling([placeOf('shanghai')]) });

  it('leave from where it lives for where it does not, likeliest first', () => {
    const ships = shipsInPort(settled, rat);
    expect(ships).toHaveLength(4);
    expect(ships.every(({ from, to }) => from.id === 'shanghai' && to.id !== 'shanghai')).toBe(true);
    expect(ships.map(({ chance }) => chance)).toEqual(
      ships.map(({ chance }) => chance).toSorted((left, right) => right - left),
    );
    expect(shipsInPort({ ...settled, turn: 40 }, rat)).toHaveLength(6);
    expect(shipsInPort(gameOn(rat, { population: filling([]) }), rat)).toEqual([]);
  });

  it('are safer with sea legs, and searched where it is noticed', () => {
    const chanceTo = (changes: Partial<Game>) =>
      shipBetween({ ...settled, ...changes }, rat, portOf('shanghai'), portOf('london')).chance;
    expect(chanceTo({ traits: ['stowaway'] })).toBeGreaterThan(chanceTo({}));
    expect(chanceTo({ notice: { GB: 40 } })).toBeLessThan(chanceTo({}));
    expect(chanceTo({ notice: { GB: 90 }, alarm: 30 })).toBeLessThan(chanceTo({ notice: { GB: 90 } }));
    expect(chanceTo({ notice: { GB: 90 }, traits: ['unseen'] })).toBeGreaterThan(chanceTo({ notice: { GB: 90 } }));
  });

  it('are no use to a port it cannot live in', () => {
    const toad = tableOf('toad');
    const ship = shipBetween(gameOn(toad), toad, portOf(toad.invader.starts[0]!), portOf('london'));
    expect(ship).toMatchObject({ chance: 0, risk: 'climate' });
  });

  it('carry as many as there are crates, and now and then a stray', () => {
    expect([[], ['crate'], ['crate', 'cargo']].map((traits) => crates({ ...settled, traits } as Game))).toEqual([
      1, 2, 3,
    ]);
    const all = shipsInPort(settled, rat).map(({ id }) => id);
    expect(sailAll(settled, rat, all).filter(({ isStray }) => !isStray)).toHaveLength(1);
    const turns = Array.from({ length: 40 }, (_item, turn) => sailAll({ ...settled, turn }, rat, []));
    const strays = turns.flat();
    expect(strays.length).toBeGreaterThan(0);
    expect(strays.every(({ outcome, isStray }) => isStray && outcome === 'landed')).toBe(true);
  });

  it('are caught where inspectors are the danger, and lost where the sea is', () => {
    const outcomes = (changes: Partial<Game>) =>
      new Set(
        Array.from({ length: 42 }, (_item, turn) => {
          const game = { ...settled, ...changes, turn };
          return sailAll(game, rat, [shipsInPort(game, rat).at(-1)!.id])[0]!.outcome;
        }),
      );
    expect(outcomes({})).toContain('lost');
    const wary = Object.fromEntries(WORLD.places.map(({ country }) => [country, 100]));
    expect(outcomes({ notice: wary, alarm: 100 })).toContain('caught');
  });

  it('say what stands in the way', () => {
    const ship = { risk: 'voyage', km: 9000, to: portOf('london') } as Ship;
    expect(riskText(ship, settled)).toBe('A long voyage');
    expect(riskText({ ...ship, km: 900 }, settled)).toContain('Some won’t');
    expect(riskText({ ...ship, risk: 'climate' }, settled)).toContain('climate');
    expect(riskText({ ...ship, risk: 'inspection' }, settled)).toBe('Ports everywhere are being searched');
    expect(riskText({ ...ship, risk: 'inspection' }, { ...settled, notice: { GB: 50 } })).toBe(
      'The United Kingdom is searching ships',
    );
  });

  it('found stronger colonies once it comes back from the few', () => {
    expect(colonySize({ ...settled, traits: ['survivors'] })).toBeGreaterThan(colonySize(settled));
  });
});

describe('spreading over land', () => {
  const filled = gameOn(rat, { population: filling(placesIn('CN'), 0.6) });
  const after = (changes: Partial<Game> = {}, isLow = false) =>
    sum(spreadOverLand({ ...filled, ...changes }, rat, isLow));

  it('grows and reaches neighbours, faster with traits and a swarm and slower lying low', () => {
    expect(after()).toBeGreaterThan(sum(filled.population));
    expect(after({ traits: ['litters', 'restless', 'leaps'] })).toBeGreaterThan(after());
    expect(after({ isSwarming: true })).toBeGreaterThan(after());
    expect(after({}, true)).toBeLessThan(after());
  });

  it('stays put while thin, and dies out when next to nobody is left', () => {
    const thin = spreadOverLand(gameOn(rat, { population: filling([placeOf('shanghai')], 0.2) }), rat, false);
    expect(thin.filter((crowd) => crowd > 0)).toHaveLength(1);
    expect(sum(spreadOverLand(gameOn(rat, { population: filling([placeOf('shanghai')], 0.01) }), rat, false))).toBe(0);
  });

  it('never jumps two cells without the legs for it', () => {
    const mussel = { ...rat, invader: { ...rat.invader, leap: 0, spread: 0 } };
    expect(spreadOverLand(filled, mussel, false).filter(Boolean)).toHaveLength(placesIn('CN').length);
  });
});

describe('the world fighting back', () => {
  const overrun = gameOn(rat, { turn: 20, population: filling(placesIn('AU')) });

  it('notices what is overrun and forgets what is gone', () => {
    const noticed = response.spreadWord({ ...overrun, notice: { FR: 50, NZ: 3 } }, rat, false);
    expect(noticed['AU']).toBeGreaterThan(0);
    expect(noticed['FR']).toBeLessThan(50);
    expect(noticed).not.toHaveProperty('NZ');
    expect(response.spreadWord(overrun, rat, true)['AU'] ?? 0).toBeLessThan(noticed['AU']!);
    expect(response.spreadWord({ ...overrun, traits: ['night'] }, rat, false)['AU']).toBeLessThan(noticed['AU']!);
  });

  it('warns every country once alarmed enough', () => {
    expect(response.spreadWord({ ...overrun, alarm: 60 }, rat, false)['FR']).toBeGreaterThan(0);
  });

  it('kills where it is fighting, less against resistance or somebody lying low', () => {
    const left = (changes: Partial<Game>, isLow = false) =>
      sum(response.control({ ...overrun, notice: { AU: 90 }, ...changes }, rat, isLow));
    expect(left({ notice: { AU: 40 } })).toBe(sum(overrun.population));
    expect(left({})).toBeLessThan(sum(overrun.population));
    expect(left({ traits: ['resistant'] })).toBeGreaterThan(left({}));
    expect(left({}, true)).toBeGreaterThan(left({}));
  });

  it('grows alarmed with the share held and the countries fighting', () => {
    const calm = response.raiseAlarm(overrun, rat);
    expect(calm).toBeGreaterThan(0);
    expect(response.raiseAlarm({ ...overrun, notice: { AU: 90 } }, rat)).toBeGreaterThan(calm);
  });

  it('lets enemies loose where it is thickest, well apart, and they feed', () => {
    const both = { ...overrun, population: filling([...placesIn('AU'), ...placesIn('BR')]) };
    expect(response.moveHunters(both, rat)).toEqual([]);
    const hunters = response.moveHunters({ ...both, alarm: 96 }, rat);
    expect(hunters).toHaveLength(3);
    const eaten = sum(response.feedHunters(both.population, hunters, both, rat));
    expect(eaten).toBeLessThan(sum(both.population));
    const tough = { ...both, traits: ['survivors'] as const };
    expect(sum(response.feedHunters(both.population, hunters, tough, rat))).toBeGreaterThan(eaten);
    expect(response.moveHunters({ ...both, alarm: 96, population: filling([]) }, rat)).toEqual([]);
  });
});

describe('what points buy', () => {
  it('sells each line in order, to those who can pay', () => {
    const rich = gameOn(rat, { points: 100 });
    expect(evolve(rich, 'litters')).toMatchObject({ points: 100 - traitOf('litters').cost, traits: ['litters'] });
    expect(evolve(rich, 'restless')).toBe(rich);
    const poor = gameOn(rat, { points: 0 });
    expect(evolve(poor, 'litters')).toBe(poor);
  });

  it('charges more for each blending in, and swarms once a turn', () => {
    const rich = gameOn(rat, { points: 100, notice: { CN: 50 }, alarm: 40 });
    const [swarm, blend] = ACTS as unknown as [(typeof ACTS)[0], (typeof ACTS)[0]];
    const hidden = perform(rich, 'blend');
    expect(hidden.notice['CN']).toBeLessThan(50);
    expect(hidden.alarm).toBeLessThan(40);
    expect(actCost(hidden, blend)).toBeGreaterThan(actCost(rich, blend));
    const swarming = perform(rich, 'swarm');
    expect(swarming.isSwarming).toBe(true);
    expect(canAct(swarming, swarm)).toBe(false);
    expect(perform(swarming, 'swarm')).toBe(swarming);
    expect(canAct({ ...rich, ending: 'time' }, swarm)).toBe(false);
  });
});

describe('events', () => {
  const held = gameOn(rat, { turn: 20, population: filling(everywhere, 0.5), alarm: 60, points: 0 });
  const eventsOf = (game: Game, table = rat) =>
    new Set(Array.from({ length: 200 }, (_item, seed) => nextEvent({ ...game, seed }, table)));

  it('come up in their own time, once each, and an invader’s own first', () => {
    expect([...eventsOf(gameOn(rat))]).toEqual([null]);
    expect([...eventsOf({ ...held, population: filling([]) })]).toEqual([null]);
    const found = eventsOf(held);
    expect(found).toContain('summit');
    expect(found).not.toContain('app');
    expect(eventsOf({ ...held, seenEvents: ['summit'] })).not.toContain('summit');
    expect([...eventsOf({ ...held, turn: 35 })].toSorted()).toEqual(['helicopters', null]);
    const seen = ['summit', 'poster', 'poison', 'mascot', 'container', 'storm', 'museum'];
    expect([...eventsOf({ ...held, seenEvents: seen })]).toEqual([null]);
  });

  it('say what each choice may do', () => {
    const said = (id: string) => eventOf(id).choices.map(choiceText);
    expect(said('storm')).toEqual(['60% chance: a new colony. If not: nothing happens', '5 points']);
    expect(said('war')[0]).toBe('2 new colonies, countries notice you more');
    expect(said('war')[1]).toBe('Countries forget you a little');
    expect(said('poison')[0]).toBe('14 points, lose 35% in your fullest country');
  });

  it('do what they say', () => {
    const asked = (id: string, changes: Partial<Game> = {}) =>
      gameOn(rat, { turn: 9, event: id, notice: { CN: 50 }, points: 0, ...changes });
    expect(decide(asked('storm'), rat, 1)).toMatchObject({ points: 5, event: null, seenEvents: ['storm'] });
    expect(decide(asked('war'), rat, 1).notice).toEqual({ CN: 30 });
    const landed = decide(asked('war'), rat, 0);
    expect(landed.population.filter(Boolean)).toHaveLength(3);
    expect(landed.since.filter((turn) => turn === 9)).toHaveLength(2);
    expect(sum(decide(asked('poison'), rat, 0).population)).toBeLessThan(sum(asked('poison').population));
    const gambles = Array.from({ length: 30 }, (_item, seed) => decide(asked('storm', { seed }), rat, 0).news[0]!.tone);
    expect(new Set(gambles)).toEqual(new Set(['good', 'bad']));
    const calm = gameOn(rat);
    expect(decide(calm, rat, 0)).toBe(calm);
  });
});

describe('conquests and news', () => {
  const taken = gameOn(rat, {
    ...{ turn: 10, population: filling([...placesIn('AU'), ...placesIn('CN')]) },
    since: WORLD.places.map(({ country }) => (country === 'AU' ? 4 : -1)),
  });
  const landing: Landing = { from: 'shanghai', to: 'london', outcome: 'landed', isStray: false };
  const told = (before: Partial<Game>, after: Partial<Game>) =>
    tellNews(gameOn(rat, before), gameOn(rat, { turn: 1, ...after }), rat).map(({ text }) => text);

  it('counts what has fallen once, and never the country it comes from', () => {
    const { countries, continents } = conquests(taken, rat);
    expect(countries).toEqual([{ name: 'Australia', turn: 10, took: 6 }]);
    expect(continents.map(({ name }) => name)).toEqual(['Oceania']);
    expect(conquests({ ...taken, countries, continents }, rat)).toEqual({ countries: [], continents: [] });
  });

  it('leads with what has fallen, then how the ships fared', () => {
    const australia = { name: 'Australia', turn: 1, took: 0 };
    expect(told({}, { countries: [australia], continents: [{ ...australia, name: 'Oceania' }] })).toEqual([
      ...['Oceania has fallen. It took you 3 years.', 'Australia is yours, 3 years after you landed.'],
    ]);
    expect(told({}, { landings: [landing] })[0]).toContain('London');
    expect(told({}, { landings: [{ ...landing, isStray: true }] })[0]).toContain('Nobody sent them');
    expect(told({}, { landings: [{ ...landing, outcome: 'lost' }] })[0]).toContain('didn’t make it');
    expect(told({}, { landings: [{ ...landing, outcome: 'caught' }] })[0]).toContain('Inspectors in London');
  });

  it('reports a worried world, its wars and what it has cleared', () => {
    expect(told({ alarm: 20 }, { alarm: 30 })).toEqual(['The world is worried. Ports search every ship.']);
    expect(told({}, { hunters: [3] })[0]).toContain('let loose');
    expect(told({}, { notice: { CN: 80 } })[0]).toContain('China');
    expect(told({}, { population: filling([]) })).toEqual(['China is free of brown rats, and proud of it.']);
  });

  it('dates history, and has something to say about nothing', () => {
    expect(told({ turn: 4 }, { turn: 5 })[0]).toMatch(/^1914: /);
    expect(told({}, {})).toHaveLength(1);
    expect([0, 1, 4].map(yearsText)).toEqual(['3 years', '3 years', '12 years']);
  });
});

describe('scores', () => {
  const over = (changes: Partial<Game>) =>
    gameOn(rat, { turn: 42, ending: 'time', shares: [0.1, 0.4, 0.2], ...changes });

  it('goes by the most it held, and when', () => {
    expect(peakShare(over({}))).toBe(0.4);
    expect(peakShare(gameOn(rat))).toBe(0);
    expect(peakYear(over({}))).toBe(yearOf(2));
    expect([0, 0.06, 0.2, 0.3, 0.6, 0.7].map(rankOf)).toEqual([
      ...['Stowaway', 'Nuisance', 'Pest', 'Plague', 'Scourge', 'Ruler of the planet'],
    ]);
    expect([0, 0.004, 0.256].map(percentText)).toEqual(['0%', 'under 1%', '26%']);
  });

  it('boasts of the best thing it did', () => {
    const countries = [
      { name: 'France', turn: 9, took: 2 },
      { name: 'Australia', turn: 10, took: 4 },
    ];
    expect(headline(over({ countries }), rat)).toBe('Gary conquered Australia in 12 years');
    expect(boast(over({ ending: 'planet', turn: 30 }), rat)).toBe('took over the planet in 90 years');
    expect(boast(over({ ending: 'wiped', turn: 3 }), rat)).toBe('lasted 9 years');
    expect(boast(over({}), rat)).toBe('never left home');
    const since = WORLD.places.map(({ country }) => (['CN', 'FR'].includes(country) ? 1 : -1));
    expect(boast(over({ since }), rat)).toBe('reached 2 countries');
  });
});
