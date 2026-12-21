// @vitest-environment jsdom
/** useAnalyseReadout: the picked step's value as a compact amount over its unit, by view. */
import { ref } from 'vue';
import { useAnalyseReadout } from '~/composables/useAnalyseReadout';
import { $analyseGroup } from '~/stores/analyse';

const migration = vi.hoisted(() => ({ monthValue: undefined as unknown, months: undefined as unknown }));
const spread = vi.hoisted(() => ({ current: undefined as unknown, measure: undefined as unknown }));

vi.mock('~/composables/useMigrationMeasure', () => ({
  useMigrationMeasure: () => ({
    monthValue: {
      get value() {
        return migration.monthValue;
      },
    },
    months: {
      get value() {
        return migration.months;
      },
    },
  }),
}));
vi.mock('~/composables/useSpreadMeasure', () => ({
  useSpreadMeasure: () => ({
    current: {
      get value() {
        return spread.current;
      },
    },
    measure: {
      get value() {
        return spread.measure;
      },
    },
  }),
}));

afterEach(() => $analyseGroup.set(undefined as never));

describe('useAnalyseReadout in Migration', () => {
  it('says nothing while the month value loads', () => {
    migration.monthValue = undefined;
    expect(useAnalyseReadout(ref(true)).value).toBeNull();
  });

  it('reads the value in the words of its measure, naming the group', () => {
    migration.monthValue = 0.25;
    migration.months = { measure: 'group' };
    $analyseGroup.set({ name: 'bird' } as never);
    expect(useAnalyseReadout(ref(true)).value).toMatchObject({ unit: 'of bird records' });
  });

  it('falls back to a plain records count without a measure or a group', () => {
    migration.monthValue = 12;
    migration.months = undefined;
    expect(useAnalyseReadout(ref(true)).value).toMatchObject({ amount: '12' });
  });
});

describe('useAnalyseReadout in Spread', () => {
  it('says nothing while the year has no bar', () => {
    spread.current = undefined;
    expect(useAnalyseReadout(ref(false)).value).toBeNull();
  });

  it('reads the year in the words of its measure', () => {
    spread.current = { value: 0.1, fresh: 3 };
    spread.measure = 'share';
    $analyseGroup.set({ name: 'bird' } as never);
    expect(useAnalyseReadout(ref(false)).value).toMatchObject({ unit: 'of bird records' });
  });
});
