<script setup lang="ts">
/**
 * A dot picked close in, where each is one place: the record there; a list when there are a few, each opening in turn;
 * or a busy place's totals, species and sources.
 */
import { useStore } from '@nanostores/vue';
import { computed, shallowRef, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import ResponsivePanel from '~/components/molecules/ResponsivePanel.vue';
import ShareButton from '~/components/molecules/ShareButton.vue';
import { useRecordNames } from '~/components/organisms/cell/useRecordNames';
import { useDotPlace } from '~/composables/useDotPlace';
import { coordinates, pluralise } from '~/lib/format';
import type { Occurrence } from '~/lib/gbif';
import { recordScientificName } from '~/lib/record-fields';
import { $pickedDotTown } from '~/stores/dots';
import { clearHexSelection, $selectedHex } from '~/stores/explorer';
import DotBusyPlace from './DotBusyPlace.vue';
import DotRecord from './DotRecord.vue';
import DotRecordList from './DotRecordList.vue';

defineProps<{ open: boolean }>();

const { isLoading, error, place, reload } = useDotPlace();
const picked = useStore($selectedHex);
const town = useStore($pickedDotTown);
const names = useRecordNames(() => []);

/** The record opened from the list. */
const opened = shallowRef<Occurrence | null>(null);
watch(place, (next) => {
  opened.value = null;
  // A name that can't be looked up leaves the scientific one.
  if (next && !next.busy) names.nameRecords(next.records).catch(() => undefined);
});

/** The record showing: the place's only one, or the one opened from its list. */
const shown = computed(() => {
  if (!place.value || place.value.busy) return null;
  return place.value.records.length === 1 ? place.value.records[0]! : opened.value;
});
const where = computed(() => {
  if (town.value) return `Near ${town.value}`;
  return picked.value ? coordinates(picked.value[0], picked.value[1]) : '';
});
const title = computed(() => {
  if (shown.value) return names.recordName(shown.value);
  if (isLoading.value || error.value || place.value?.busy) return where.value;
  const count = place.value?.count ?? 0;
  return count ? `${count} ${pluralise(count, 'record')} here` : where.value;
});
const subtitle = computed(() => {
  if (shown.value) {
    const scientificName = recordScientificName(shown.value);
    return scientificName && scientificName !== title.value ? [{ label: scientificName, isScientific: true }] : [];
  }
  if (place.value?.busy) return ['Records at one point'];
  return place.value?.count ? [where.value] : [];
});
</script>

<template>
  <ResponsivePanel :open="open" :title="title" :subtitle="subtitle" flush @close="clearHexSelection">
    <template v-if="opened" #leading>
      <QuietIconButton icon="chevron-left" label="Back to the list" @click="opened = null" />
    </template>
    <template #actions><ShareButton /></template>
    <InlineAlert v-if="error" class="m-4" :kind="error" @retry="reload">
      {{
        error === 'unavailable'
          ? 'GBIF is busy right now, so this place’s records could not be read.'
          : 'This place’s records could not be read.'
      }}
    </InlineAlert>
    <div v-else-if="isLoading" class="space-y-3 p-4" role="status" aria-label="Loading the records here">
      <SkeletonBlock height="13rem" aria-hidden="true" />
      <SkeletonBlock v-for="row in 4" :key="row" height="1.25rem" aria-hidden="true" />
    </div>
    <DotBusyPlace v-else-if="place?.busy" :count="place.count" :busy="place.busy" />
    <DotRecord v-else-if="shown" :occurrence="shown" :name="title" />
    <DotRecordList v-else-if="place?.count" :records="place.records" :names="names" @open="opened = $event" />
    <!-- The dots are from a monthly snapshot, and GBIF's records move on. -->
    <p v-else class="m-4 rounded-md bg-surface-2 p-3 text-sm text-muted">
      GBIF has no records at this place now. They may have been moved or taken down since these dots were made.
    </p>
  </ResponsivePanel>
</template>
