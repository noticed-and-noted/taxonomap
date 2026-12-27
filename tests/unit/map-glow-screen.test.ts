// @vitest-environment jsdom
/** The canvas for colours past white, against a stand-in for WebGPU. */
import { openGlowScreen, type GlowDraw, type GlowFrame } from '~/lib/map/glowScreen';

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const DRAW_NUMBERS = 64;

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
  const canvasContext = {
    configure: vi.fn(),
    getConfiguration: () => ({ toneMapping: { mode } }),
    getCurrentTexture: () => ({ createView: () => 'view' }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue((context ? null : canvasContext) as never);
  const onLost = vi.fn();
  return { calls, canvasContext, lose, onLost, open: () => openGlowScreen(onLost) };
}

const FRAME: GlowFrame = {
  width: 40,
  height: 30,
  isGlobe: true,
  tints: [
    [1, 1, 1],
    [1.5, 1.5, 1.5],
    [2, 2, 1],
  ],
};

function drawOf(count: number): GlowDraw {
  const projection = {
    mainMatrix: IDENTITY,
    fallbackMatrix: IDENTITY,
    tileMercatorCoords: [0, 0, 1, 1],
    clippingPlane: [0, 0, 1, 0],
    tileOrigin: [0, 1, 1, 1],
    tileOriginPosition: [5, 6],
    projectionTransition: 1,
  } as unknown as GlowDraw['projection'];
  return { dots: 'dots' as unknown as GPUBuffer, count, projection, dotRadius: 2, glowRadius: 7 };
}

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
  for (const setting of [{ adapter: 'none' }, { context: 'none' }, { mode: 'standard' }] as const) {
    expect(await setUp(setting).open()).toBeNull();
  }
});

it('draws each tile’s dots with a `Draw` of its own', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  screen.draw([drawOf(3), drawOf(4)], FRAME);
  expect([screen.canvas.width, screen.canvas.height]).toEqual([40, 30]);
  expect(calls['draw']).toEqual([
    [6, 3],
    [6, 4],
  ]);
  expect(calls['setBindGroup']!.map(([, , offsets]) => offsets)).toEqual([[0], [256]]);
  const numbers = calls['writeBuffer']!.at(-1)![2] as Float32Array;
  expect(numbers).toHaveLength(2 * DRAW_NUMBERS);
  expect([...numbers.slice(44, 52)]).toEqual([5, 6, 1, 1, 40, 30, 2, 7]);
  expect([...numbers.slice(52, 64)]).toEqual([1, 1, 1, 0, 1.5, 1.5, 1.5, 0, 2, 2, 1, 0]);
  screen.draw([drawOf(1)], { ...FRAME, isGlobe: false });
  expect((calls['writeBuffer']!.at(-1)![2] as Float32Array)[47]).toBe(0);
  // Both frames fit the same buffer.
  expect(calls['createBuffer']).toHaveLength(1);
});

it('makes more room for a view with more tiles', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  screen.draw([drawOf(1)], FRAME);
  screen.draw(
    Array.from({ length: 65 }, () => drawOf(1)),
    FRAME,
  );
  expect(calls['createBuffer']!.map(([options]) => (options as { size: number }).size)).toEqual([64 * 256, 130 * 256]);
  expect(calls['destroy']).toHaveLength(1);
});

it('sends dots to the graphics card', async () => {
  const { calls, open } = setUp();
  const screen = (await open())!;
  screen.keep(Float32Array.from([1, 2, 0]));
  expect(calls['createBuffer']).toEqual([[{ size: 12, usage: 40 }]]);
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
