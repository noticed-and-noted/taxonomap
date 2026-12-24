<script setup lang="ts">
/** How a battle ended: who took the turf, round by round, and the result to send back. */
import { computed } from 'vue';
import type { Battle, Round, Tally } from '~/lib/turf-war/battle';
import { CONTESTS } from '~/lib/turf-war/cards';
import { type Face, faceName } from '~/lib/turf-war/faces';
import { bragLine, resultHeadline, resultWords } from '~/lib/turf-war/words';
import TurfField from './TurfField.vue';
import TurfShare from './TurfShare.vue';

const props = defineProps<{
  battle: Battle;
  rounds: readonly Round[];
  score: Tally;
  fragment: string;
  faces: ReadonlyMap<number, Face>;
}>();

/** The next moves on offer. */
defineSlots<{ actions(): unknown }>();

const nameOf = (speciesKey: number) => faceName(props.faces.get(speciesKey));
const brag = computed(() => bragLine(props.rounds, props.score.winner, nameOf));
const words = computed(() => resultWords(props.battle, props.rounds, props.score, brag.value));
</script>

<template>
  <section aria-labelledby="result-title" class="text-center">
    <h2 id="result-title" class="font-display text-3xl">{{ resultHeadline(battle, score) }}</h2>
    <p class="mt-1 text-lg tabular-nums">
      {{ battle.home.town }} {{ score.home }}–{{ score.away }} {{ battle.away.town }}
    </p>
    <p v-if="brag" class="mt-1 text-sm text-muted">{{ brag }}</p>

    <TurfField
      class="mt-5"
      :contests="battle.contests"
      :rounds="rounds"
      :home-town="battle.home.town"
      :away-town="battle.away.town"
    />

    <div class="mt-5 flex flex-wrap justify-center gap-2"><slot name="actions" /></div>
    <TurfShare class="mt-6 text-left" action="Share the result" :words="words" :fragment="fragment" />

    <table class="rounds">
      <caption class="sr-only">
        Round by round
      </caption>
      <thead>
        <tr>
          <th scope="col">Round</th>
          <th scope="col">{{ battle.home.town }}</th>
          <th scope="col">{{ battle.away.town }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="round in rounds" :key="round.contest">
          <th scope="row">{{ CONTESTS[round.contest].label }}</th>
          <td :class="{ won: round.winner === 'home' }">
            {{ nameOf(round.home.speciesKey) }} <span class="tabular-nums">{{ round.homeScore }}</span>
          </td>
          <td :class="{ won: round.winner === 'away' }">
            {{ nameOf(round.away.speciesKey) }} <span class="tabular-nums">{{ round.awayScore }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.rounds {
  width: 100%;
  max-width: 42rem;
  margin: 1.5rem auto 0;
  font-size: 0.8125rem;
  text-align: left;
}

.rounds th,
.rounds td {
  padding: 0.5rem;
  border-bottom: 1px solid var(--border);
  color: var(--text-muted);
  font-weight: 400;
  vertical-align: top;
}

.rounds td.won {
  color: var(--text);
  font-weight: 600;
}
</style>
