/** The density legend's title and bins, shared by the map's legend and the share image. */
import { binLabels } from '~/lib/ramp';
import { $legendScale, legendScale, legendScaleAt, type LegendInputs } from '~/stores/legend';

const PLAIN: LegendInputs = {
  gridLevel: 2,
  peak: null,
  spreadLevel: 4,
  isMigrationShare: false,
  isMonthScaled: false,
  isSpreadHeat: false,
  measure: 'none',
  groupName: 'bird',
};

describe('legendScale', () => {
  it("counts records per cell on the zoom's bins by default", () => {
    expect(legendScale(PLAIN)).toEqual({ title: 'Records per cell', labels: binLabels(2), isFixed: false });
  });

  it('fits the bins to the filtered records’ density', () => {
    expect(legendScale({ ...PLAIN, peak: 10 }).labels).toEqual(binLabels(2, 10));
  });

  it("shows Migration's group share on fixed bins, naming the group", () => {
    const scale = legendScale({ ...PLAIN, isMigrationShare: true });
    expect(scale).toMatchObject({ title: 'Share of bird records', isFixed: true });
    expect(scale.labels[0]).toBe('0%');
    expect(legendScale({ ...PLAIN, isMigrationShare: true, groupName: undefined }).title).toBe(
      'Share of group records',
    );
  });

  it("scales Migration's months to an average month", () => {
    expect(legendScale({ ...PLAIN, isMonthScaled: true })).toMatchObject({
      title: 'Records per cell, in an average month',
      isFixed: false,
    });
  });

  it("follows the heat map's measure on fixed bins", () => {
    const heat = { ...PLAIN, isSpreadHeat: true };
    expect(legendScale({ ...heat, measure: 'group' }).title).toBe('Share of bird records');
    expect(legendScale({ ...heat, measure: 'species' }).title).toBe('Share of its records');
    expect(legendScale({ ...heat, measure: 'world' })).toMatchObject({ title: 'Per million records', isFixed: true });
    expect(legendScale(heat)).toEqual({ title: 'Records per cell', labels: binLabels(4), isFixed: false });
    expect(legendScale({ ...heat, spreadLevel: 6 }).labels).toEqual(binLabels(6));
  });
});

describe('legendScaleAt', () => {
  it("bins for the grid asked for, not the page's", () => {
    expect(legendScaleAt(6).labels).toEqual(binLabels(6));
    expect(legendScaleAt(0).labels).not.toEqual(binLabels(6));
  });
});

describe('$legendScale', () => {
  it("reads the map as it is now, Migration's group share included", async () => {
    expect($legendScale.get()).toMatchObject({ title: 'Records per cell', isFixed: false });
    const analyse = await import('~/stores/analyse');
    const { $analyseMode } = await import('~/stores/mode');
    $analyseMode.set(true);
    analyse.$analyseTaxon.set(5);
    analyse.$analyseMeasure.set('group');
    analyse.$analyseGroup.set({ key: 212, name: 'bird' });
    expect($legendScale.get()).toMatchObject({ title: 'Share of bird records', isFixed: true });
  });
});
