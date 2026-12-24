<script setup lang="ts">
/** A Year Zero round's answer: the year it stopped on, how close the guess came, and what happened there. */
import UiIcon from '~/components/atoms/UiIcon.vue';
import { aboutPath } from '~/lib/species/links';
import type { Round } from '~/lib/year-zero/daily';
import { spreadLink } from '~/lib/year-zero/links';
import { gradeOf, missInWords, pointsFor, type PlayedRound } from '~/lib/year-zero/scoring';

defineProps<{ round: Round; played: PlayedRound; isLast: boolean }>();
const emit = defineEmits<{ next: [] }>();
</script>

<template>
  <div>
    <p class="text-sm text-muted">It stopped on</p>
    <p class="font-display text-5xl tabular-nums">{{ round.stopYear }}</p>
    <p class="mt-2" role="status">
      <span aria-hidden="true">{{ gradeOf(played).mark }}</span>
      {{ gradeOf(played).words }}<template v-if="missInWords(played)">: {{ missInWords(played) }}</template
      >. <strong class="font-medium tabular-nums">{{ pointsFor(played) }} points</strong>
    </p>
    <p class="mt-3 text-sm text-muted">{{ round.puzzle.story }}</p>
    <ul class="mt-3 space-y-1 text-sm">
      <li>
        <a :href="spreadLink(round.puzzle, round.stopYear)" class="answer-link">
          Watch it spread on the map <UiIcon name="arrow-right" size="1rem" />
        </a>
      </li>
      <li>
        <a :href="aboutPath(round.puzzle.key)" class="answer-link">
          About the {{ round.puzzle.commonName.toLowerCase() }} <UiIcon name="arrow-right" size="1rem" />
        </a>
      </li>
    </ul>
    <button
      type="button"
      class="mt-4 min-h-11 w-full rounded-md bg-accent px-4 font-medium text-accent-contrast"
      @click="emit('next')"
    >
      {{ isLast ? 'See your result' : 'Next species' }}
    </button>
  </div>
</template>

<style scoped>
.answer-link {
  display: inline-flex;
  min-height: 2.75rem;
  align-items: center;
  gap: 0.25rem;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.answer-link:hover {
  color: var(--accent);
}

@media (min-width: 768px) and (pointer: fine) {
  .answer-link {
    min-height: 1.75rem;
  }
}
</style>
