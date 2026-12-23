/** Spread's cells reaching the map as changes from one year to the next. */
import type { GeoJSONSource } from 'maplibre-gl';
import { cellChanges, drawSpreadCells } from '~/lib/map/spreadSource';

const outline = (): GeoJSON.Polygon => ({ type: 'Polygon', coordinates: [[]] });
const OUTLINES: Record<string, GeoJSON.Polygon> = { a: outline(), b: outline(), c: outline(), d: outline() };

/** Cells by id, each with its properties, on the outlines Spread keeps from year to year. */
function cells(byId: Record<string, Record<string, unknown>>): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: Object.entries(byId).map(([id, properties]) => ({
      type: 'Feature',
      properties: { id, ...properties },
      geometry: OUTLINES[id]!,
    })),
  };
}

const fakeSource = () => {
  const source = { setData: vi.fn(), updateData: vi.fn() };
  return { ...source, source: source as unknown as GeoJSONSource };
};

describe('cellChanges', () => {
  it('adds new cells, removes those gone and updates only the properties that changed', () => {
    const before = cells({ a: { state: 'new', firstYear: 2001 }, b: { state: 'before' }, c: { state: 'before' } });
    const after = cells({ a: { state: 'before', firstYear: 2001 }, b: { state: 'before' }, d: { state: 'new' } });
    expect(cellChanges(before, after)).toEqual({
      remove: ['c'],
      add: [after.features[2]],
      update: [{ id: 'a', addOrUpdateProperties: [{ key: 'state', value: 'before' }] }],
    });
  });

  it('drops a property the cell no longer has, as a new measure swaps one for another', () => {
    expect(cellChanges(cells({ a: { total: 4 } }), cells({ a: { share: 0.5 } }))!.update).toEqual([
      { id: 'a', removeProperties: ['total'], addOrUpdateProperties: [{ key: 'share', value: 0.5 }] },
    ]);
  });

  it('replaces a cell whose outline changed', () => {
    const before = cells({ a: {}, b: {} });
    const after = cells({ a: {}, b: {} });
    after.features[0]!.geometry = outline();
    expect(cellChanges(before, after)).toEqual({ remove: ['a'], add: [after.features[0]], update: [] });
  });

  it('gives up when most cells are new', () => {
    expect(cellChanges(cells({ a: {} }), cells({ b: {}, c: {} }))).toBeNull();
  });

  it('copes with cells that carry no properties', () => {
    const bare = (): GeoJSON.FeatureCollection => ({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: null, geometry: OUTLINES['a']! }],
    });
    expect(cellChanges(bare(), bare())).toEqual({ remove: [], add: [], update: [] });
  });
});

describe('drawSpreadCells', () => {
  it('sends the first cells whole, then only changes, and nothing for the same cells', () => {
    const { source, setData, updateData } = fakeSource();
    const first = cells({ a: { state: 'new' } });
    drawSpreadCells(source, first);
    drawSpreadCells(source, first);
    expect(setData).toHaveBeenCalledExactlyOnceWith(first);
    drawSpreadCells(source, cells({ a: { state: 'before' } }));
    expect(setData).toHaveBeenCalledOnce();
    expect(updateData).toHaveBeenCalledOnce();
  });

  it('sends every cell again when most are new, when cleared, and to a rebuilt source', () => {
    const { source, setData, updateData } = fakeSource();
    const [first, second, none] = [cells({ a: {} }), cells({ b: {}, c: {} }), cells({})];
    for (const collection of [first, second, none]) drawSpreadCells(source, collection);
    expect(setData.mock.calls).toEqual([[first], [second], [none]]);
    const rebuilt = fakeSource();
    drawSpreadCells(rebuilt.source, none);
    expect(rebuilt.setData).toHaveBeenCalledExactlyOnceWith(none);
    expect(updateData).not.toHaveBeenCalled();
  });
});
