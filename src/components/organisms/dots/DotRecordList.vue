<script setup lang="ts">
/** The few records at a picked place, newest first, each a way to the record itself. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import NameSkeleton from '~/components/molecules/NameSkeleton.vue';
import type { RecordNames } from '~/components/organisms/cell/useRecordNames';
import type { Occurrence } from '~/lib/gbif';
import { recordDate, recordDateInWords, recordScientificName } from '~/lib/record-fields';

const props = defineProps<{ records: readonly Occurrence[]; names: RecordNames }>();
const emit = defineEmits<{ open: [occurrence: Occurrence] }>();

const newestFirst = computed(() =>
  [...props.records].sort((left, right) => (recordDate(right) ?? '').localeCompare(recordDate(left) ?? '')),
);

/** Without one, the scientific name stands alone rather than twice. */
const hasCommonName = (occurrence: Occurrence) => {
  const scientificName = recordScientificName(occurrence);
  return !!scientificName && props.names.recordName(occurrence) !== scientificName;
};
</script>

<template>
  <ul class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
    <li v-for="occurrence in newestFirst" :key="occurrence.key" class="border-b border-border">
      <button type="button" class="row" @click="emit('open', occurrence)">
        <span class="min-w-0 flex-1">
          <NameSkeleton v-if="names.isNamePending(occurrence)" />
          <span v-else-if="hasCommonName(occurrence)" class="block truncate text-sm">
            {{ names.recordName(occurrence) }}
          </span>
          <span
            class="sci-name block truncate text-sm"
            :class="{ 'text-muted': names.isNamePending(occurrence) || hasCommonName(occurrence) }"
          >
            {{ recordScientificName(occurrence) ?? names.recordName(occurrence) }}
          </span>
        </span>
        <span class="shrink-0 text-xs text-subtle">{{ recordDateInWords(occurrence) }}</span>
        <UiIcon name="chevron-right" class="shrink-0 text-subtle" />
      </button>
    </li>
  </ul>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  min-height: 3.75rem;
  padding: 0.5rem 0.75rem 0.5rem 1rem;
  text-align: left;
}
.row:hover {
  background: var(--surface-2);
}
.row:focus-visible {
  outline-offset: -2px;
}
</style>
