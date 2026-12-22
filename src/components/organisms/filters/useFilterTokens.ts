import { useStore } from '@nanostores/vue';
import { computed, nextTick, type ComputedRef, type Ref } from 'vue';
import { FILTER_GROUPS, type FilterGroupMeta, type FilterGroupId } from '~/lib/filter-groups';
import { pluralise } from '~/lib/format';
import { $filterPills } from '~/stores/filters';
import { $taxa, removeTaxon } from '~/stores/taxon';

/** One removable value in the filter summary: a taxon or a filter pill. */
export interface FilterToken {
  id: string;
  text: string;
  /** A scientific name, set in italic. */
  isScientific: boolean;
  /** A taxon whose names are still being looked up. */
  isLoading: boolean;
  remove: () => void;
}

/** A filter group with something set, and its values. */
export interface FilterGroupRow {
  group: FilterGroupMeta;
  tokens: FilterToken[];
}

/** "1 filter" or "5 filters". */
export const filtersText = (count: number): string => `${count} ${pluralise(count, 'filter')}`;

/**
 * The set filters as removable tokens, a row per group in the rail's order, shared by the desktop summary and the
 * phone card.
 * @returns The rows, with each group's taxa (What only) before its filter pills.
 */
export function useFilterTokens(): { groupRows: ComputedRef<FilterGroupRow[]> } {
  const taxa = useStore($taxa);
  const pills = useStore($filterPills);

  const taxonTokens = computed<FilterToken[]>(() =>
    taxa.value.map((taxon) => ({
      id: `taxon-${taxon.key}`,
      text: taxon.commonName ?? taxon.scientificName,
      isScientific: !taxon.commonName,
      isLoading: Boolean(taxon.loading),
      remove: () => removeTaxon(taxon.key),
    })),
  );

  /** A group's tokens: its taxa (What only), then its filter pills. */
  function tokensIn(group: FilterGroupId): FilterToken[] {
    const groupPills = pills.value
      .filter((pill) => pill.group === group)
      .map((pill) => ({ id: pill.id, text: pill.text, isScientific: false, isLoading: false, remove: pill.clear }));
    return group === 'what' ? [...taxonTokens.value, ...groupPills] : groupPills;
  }

  const groupRows = computed(() =>
    FILTER_GROUPS.map((group) => ({ group, tokens: tokensIn(group.id) })).filter((row) => row.tokens.length),
  );

  return { groupRows };
}

/**
 * Removes a value, then focuses the cross that takes its place, so the keyboard stays where it was in the list.
 * @param root The list holding the crosses.
 * @param crossSelector Picks the crosses out of it.
 * @param remove Takes the value away.
 * @param pressed The cross that was pressed.
 * @param focusElsewhere Called when no cross is left to focus.
 */
export async function removeKeepingFocus(
  root: Ref<HTMLElement | undefined>,
  crossSelector: string,
  remove: () => void,
  pressed: HTMLButtonElement,
  focusElsewhere: () => void,
): Promise<void> {
  const crosses = () => [...(root.value?.querySelectorAll<HTMLButtonElement>(crossSelector) ?? [])];
  const position = crosses().indexOf(pressed);
  remove();
  await nextTick();

  const remaining = crosses();
  const successor = remaining[position] ?? remaining.at(-1);
  if (successor) successor.focus();
  else focusElsewhere();
}
