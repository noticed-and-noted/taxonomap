import { describe, expect, it } from 'vitest';
import { pickSort, sortedByName, type SortField } from '~/lib/list-sort';

const RECORDS: SortField<'records' | 'name'> = {
  value: 'records',
  label: 'Records',
  ascending: 'Fewest first',
  descending: 'Most first',
  startsDescending: true,
};
const NAME: SortField<'records' | 'name'> = {
  value: 'name',
  label: 'Name',
  ascending: 'A to Z',
  descending: 'Z to A',
  startsDescending: false,
};

describe('pickSort', () => {
  it('reverses the field already in use', () => {
    expect(pickSort({ field: 'records', isDescending: true }, RECORDS)).toEqual({
      field: 'records',
      isDescending: false,
    });
  });

  it('starts another field in its own direction', () => {
    expect(pickSort({ field: 'records', isDescending: true }, NAME)).toEqual({ field: 'name', isDescending: false });
  });
});

describe('sortedByName', () => {
  const names = ['Robin', 'eider', 'Áyu'];

  it('sorts A to Z, ignoring case and accents as the locale does', () => {
    expect(sortedByName(names, (name) => name, false)).toEqual(['Áyu', 'eider', 'Robin']);
  });

  it('sorts Z to A, leaving the input as it was', () => {
    expect(sortedByName(names, (name) => name, true)).toEqual(['Robin', 'eider', 'Áyu']);
    expect(names).toEqual(['Robin', 'eider', 'Áyu']);
  });
});
