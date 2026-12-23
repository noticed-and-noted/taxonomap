<script setup lang="ts">
/**
 * How well recorded the picked cell's surroundings are: a step on the scale from "not well recorded" to "well recorded",
 * the species found, and which hexagon that is for. It never gives an estimated number of species.
 */
import { computed } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import RecordingMeter from '~/components/atoms/RecordingMeter.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import { full, roundedArea } from '~/lib/format';
import type { UiErrorKind } from '~/lib/gbif';
import type { Recording } from '~/lib/richness/recording';
import { RECORDING_LABELS, speciesFoundText } from '~/lib/stats/wording';

const props = defineProps<{
  /** Undefined while it loads. */
  recording: Recording | undefined;
  /** How many taxa What is set to: with one, the rating is for that group. */
  taxonCount: number;
  /** The picked cell's area. */
  cellAreaKm2: number;
  error: UiErrorKind | null;
}>();
const emit = defineEmits<{ retry: [] }>();

const overall = computed(() => props.recording?.overall);
/** Names the group rated, when What is set to one. */
const title = computed(() =>
  props.taxonCount && overall.value
    ? `How well recorded ${overall.value.title} are here`
    : 'How well recorded this area is',
);
</script>

<template>
  <section class="px-4 pt-3.5 pb-4" aria-labelledby="stats-recording">
    <div class="flex items-center justify-between gap-3">
      <h3 id="stats-recording" class="font-sans text-xs font-medium text-muted">
        {{ title }}
      </h3>
      <DotTag>Experimental</DotTag>
    </div>

    <InlineAlert v-if="error" class="mt-2.5" kind="unknown" @retry="emit('retry')">
      The recording scale could not be loaded.
    </InlineAlert>

    <div v-else-if="!recording || !overall" class="mt-2.5" role="status" aria-label="Loading how well recorded it is">
      <SkeletonBlock width="60%" height="1.5rem" />
      <SkeletonBlock class="mt-2" width="75%" height="0.875rem" />
      <SkeletonBlock class="mt-3.5" height="0.875rem" />
      <SkeletonBlock class="mt-7" width="90%" height="0.75rem" />
    </div>

    <template v-else>
      <p class="mt-1.5 font-display text-xl">{{ RECORDING_LABELS[overall.step] }}</p>
      <p class="mt-0.5 text-sm text-muted">{{ speciesFoundText(overall) }}</p>
      <RecordingMeter class="mt-3" :step="overall.step" is-large />
      <p class="mt-1 flex justify-between text-xs text-subtle" aria-hidden="true">
        <span>Not well recorded</span><span>Well recorded</span>
      </p>
      <p class="mt-3 text-xs leading-relaxed text-subtle">
        For the {{ full(recording.hex.widthKm) }} km hexagon dashed on the map ({{
          roundedArea(recording.hex.areaKm2)
        }}), not the {{ roundedArea(cellAreaKm2) }} cell. It covers all records since 1990, whatever dates or sources
        you filter by. Checked against surveys of birds, plants and moths only.
      </p>
    </template>
  </section>
</template>
