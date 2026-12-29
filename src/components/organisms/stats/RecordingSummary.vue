<script setup lang="ts">
/**
 * How well recorded one group is in a hexagon: a step on the scale from "not well recorded" to "well recorded", over
 * the species found. It never gives an estimated number of species. The default slot says what the rating covers.
 */
import { useId } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import RecordingMeter from '~/components/atoms/RecordingMeter.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import type { UiErrorKind } from '~/lib/gbif';
import type { GroupRating } from '~/lib/richness/recording';
import { RECORDING_LABELS, speciesFoundText } from '~/lib/stats/wording';

defineProps<{
  title: string;
  /** Undefined while it loads. */
  rating: GroupRating | undefined;
  error: UiErrorKind | null;
}>();
const emit = defineEmits<{ retry: [] }>();

const titleId = useId();
</script>

<template>
  <section class="px-4 pt-3.5 pb-4" :aria-labelledby="titleId">
    <div class="flex items-center justify-between gap-3">
      <h3 :id="titleId" class="font-sans text-xs font-medium text-muted">{{ title }}</h3>
      <DotTag>Experimental</DotTag>
    </div>

    <InlineAlert v-if="error" class="mt-2.5" kind="unknown" @retry="emit('retry')">
      The recording scale could not be loaded.
    </InlineAlert>

    <div v-else-if="!rating" class="mt-2.5" role="status" aria-label="Loading how well recorded it is">
      <SkeletonBlock width="60%" height="1.5rem" />
      <SkeletonBlock class="mt-2" width="75%" height="0.875rem" />
      <SkeletonBlock class="mt-3.5" height="0.875rem" />
      <SkeletonBlock class="mt-7" width="90%" height="0.75rem" />
    </div>

    <template v-else>
      <p class="mt-1.5 font-display text-xl">{{ RECORDING_LABELS[rating.step] }}</p>
      <p class="mt-0.5 text-sm text-muted">{{ speciesFoundText(rating) }}</p>
      <RecordingMeter class="mt-3" :step="rating.step" is-large />
      <p class="mt-1 flex justify-between text-xs text-subtle" aria-hidden="true">
        <span>Not well recorded</span><span>Well recorded</span>
      </p>
      <div class="mt-3 text-xs leading-relaxed text-subtle"><slot /></div>
    </template>
  </section>
</template>
