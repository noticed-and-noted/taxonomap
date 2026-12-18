// @vitest-environment jsdom
/** Onboarding: the tours' seen flags. */
import { memoryStorage } from './helpers/storage';

async function stores() {
  vi.resetModules();
  const onboarding = await import('~/stores/onboarding');
  const explorer = await import('~/stores/explorer');
  const near = await import('~/stores/near');
  const ramp = await import('~/stores/ramp');
  const tree = await import('~/stores/tree');
  return { onboarding, explorer, near, ramp, tree };
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('the tour', () => {
  it('is unseen on a first visit and remembered once finished', async () => {
    const { onboarding } = await stores();
    expect(onboarding.$tourSeen.get()).toBe(false);
    onboarding.$tourOpen.set(true);
    onboarding.finishTour();
    expect([onboarding.$tourSeen.get(), onboarding.$tourOpen.get()]).toEqual([true, false]);
    expect((await stores()).onboarding.$tourSeen.get()).toBe(true);
  });

  it('can be restarted from Settings, closing the phone filters sheet', async () => {
    const { onboarding, explorer } = await stores();
    onboarding.finishTour();
    explorer.$panel.set('filters');
    onboarding.restartTour();
    expect([onboarding.$tourSeen.get(), explorer.$panel.get()]).toEqual([false, 'none']);
    expect((await stores()).onboarding.$tourSeen.get()).toBe(false);
  });

  it('remembers Analyse’s tour once finished, until both tours are restarted', async () => {
    const { onboarding } = await stores();
    onboarding.$tourOpen.set(true);
    onboarding.finishAnalyseTour();
    expect([onboarding.$analyseTourSeen.get(), onboarding.$tourOpen.get()]).toEqual([true, false]);
    expect((await stores()).onboarding.$analyseTourSeen.get()).toBe(true);
    onboarding.restartTour();
    expect((await stores()).onboarding.$analyseTourSeen.get()).toBe(false);
  });

  it('leaves the cell panel open when restarted', async () => {
    const { onboarding, explorer } = await stores();
    explorer.$panel.set('hex');
    onboarding.restartTour();
    expect(explorer.$panel.get()).toBe('hex');
  });
});

describe('a blocked storage', () => {
  it('starts afresh and keeps the tour’s state in memory', async () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    const { onboarding } = await stores();
    expect(onboarding.$tourSeen.get()).toBe(false);
    onboarding.finishTour();
    expect(onboarding.$tourSeen.get()).toBe(true);
    onboarding.restartTour();
    expect(onboarding.$tourSeen.get()).toBe(false);
  });
});
