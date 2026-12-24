<script setup lang="ts">
/** The turns taken, latest first: how near each came (a meter and words), and which way its records and month point. */
import { computed } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import UiIcon, { type IconName } from '~/components/atoms/UiIcon.vue';
import { compact, MONTH_NAMES } from '~/lib/format';
import { CORRECT, monthDirection, recordsDirection, type Direction, type Guess } from '~/lib/range-reveal/guess';
import { LINEAGE_RANKS, type Puzzle } from '~/lib/range-reveal/puzzles';

const props = defineProps<{
  guesses: readonly Guess[];
  puzzle: Puzzle;
  commonNameOf: (key: number) => string | undefined;
}>();

/** A sign beside a guess: an arrow towards the answer, and what it means. */
interface Sign {
  icon: IconName;
  text: string;
}

const RECORDS_SIGNS: Record<Direction, Sign> = {
  up: { icon: 'arrow-up', text: 'the answer has more' },
  down: { icon: 'arrow-down', text: 'the answer has fewer' },
  same: { icon: 'check', text: 'about the same' },
};
const MONTH_SIGNS: Record<Direction, Sign> = {
  up: { icon: 'arrow-right', text: 'the answer’s is later' },
  down: { icon: 'arrow-left', text: 'the answer’s is earlier' },
  same: { icon: 'check', text: 'the same month' },
};

const STEPS = LINEAGE_RANKS.map((rank, place) => ({ rank, place }));

/** "Same order: Passeriformes (Perching Birds)". */
function sharedText({ closeness, sharedKey, sharedName }: Guess): string {
  if (closeness === CORRECT) return 'The answer';
  const rank = LINEAGE_RANKS[closeness];
  if (!rank || sharedKey === null) return 'Not even the same kingdom';
  const commonName = props.commonNameOf(sharedKey);
  return `Same ${rank}: ${sharedName}${commonName ? ` (${commonName})` : ''}`;
}

function signsOf(guess: Guess): Sign[] {
  if (guess.closeness === CORRECT) return [];
  const records = RECORDS_SIGNS[recordsDirection(guess, props.puzzle)];
  const signs = [{ icon: records.icon, text: `${compact(guess.records)} records, ${records.text}` }];
  if (guess.month !== null) {
    const month = MONTH_SIGNS[monthDirection(guess.month, props.puzzle)];
    signs.push({ icon: month.icon, text: `Busiest in ${MONTH_NAMES[guess.month - 1]}, ${month.text}` });
  }
  return signs;
}

const rows = computed(() =>
  props.guesses
    .map((guess, index) => ({
      guess,
      turn: index + 1,
      isSkipped: guess.key === null,
      shared: sharedText(guess),
      signs: signsOf(guess),
    }))
    .reverse(),
);
</script>

<template>
  <section aria-label="Your guesses">
    <ListSection class="head" title="Your guesses" />
    <ol class="flex flex-col gap-2" reversed>
      <li v-for="{ guess, turn, isSkipped, shared, signs } in rows" :key="turn" class="turn">
        <span class="number" aria-hidden="true">{{ turn }}</span>
        <p v-if="isSkipped" class="text-sm text-muted">{{ guess.name }}</p>
        <div v-else class="min-w-0">
          <p class="truncate text-sm font-medium">
            {{ guess.name }}
            <span v-if="guess.name !== guess.scientificName" class="sci-name ml-1 text-xs font-normal text-subtle">{{
              guess.scientificName
            }}</span>
          </p>
          <div class="meter" aria-hidden="true">
            <span v-for="{ rank, place } in STEPS" :key="rank" :class="{ filled: place <= guess.closeness }"></span>
          </div>
          <p class="text-sm" :class="guess.closeness === CORRECT ? 'text-text' : 'text-muted'">{{ shared }}</p>
          <ul v-if="signs.length" class="mt-1 space-y-0.5 text-xs text-muted">
            <li v-for="sign in signs" :key="sign.text" class="flex items-center gap-1.5">
              <UiIcon :name="sign.icon" size="0.875rem" class="text-text" />{{ sign.text }}
            </li>
          </ul>
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
/* In line with the cards below it. */
.head {
  padding: 0 0 0.375rem;
}

.turn {
  display: grid;
  grid-template-columns: 1.25rem minmax(0, 1fr);
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.number {
  color: var(--text-subtle);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

/* Kingdom to genus, filled as far as the guess shares the answer's groups. */
.meter {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 2px;
  margin: 0.5rem 0 0.375rem;
}

.meter span {
  height: 0.375rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
}

.meter .filled {
  background: var(--ramp-4);
}
</style>
