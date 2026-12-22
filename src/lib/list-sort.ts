/**
 * How a results list is sorted: a field and its direction. Picking the field already in use reverses it; picking
 * another starts it in that field's natural direction (most records, newest, A to Z).
 */

export interface ListSort<Field extends string> {
  field: Field;
  isDescending: boolean;
}

/** A field a list can sort by, with the words for each direction. */
export interface SortField<Field extends string> {
  value: Field;
  label: string;
  ascending: string;
  descending: string;
  /** The direction it starts in when picked. */
  startsDescending: boolean;
}

/**
 * The sort after picking a field: the same field reversed, or the new one in its starting direction.
 * @param current The sort in use.
 * @param picked The field picked.
 */
export function pickSort<Field extends string>(current: ListSort<Field>, picked: SortField<Field>): ListSort<Field> {
  if (picked.value === current.field) return { field: current.field, isDescending: !current.isDescending };
  return { field: picked.value, isDescending: picked.startsDescending };
}

/**
 * Items sorted by name, in the locale's alphabetical order.
 * @param items The items, left as they are.
 * @param nameOf The name each item sorts by.
 * @param isDescending Z to A rather than A to Z.
 */
export function sortedByName<Item>(items: readonly Item[], nameOf: (item: Item) => string, isDescending: boolean) {
  const direction = isDescending ? -1 : 1;
  return [...items].sort((left, right) => direction * nameOf(left).localeCompare(nameOf(right)));
}
