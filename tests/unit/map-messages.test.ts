import { beforeEach, describe, expect, it } from 'vitest';
import { $mapLoad, $tilesFailed, noteTileFailure, setTileProgress } from '~/stores/map-messages';

describe('setTileProgress', () => {
  beforeEach(() => setTileProgress(0, 0));

  it('publishes how far the tiles have loaded', () => {
    setTileProgress(1, 3);
    expect($mapLoad.get()).toEqual({ loading: true, done: 1, total: 3 });
    setTileProgress(3, 3);
    expect($mapLoad.get()).toEqual({ loading: false, done: 3, total: 3 });
  });

  it('keeps the failure note after a load with a failed tile, even when later tiles arrive', () => {
    setTileProgress(0, 2);
    noteTileFailure();
    setTileProgress(1, 2);
    setTileProgress(2, 2);
    expect($tilesFailed.get()).toBe(true);
  });

  it('clears the note only once a whole new load has got through', () => {
    setTileProgress(0, 1);
    noteTileFailure();
    setTileProgress(1, 1);

    setTileProgress(0, 2);
    setTileProgress(1, 2);
    expect($tilesFailed.get()).toBe(true);
    setTileProgress(2, 2);
    expect($tilesFailed.get()).toBe(false);
  });

  it('clears the note when the view needs no tile', () => {
    noteTileFailure();
    setTileProgress(0, 0);
    expect($tilesFailed.get()).toBe(false);
  });
});
