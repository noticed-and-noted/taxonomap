<script setup lang="ts">
/** Deep Record, the daily rarity game: the water column beside the day's dive. */
import { computed } from 'vue';
import DiveGauge from '~/components/organisms/deep-record/DiveGauge.vue';
import DiveIntro from '~/components/organisms/deep-record/DiveIntro.vue';
import DiveQuestion from '~/components/organisms/deep-record/DiveQuestion.vue';
import DiveReveal from '~/components/organisms/deep-record/DiveReveal.vue';
import DiveSummary from '~/components/organisms/deep-record/DiveSummary.vue';
import { useDeepDive } from '~/composables/useDeepDive';
import { zoneAt } from '~/lib/deep-record/depth';
import { totalDepth } from '~/lib/deep-record/dive';
import { full } from '~/lib/format';

const { dive, questions, phase, index, file, draft, secondsLeft, loading, error, submit, finishQuestion, goOn } =
  useDeepDive();

const depth = computed(() => totalDepth(dive.value.results));
const isAsking = computed(() => phase.value === 'question' || phase.value === 'reveal');
</script>

<template>
  <div class="dive">
    <DiveGauge :depth="depth" />
    <section class="rounded-lg border border-border bg-surface p-4 sm:p-6" aria-label="Today’s dive">
      <p class="mb-4 flex flex-wrap justify-between gap-x-4 text-sm tabular-nums text-subtle">
        <span
          >Dive {{ dive.number
          }}<template v-if="isAsking">, question {{ index + 1 }} of {{ questions.length }}</template></span
        >
        <span v-if="isAsking">{{ full(depth) }} m, {{ zoneAt(depth) }}</span>
      </p>

      <DiveIntro
        v-if="phase === 'intro'"
        :question-count="questions.length"
        :answered-count="dive.results.length"
        :is-loading="loading"
        @start="goOn"
      />
      <DiveQuestion
        v-else-if="phase === 'question'"
        v-model="draft"
        :question="questions[index]!"
        :is-untimed="dive.isUntimed"
        :seconds-left="secondsLeft"
        :submit="submit"
        @skip="finishQuestion(null)"
      />
      <DiveReveal
        v-else-if="phase === 'reveal'"
        :question="questions[index]!"
        :result="dive.results[index]!"
        :file="file!"
        :is-last="dive.results.length === questions.length"
        :is-loading="loading"
        @next="goOn"
      />
      <DiveSummary v-else :dive="dive" :questions="questions" />

      <p v-if="error" role="alert" class="mt-3 text-sm text-danger">
        The question didn’t load. Check your connection, then press the button again.
      </p>
    </section>
  </div>
</template>

<style scoped>
.dive {
  display: grid;
  grid-template-columns: 6rem minmax(0, 1fr);
  gap: 1rem;
}

@media (max-width: 639px) {
  .dive {
    grid-template-columns: 1.875rem minmax(0, 1fr);
    gap: 0.75rem;
  }
}
</style>
