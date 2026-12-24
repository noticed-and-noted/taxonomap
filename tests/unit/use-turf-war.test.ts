// @vitest-environment jsdom
/** A game of Turf War from its first town to the result, and the cards' names and photos. */
import { createApp, effectScope } from 'vue';
import { memoryStorage } from './helpers/storage';
import { useCardFaces } from '~/composables/useCardFaces';
import { useTurfWar } from '~/composables/useTurfWar';
import type { UsableImage } from '~/lib/gbif';
import { CONTEST_IDS, makeCard } from '~/lib/turf-war/cards';
import { dealHand, TooFewSpeciesError, type Hand } from '~/lib/turf-war/deal';
import { loadNames, loadPhotos } from '~/lib/turf-war/faces';
import type { Town } from '~/lib/turf-war/towns';

vi.mock('~/lib/turf-war/deal', () => ({ dealHand: vi.fn(), TooFewSpeciesError: class extends Error {} }));
vi.mock('~/lib/turf-war/faces', () => ({ loadNames: vi.fn(), loadPhotos: vi.fn() }));

const FACTS = { localRecords: 5, worldRecords: 5000, monthsSeen: 3, firstYear: 1980 };
const SEED = { group: 'birds', facts: FACTS, numbers: 40, stamina: 40 } as const;
const cards = [1, 2, 3, 4, 5, 6, 7].map((speciesKey) => makeCard({ ...SEED, speciesKey }));
const handFor = (town: Town): Hand => ({ town, radiusKm: 5, cards, contests: [...CONTEST_IDS] });
const WHITBY = { name: 'Whitby', lat: 54.49, lng: -0.61 };

/** A game mounted on the page's current address. */
function openGame() {
  let game!: ReturnType<typeof useTurfWar>;
  const app = createApp({
    setup() {
      game = useTurfWar();
      return () => null;
    },
  });
  app.mount(document.createElement('div'));
  return { game, close: () => app.unmount() };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  history.replaceState(null, '', '/turf-war/');
  vi.mocked(dealHand)
    .mockReset()
    .mockImplementation(async (town) => handFor(town));
});

describe('useTurfWar', () => {
  it('sends a challenge that a friend answers and sends back', async () => {
    const { game, close } = openGame();
    await game.pickTown(WHITBY);
    expect(game.phase.value).toBe('hand');
    expect(game.fragment.value).toBe('');
    expect(game.rounds.value).toEqual([]);
    game.sendLineup(cards.slice(0, 5));
    expect(game.phase.value).toBe('sent');
    const challengeLink = game.fragment.value;
    close();

    history.replaceState(null, '', `#${challengeLink}`);
    const friend = openGame();
    expect(friend.game.phase.value).toBe('town');
    await friend.game.pickTown({ name: 'Hull', lat: 53.74, lng: -0.33 });
    expect(friend.game.phase.value).toBe('battle');
    for (const card of cards.slice(2)) friend.game.answer(card);
    expect(friend.game.rounds.value).toHaveLength(5);
    expect(friend.game.score.value.winner).toBe('draw');
    const resultLink = friend.game.fragment.value;
    friend.game.reset('lineup');
    expect(friend.game.phase.value).toBe('lineup');
    expect(location.hash).toBe('');
    friend.close();

    const replay = openGame();
    history.replaceState(null, '', `#${resultLink}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(replay.game.phase.value).toBe('replay');
    expect(replay.game.rounds.value).toHaveLength(0);
    replay.game.showNext();
    expect(replay.game.rounds.value).toHaveLength(1);
    replay.game.reset('lineup');
    expect(replay.game.phase.value).toBe('town');
    replay.close();
  });

  it('fights a different rival town each time, never the viewer’s own', async () => {
    const { game, close } = openGame();
    await game.pickTown(WHITBY);
    await game.fightRival();
    const first = game.battle.value?.home.town;
    expect(game.battle.value).toMatchObject({ away: { town: 'Whitby', cards: [] } });
    await game.fightRival();
    expect([first, game.battle.value?.home.town]).toEqual(['Cairns', 'Reykjavík']);
    close();
  });

  it('says when a link is broken, a town is too empty or GBIF fails', async () => {
    history.replaceState(null, '', '#ac=broken');
    const { game, close } = openGame();
    expect(game.isLinkBroken.value).toBe(true);
    vi.mocked(dealHand).mockRejectedValueOnce(new TooFewSpeciesError());
    await game.pickTown(WHITBY);
    expect(game.isTooEmpty.value).toBe(true);
    vi.mocked(dealHand).mockRejectedValueOnce(new Error('down'));
    await game.pickTown(WHITBY);
    expect(game.isTooEmpty.value).toBe(false);
    expect(game.error.value).toBe('unknown');
    expect(game.phase.value).toBe('town');
    close();
  });

  it('drops a hand that lands after another town was picked', async () => {
    const { game, close } = openGame();
    const slow = game.pickTown(WHITBY);
    await game.pickTown({ name: 'Hull', lat: 53.74, lng: -0.33 });
    await slow;
    expect(game.hand.value?.town.name).toBe('Hull');
    close();
  });
});

describe('useCardFaces', () => {
  const photo = { url: 'https://photos.example/1.jpg' } as UsableImage;
  const named = async (keys: readonly number[]) => new Map(keys.map((key) => [key, { scientificName: `S${key}` }]));

  beforeEach(() => {
    vi.mocked(loadNames).mockReset().mockImplementation(named);
    vi.mocked(loadPhotos)
      .mockReset()
      .mockResolvedValue(new Map([[1, photo]]));
  });

  const open = () => {
    const scope = effectScope();
    return { scope, ...scope.run(() => useCardFaces())! };
  };

  it('names each species once, then shows its photo or stops waiting for one', async () => {
    const { faces, isPhotoPending, load } = open();
    expect(isPhotoPending(1)).toBe(true);
    await load([1, 2]);
    await load([2]);
    expect(loadNames).toHaveBeenCalledTimes(1);
    expect(faces.value.get(1)).toEqual({ scientificName: 'S1', image: photo });
    expect([isPhotoPending(1), isPhotoPending(2)]).toEqual([false, false]);
  });

  it('plays on without photos when they fail', async () => {
    vi.mocked(loadPhotos).mockRejectedValue(new Error('down'));
    const { faces, isPhotoPending, load } = open();
    await load([1]);
    expect(faces.value.get(1)).toEqual({ scientificName: 'S1' });
    expect(isPhotoPending(1)).toBe(false);
  });

  it('publishes nothing once closed', async () => {
    const early = open();
    const naming = early.load([1]);
    early.scope.stop();
    await naming;
    expect(early.faces.value.size).toBe(0);

    const late = open();
    vi.mocked(loadPhotos).mockImplementation(async () => {
      late.scope.stop();
      return new Map([[1, photo]]);
    });
    await late.load([1]);
    expect(late.faces.value.get(1)).toEqual({ scientificName: 'S1' });
  });
});
