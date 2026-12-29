// @vitest-environment jsdom
/** The canvas for colours past white, against a stand-in for WebGPU. */
import type { TileDraw } from '~/lib/map/hdr/dotPass';
import { openHdrScreen, type HdrFrame } from '~/lib/map/hdr/screen';

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const DRAW_NUMBERS = 64;
const LIGHT_NUMBERS = 1024;
/** The times a bloom is halved, and added back up. */
const BLOOM_PASSES = 7 + 6;

/** Any method answers with another stand-in, and every call is kept by name. */
function fakeGpu(answers: Record<string, unknown> = {}) {
  const calls: Record<string, unknown[][]> = {};
  const make = (): unknown =>
    new Proxy(
      {},
      {
        get: (_target, name: string) => {
          if (name === 'then') return undefined;
          if (name in answers) return answers[name];
          if (name === 'queue') return make();
          return (...args: unknown[]) => {
            (calls[name] ??= []).push(args);
            return make();
          };
        },
      },
    );
  return { device: make() as GPUDevice, calls };
}

interface Setting {
  mode?: string | undefined;
  adapter?: 'none';
  context?: 'none';
}

function setUp({ mode = 'extended', adapter, context }: Setting = {}) {
  let lose = () => {};
  const lost = new Promise<object>((resolve) => (lose = () => resolve({ reason: 'destroyed' })));
  const { device, calls } = fakeGpu({ lost });
  const requestAdapter = async () => (adapter ? null : { requestDevice: async () => device });
  vi.stubGlobal('navigator', { gpu: { requestAdapter } });
  vi.stubGlobal('GPUBufferUsage', { COPY_DST: 8, VERTEX: 32, UNIFORM: 64 });
  vi.stubGlobal('GPUShaderStage', { VERTEX: 1, FRAGMENT: 2 });
  vi.stubGlobal('GPUTextureUsage', { COPY_DST: 2, TEXTURE_BINDING: 4, RENDER_ATTACHMENT: 16 });
  const canvasContext = {
    configure: vi.fn(),
    getConfiguration: () => ({ toneMapping: { mode } }),
    getCurrentTexture: () => ({ createView: () => 'view' }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue((context ? null : canvasContext) as never);
  const onLost = vi.fn();
  return { calls, canvasContext, lose, onLost, open: () => openHdrScreen(onLost) };
}

const FRAME: HdrFrame = {
  width: 40,
  height: 30,
  isGlobe: true,
  isHdr: true,
  lights: new Float32Array(LIGHT_NUMBERS).fill(0.5),
  bloom: 0,
  brightness: 1,
  space: [0, 0, 0],
};

function drawOf(count: number): TileDraw {
  const projection = {
    mainMatrix: IDENTITY,
    fallbackMatrix: IDENTITY,
    tileMercatorCoords: [0, 0, 1, 1],
    clippingPlane: [0, 0, 1, 0],
    tileOrigin: [0, 1, 1, 1],
    tileOriginPosition: [5, 6],
    projectionTransition: 1,
  } as unknown as TileDraw['projection'];
  return { dots: 'dots' as unknown as GPUBuffer, count, projection, dotRadius: 2, logPeak: 19, light: 1 };
}

/** The numbers last sent to the graphics card in one go of a size. */
const sentOf = (calls: Record<string, unknown[][]>, length: number) =>
  calls['writeBuffer']!.map(([, , numbers]) => numbers as Float32Array).findLast(
    (numbers) => numbers.length === length,
  )!;

/** The draws of dots, leaving out those that cover a whole picture. */
const dotDraws = (calls: Record<string, unknown[][]>) => calls['draw']!.filter(([corners]) => corners === 6);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('opens a canvas past white that lets clicks through', async () => {
  const { canvasContext, open } = setUp();
  const screen = (await open())!;
  expect(canvasContext.configure).toHaveBeenCalledWith(
    expect.objectContaining({ format: 'rgba16float', toneMapping: { mode: 'extended' } }),
  );
  expect(screen.canvas.style.pointerEvents).toBe('none');
  expect(screen.canvas.getAttribute('aria-hidden')).toBe('true');
});

it('opens none where the browser or the graphics card can’t', async () => {
  for (const setting of [{ adapter: 'none' }, { context: 'none' }] as const) {
    expect(await setUp(setting).open()).toBeNull();
  }
});

it('opens one that stops at white where the browser’s canvas does', async () => {
  expect((await setUp({ mode: 'standard' }).open())!.isPastWhite).toBe(false);
  expect((await setUp().open())!.isPastWhite).toBe(true);
});

it('draws each tile’s dots with a `Draw` of its own', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  screen.draw([drawOf(3), drawOf(4)], FRAME);
  expect([screen.canvas.width, screen.canvas.height]).toEqual([40, 30]);
  expect(dotDraws(calls)).toEqual([
    [6, 3],
    [6, 4],
  ]);
  const numbers = sentOf(calls, 2 * DRAW_NUMBERS);
  expect([...numbers.slice(44, 52)]).toEqual([5, 6, 1, 1, 40, 30, 2, 19]);
  expect(sentOf(calls, LIGHT_NUMBERS)[0]).toBe(0.5);
  screen.draw([drawOf(1)], { ...FRAME, isGlobe: false });
  expect(sentOf(calls, DRAW_NUMBERS)[47]).toBe(0);
});

it('makes more room for a view with more tiles', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  screen.draw([drawOf(1)], FRAME);
  const many = Array.from({ length: 65 }, () => drawOf(1));
  screen.draw(many, FRAME);
  const sizes = calls['createBuffer']!.map(([options]) => (options as { size: number }).size);
  expect(sizes.filter((size) => size % (64 * 256) === 0 || size === 130 * 256)).toEqual([64 * 256, 130 * 256]);
  expect(calls['destroy']).toHaveLength(1);
});

