import { useStore } from '@nanostores/vue';
import { computed, type Ref } from 'vue';
import { useMigrationMeasure } from '~/composables/useMigrationMeasure';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import { migrationReadout, spreadReadout } from '~/lib/analyse/effort';
import { $analyseGroup } from '~/stores/analyse';

/**
 * The picked step's value, compact over its unit, for the timeline players.
 *
 * @param isMonths Whether the view is Migration (months) rather than Spread (years).
 * @returns A ref of the amount and unit, null while the values load.
 */
export function useAnalyseReadout(isMonths: Ref<boolean>) {
  const group = useStore($analyseGroup);
  const migration = useMigrationMeasure();
  const spread = useSpreadMeasure();

  return computed(() => {
    const groupName = group.value?.name ?? 'group';
    if (isMonths.value) {
      const value = migration.monthValue.value;
      return value === undefined ? null : migrationReadout(migration.months.value?.measure ?? 'none', groupName, value);
    }
    const current = spread.current.value;
    return current ? spreadReadout(spread.measure.value, groupName, current.value, current.fresh) : null;
  });
}
