<script setup lang="ts">
/** How well recorded the picked cell's surroundings are, which hexagon that is for, and a way to its map in Analyse. */
import { computed } from 'vue';
import { full, roundedArea } from '~/lib/format';
import type { UiErrorKind } from '~/lib/gbif';
import type { Recording } from '~/lib/richness/recording';
import RecordingSummary from './RecordingSummary.vue';

const props = defineProps<{
  /** Undefined while it loads. */
  recording: Recording | undefined;
  /** How many taxa What is set to: with one, the rating is for that group. */
  taxonCount: number;
  /** The picked cell's area. */
  cellAreaKm2: number;
  error: UiErrorKind | null;
}>();
const emit = defineEmits<{ retry: []; analyse: [] }>();

/** Names the group rated, when What is set to one. */
const title = computed(() =>
  props.taxonCount && props.recording
    ? `How well recorded ${props.recording.overall.title} are here`
    : 'How well recorded this area is',
);
</script>

<template>
  <RecordingSummary :title="title" :rating="recording?.overall" :error="error" @retry="emit('retry')">
    <template v-if="recording">
      <p>
        For the {{ full(recording.hex.widthKm) }} km hexagon dashed on the map ({{
          roundedArea(recording.hex.areaKm2)
        }}), not the {{ roundedArea(cellAreaKm2) }} cell. It covers all records since 1990, whatever dates or sources
        you filter by. Checked against surveys of birds, plants and moths only.
      </p>
      <button
        type="button"
        class="mt-3 rounded-md border border-border bg-surface-2 px-3 py-1.5 text-sm text-text hover:border-border-strong pointer-coarse:min-h-11"
        @click="emit('analyse')"
      >
        See it in Analyse
      </button>
      <p class="mt-2">Analyse also lists the species that are rare, new or missing here.</p>
    </template>
  </RecordingSummary>
</template>