it('draws the bloom only when asked', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  const passesOf = (frame: Partial<HdrFrame>) => {
    calls['beginRenderPass'] = [];
    calls['draw'] = [];
    screen.draw([], { ...FRAME, ...frame });
    return { passes: calls['beginRenderPass'].length, covers: calls['draw'].length };
  };
  // Dots and the whole.
  expect(passesOf({})).toEqual({ passes: 2, covers: 1 });
  expect(passesOf({ bloom: 0.5 })).toEqual({ passes: 2 + BLOOM_PASSES, covers: 1 + BLOOM_PASSES });
});

it('copies the map, into pictures made again only for another size', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  const map = Object.assign(document.createElement('canvas'), { width: 40, height: 30 });
  screen.copyMap(map);
  screen.draw([], FRAME);
  expect(calls['copyExternalImageToTexture']![0]).toEqual([{ source: map }, expect.anything(), [40, 30]]);
  const made = calls['createTexture']!.length;
  expect(calls['destroy']).toBeUndefined();
  screen.draw([], { ...FRAME, width: 60 });
  expect(calls['createTexture']).toHaveLength(made * 2);
  expect(calls['destroy']).toHaveLength(made);
  screen.draw([], { ...FRAME, width: 60, height: 40 });
  expect(calls['destroy']).toHaveLength(made * 2);
});

it('sends dots to the graphics card', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  screen.keep(Float32Array.from([1, 2, 0]));
  expect(calls['createBuffer']!.at(-1)).toEqual([{ size: 12, usage: 40 }]);
  expect(calls['writeBuffer']).toHaveLength(1);
});

it('says when the graphics card drops it, but not when it closed itself', async () => {
  const dropped = setUp();
  await dropped.open();
  dropped.lose();
  await Promise.resolve();
  await Promise.resolve();
  expect(dropped.onLost).toHaveBeenCalledOnce();

  const closed = setUp();
  const screen = (await closed.open())!;
  document.body.append(screen.canvas);
  screen.close();
  closed.lose();
  await Promise.resolve();
  await Promise.resolve();
  expect(closed.onLost).not.toHaveBeenCalled();
  expect(document.querySelector('canvas')).toBeNull();
  expect(closed.calls['destroy']).toHaveLength(1);
});

it('tells the shader whether the screen goes past white', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  const sentPastWhite = (isHdr: boolean) => {
    calls['writeBuffer'] = [];
    screen.draw([], { ...FRAME, isHdr, brightness: 0.75 });
    const numbers = calls['writeBuffer']!.map((call) => [...(call[2] as Float32Array)]);
    return numbers.find(([, brightness]) => brightness === 0.75)![2];
  };
  expect([sentPastWhite(true), sentPastWhite(false)]).toEqual([1, 0]);
});
