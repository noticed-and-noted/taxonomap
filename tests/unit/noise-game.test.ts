// @vitest-environment jsdom
/** The game's rounds, its memory of the daily game, and its globe's drawing. */
import type { DailyRecord } from '~/stores/noise';
import { memoryStorage } from './helpers/storage';

const TODAY = '2026-12-24';

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00`) });
  vi.stubGlobal('localStorage', memoryStorage());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const load = async () => ({
  ...(await import('~/composables/useNoiseGame')),
  ...(await import('~/stores/noise')),
});
const stored = () => JSON.parse(localStorage.getItem('noise-daily') ?? 'null') as DailyRecord | null;

type Game = ReturnType<Awaited<ReturnType<typeof load>>['useNoiseGame']>;

function playThrough(game: Game) {
  for (let played = 0; played < 5; played++) {
    game.guess(game.noise.value.name);
    game.land(0);
    game.advance();
  }
}

describe('a game', () => {
  it('goes from guess to pin to answer, and ignores moves out of turn', async () => {
    const { useNoiseGame } = await load();
    const game = useNoiseGame('abc123');
    expect(game.answers.value).toContain(game.noise.value.name);
    game.land(0);
    game.advance();
    expect(game.step.value).toBe('guess');

    game.guess('A wrong answer');
    game.guess(game.noise.value.name);
    expect(game.isNamed.value).toBe(false);
    game.land(null);
    expect(game.score.value).toBe(0);
    expect(game.step.value).toBe('answer');
    game.advance();
    expect(game.round.value).toBe(1);
    expect(game.answer.value).toBeNull();
  });

  it('remembers today’s game, and shows it rather than play it twice', async () => {
    const { useNoiseGame, $lastDaily } = await load();
    const game = useNoiseGame(TODAY);
    playThrough(game);
    expect(game.step.value).toBe('over');
    expect(game.score.value).toBe(5000);
    expect($lastDaily.get()).toMatchObject({ pack: TODAY, streak: 1 });

    vi.resetModules();
    const again = (await load()).useNoiseGame(TODAY);
    expect(again.step.value).toBe('over');
    expect(again.score.value).toBe(5000);
    again.startPack('abc123');
    expect(again.step.value).toBe('guess');
    expect(again.score.value).toBe(0);
  });

  it('doesn’t count other packs as the daily game', async () => {
    const { useNoiseGame } = await load();
    playThrough(useNoiseGame('abc123'));
    expect(stored()).toBeNull();
  });
});

describe('the streak', () => {
  it('grows a day at a time and starts again after a gap', async () => {
    const { rememberDaily, $lastDaily } = await load();
    rememberDaily('2026-12-20', []);
    rememberDaily('2026-12-21', []);
    rememberDaily('2026-12-21', []);
    expect($lastDaily.get()?.streak).toBe(2);
    rememberDaily(TODAY, []);
    expect(stored()?.streak).toBe(1);
  });

  it('starts afresh when what is stored is no use', async () => {
    localStorage.setItem('noise-daily', '{"pack":3}');
    expect((await load()).$lastDaily.get()).toBeNull();
    vi.resetModules();
    localStorage.setItem('noise-daily', 'nonsense');
    expect((await load()).$lastDaily.get()).toBeNull();
  });

  it('lasts for the visit when storage is blocked', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const { rememberDaily, $lastDaily } = await load();
    rememberDaily(TODAY, []);
    expect($lastDaily.get()?.streak).toBe(1);
  });
});

describe('the globe', () => {
  it('draws the pin and the range over the basemap, once its style is in', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
    const { drawAnswer, globeStyle } = await import('~/lib/noise/globe');
    const style = await globeStyle();
    expect(style.sources).toHaveProperty('near');

    const drawn: Record<string, GeoJSON.FeatureCollection> = {};
    const setPaintProperty = vi.fn();
    const map = {
      getSource: (id: string) => ({ setData: (data: GeoJSON.FeatureCollection) => (drawn[id] = data) }),
      getLayer: vi.fn(() => ({})),
      setLayoutProperty: vi.fn(),
      setPaintProperty,
    };
    const cell = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [] } };
    drawAnswer(map as never, [10, 20], [cell] as never);
    expect(drawn['near']!.features[0]!.geometry).toEqual({ type: 'Point', coordinates: [10, 20] });
    expect(drawn['spread']!.features).toHaveLength(1);
    expect(setPaintProperty).toHaveBeenCalledOnce();

    map.getLayer.mockReturnValue(undefined as never);
    drawAnswer(map as never, null, []);
    expect(drawn['near']!.features).toEqual([]);
    expect(setPaintProperty).toHaveBeenCalledOnce();
  });
});

describe('loading MapLibre', () => {
  it('points it at our worker and our hex tiles', async () => {
    const maplibre = { setWorkerUrl: vi.fn(), addProtocol: vi.fn() };
    vi.doMock('maplibre-gl', () => maplibre);
    const { loadMapLibre } = await import('~/lib/map/load');
    await loadMapLibre();
    expect(maplibre.setWorkerUrl).toHaveBeenCalledWith(expect.stringContaining('maplibre-gl-worker'));
    expect(maplibre.addProtocol).toHaveBeenCalledWith('hexes', expect.any(Function));
    vi.doUnmock('maplibre-gl');
  });
});
