<script setup lang="ts">
/** How the world stands: how much of each continent is held, what the world is doing, and which countries fight. */
import { computed } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import { hasStep, noticeLevel, WORLD_STEPS } from '~/lib/patient-zero/response';
import { percentText } from '~/lib/patient-zero/score';
import { continentHoldings, countryName, countryPlaces, heldCountries } from '~/lib/patient-zero/territory';
import type { Game, Table } from '~/lib/patient-zero/types';

const props = defineProps<{ game: Game; table: Table }>();

const LEVELS = {
  fighting: { label: 'Fighting', colour: 'var(--danger)' },
  watching: { label: 'Searching ships', colour: 'var(--accent)' },
  calm: { label: 'Hasn’t noticed', colour: 'var(--text-subtle)' },
} as const;

const continents = computed(() =>
  continentHoldings(props.game, props.table).toSorted((left, right) => right.holding.share - left.holding.share),
);
const countries = computed(() => {
  const places = countryPlaces(props.table.world);
  return [...heldCountries(props.game, props.table.world)]
    .map((code) => ({
      ...{ code, name: countryName(code).replace(/^the /, ''), level: noticeLevel(props.game, code) },
      held: places.get(code)!.filter((index) => props.game.population[index]! > 0).length,
      notice: props.game.notice[code] ?? 0,
    }))
    .toSorted((left, right) => right.notice - left.notice || right.held - left.held);
});
</script>

<template>
  <div class="space-y-5">
    <section aria-labelledby="outbreak-continents">
      <h3 id="outbreak-continents" class="text-xs font-medium text-muted">Continents</h3>
      <ul class="mt-1.5 space-y-1.5 text-sm">
        <li
          v-for="{ id, name, holding } in continents"
          :key="id"
          class="grid grid-cols-[7rem_1fr_4.5rem] items-center gap-2"
        >
          {{ name }}
          <span class="h-1.5 overflow-clip rounded-sm bg-surface-3" aria-hidden="true">
            <span class="block h-full bg-(--ramp-4)" :style="{ width: `${holding.share * 100}%` }" />
          </span>
          <span class="text-right whitespace-nowrap text-muted tabular-nums">{{ percentText(holding.share) }}</span>
        </li>
      </ul>
    </section>
    <section aria-labelledby="outbreak-steps">
      <h3 id="outbreak-steps" class="text-xs font-medium text-muted">What the world does as its alarm rises</h3>
      <ol class="mt-1.5 space-y-1 text-sm">
        <li
          v-for="(step, index) in WORLD_STEPS"
          :key="step.from"
          class="flex gap-2"
          :class="hasStep(game.alarm, index as 0 | 1 | 2) ? 'text-danger' : 'text-muted'"
        >
          <span class="w-6 text-right tabular-nums">{{ step.from }}</span>
          <span>{{ step.name }}{{ hasStep(game.alarm, index as 0 | 1 | 2) ? ' (now)' : '' }}</span>
        </li>
      </ol>
    </section>
    <section aria-labelledby="outbreak-countries">
      <h3 id="outbreak-countries" class="text-xs font-medium text-muted">Countries you live in</h3>
      <ul class="mt-1.5 divide-y divide-border text-sm">
        <li v-for="{ code, name, level, held } in countries" :key="code" class="flex items-center gap-2 py-1.5">
          <span class="min-w-0 flex-1 truncate">{{ name }}</span>
          <span class="text-xs text-subtle tabular-nums">{{ held }} {{ held === 1 ? 'cell' : 'cells' }}</span>
          <DotTag :dot="LEVELS[level].colour">{{ LEVELS[level].label }}</DotTag>
        </li>
      </ul>
    </section>
  </div>
</template>
