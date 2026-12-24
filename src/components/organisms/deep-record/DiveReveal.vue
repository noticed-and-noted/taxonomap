<script setup lang="ts">
/** After a question: how deep the answer went, what lay deeper, and every answer that would have fitted. */
import { computed, onMounted, useTemplateRef } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import { useLeadPhotos } from '~/composables/useLeadPhotos';
import { formatDate } from '~/lib/dates';
import { FIRST_YEAR, type AnswerFile } from '~/lib/deep-record/answers';
import type { DiveResult } from '~/lib/deep-record/dive';
import { recordsLink } from '~/lib/deep-record/map-link';
import { PLACES, type Question } from '~/lib/deep-record/questions';
import { full, pluralise } from '~/lib/format';

const { question, result, file } = defineProps<{
  question: Question;
  result: DiveResult;
  file: AnswerFile;
  isLast: boolean;
  isLoading: boolean;
}>();
const emit = defineEmits<{ next: [] }>();

/** How many of the least-recorded answers to show off. */
const DEEPEST_SHOWN = 3;

const place = computed(() => (question.country ? `in ${PLACES[question.country].name}` : 'worldwide'));
const deepest = computed(() => file.answers.slice(-DEEPEST_SHOWN).reverse());
const deeperCount = computed(() => file.answers.filter(([, , , records]) => records < result.answer!.records).length);
const standing = computed(() =>
  deeperCount.value
    ? `${full(deeperCount.value)} of the ${full(file.answers.length)} answers go deeper.`
    : 'Nothing goes deeper. That’s the seabed.',
);

const { images, isPending } = useLeadPhotos(() =>
  result.answer ? [{ key: result.answer.key, rank: 'SPECIES' as const }] : [],
);

const nextButton = useTemplateRef('nextButton');
onMounted(() => nextButton.value?.focus());
</script>

<template>
  <div>
    <p class="text-sm text-muted">Name {{ question.prompt }}</p>
    <div v-if="result.answer" class="mt-3 flex items-center gap-4">
      <SpeciesThumb
        class="size-20"
        :image="images.get(result.answer.key)"
        :pending="isPending(result.answer.key)"
        :name="result.answer.name"
      />
      <div class="min-w-0" role="status">
        <h2 class="font-display text-2xl">{{ result.answer.name }}</h2>
        <p v-if="result.answer.name !== result.answer.scientificName" class="sci-name text-muted">
          {{ result.answer.scientificName }}
        </p>
        <p class="mt-1 font-medium">{{ full(result.depth) }} m deeper</p>
      </div>
    </div>
    <div v-else class="mt-3" role="status">
      <h2 class="font-display text-2xl">No dive this time</h2>
    </div>

    <p v-if="result.answer" class="mt-3 text-muted">
      {{ full(result.answer.records) }} {{ pluralise(result.answer.records, 'record') }} {{ place }} since
      {{ FIRST_YEAR }}. {{ standing }}
      <a class="text-text underline" :href="recordsLink(result.answer.key, question)">See them on the map</a>
    </p>

    <h3 class="mt-5 text-sm font-medium text-muted">The deepest answers</h3>
    <ul class="mt-1">
      <li v-for="[key, name, , records] in deepest" :key="key" class="answer">
        <a class="min-w-0 truncate underline" :href="recordsLink(key, question)">{{ name }}</a>
        <span class="shrink-0 tabular-nums text-muted">{{ full(records) }}</span>
      </li>
    </ul>
    <details class="mt-3 text-sm">
      <summary class="cursor-pointer text-muted">
        All {{ full(file.answers.length) }} answers <UiIcon name="chevron-down" />
      </summary>
      <ul class="mt-2 max-h-72 overflow-y-auto pr-2" tabindex="0" aria-label="All answers, most recorded first">
        <li v-for="[key, name, , records] in file.answers" :key="key" class="answer">
          <span class="min-w-0 truncate">{{ name }}</span>
          <span class="shrink-0 tabular-nums text-muted">{{ full(records) }}</span>
        </li>
      </ul>
      <p class="mt-2 text-subtle">
        GBIF records with a location, counted on {{ formatDate(file.counted, 'd') }}. Fossils, zoo animals and garden
        plants are left out.
      </p>
    </details>

    <button
      ref="nextButton"
      type="button"
      class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-5 font-medium text-accent-contrast"
      :aria-disabled="isLoading"
      @click="emit('next')"
    >
      {{ isLast ? 'See your dive' : 'Next question' }}
      <UiIcon name="arrow-right" />
    </button>
  </div>
</template>

<style scoped>
.answer {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding-block: 0.25rem;
}
</style>
