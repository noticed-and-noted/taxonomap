<script setup lang="ts">
/** The end of a run: the score, the picture of the question that ended it, and ways to challenge a friend or go again. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useCousinCard, type EndedRun } from '~/composables/useCousinCard';
import { challengeResult, dilemma, streakWords } from '~/lib/closer-cousin/words';

const props = defineProps<{ run: EndedRun; streakToBeat: number | null; best: number }>();
const emit = defineEmits<{ restart: [] }>();

const { cardUrl, fileName, url, outcome, sendChallenge } = useCousinCard(props.run);

const comparison = computed(() => challengeResult(props.run.streak, props.streakToBeat));
</script>

<template>
  <section class="run-end" aria-label="Your run">
    <a v-if="cardUrl" :href="cardUrl" :download="fileName" class="card-link">
      <img :src="cardUrl" :alt="`A picture to share: ${dilemma(run.round)}`" width="1080" height="1350" />
    </a>
    <div class="min-w-0">
      <p class="font-display text-3xl">{{ streakWords(run.streak) }}</p>
      <p class="mt-1 text-muted">
        <template v-if="comparison">{{ comparison }}</template>
        <template v-if="best">Your best is {{ best }}.</template>
      </p>
      <div class="mt-4 flex flex-wrap gap-2">
        <button type="button" class="action bg-accent font-medium text-accent-contrast" @click="sendChallenge">
          <UiIcon name="share" /> Challenge a friend
        </button>
        <button type="button" class="action outlined" @click="emit('restart')">
          <UiIcon name="reset" /> Play again
        </button>
        <a v-if="cardUrl" :href="cardUrl" :download="fileName" class="action outlined">
          <UiIcon name="download" /> Save picture
        </a>
      </div>
      <p class="mt-3 text-sm text-muted" role="status">
        <template v-if="outcome === 'copied'">Copied. Paste it to a friend: they’ll get the same questions.</template>
        <template v-else-if="outcome === 'failed'">
          That couldn’t be shared. Copy this link instead: <span class="break-all">{{ url }}</span>
        </template>
        <template v-else>They’ll get the same questions, in the same order.</template>
      </p>
    </div>
  </section>
</template>

<style scoped>
.run-end {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.card-link {
  flex: none;
  width: 8.5rem;
}

.card-link img {
  width: 100%;
  height: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.action {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: var(--radius);
}

.outlined {
  border: 1px solid var(--border-strong);
}

.outlined:hover {
  background: var(--surface-3);
}

@media (max-width: 479.98px) {
  .card-link {
    display: none;
  }
}
</style>
