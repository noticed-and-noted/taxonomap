<script setup lang="ts">
/** What points buy: the next trait in each line, and things to do once. */
import { computed } from 'vue';
import { actCost, ACTS, canAct } from '~/lib/patient-zero/acts';
import { nextIn, TRAIT_LINES } from '~/lib/patient-zero/traits';
import type { ActId, Game, TraitId } from '~/lib/patient-zero/types';

const props = defineProps<{ game: Game }>();
defineEmits<{ evolve: [id: TraitId]; perform: [id: ActId] }>();

const lines = computed(() =>
  TRAIT_LINES.map((line) => ({
    ...{ name: line.name, steps: line.traits, next: nextIn(line, props.game.traits) },
    owned: line.traits.filter(({ id }) => props.game.traits.includes(id)).length,
  })),
);
</script>

<template>
  <div class="space-y-4">
    <section v-for="line in lines" :key="line.name" :aria-label="line.name">
      <h3 class="flex items-center justify-between text-xs font-medium text-muted">
        {{ line.name }}
        <span class="flex gap-1" role="img" :aria-label="`${line.owned} of ${line.steps.length} evolved`">
          <span
            v-for="(step, index) in line.steps"
            :key="step.id"
            class="h-1.5 w-5 rounded-sm"
            :class="index < line.owned ? 'bg-(--ramp-4)' : 'bg-surface-3'"
            :title="step.name"
          />
        </span>
      </h3>
      <button
        v-if="line.next"
        type="button"
        class="offer"
        :disabled="line.next.cost > game.points"
        @click="$emit('evolve', line.next.id)"
      >
        <span class="min-w-0 flex-1">
          <span class="block font-medium">{{ line.next.name }}</span>
          <span class="block text-xs text-muted">{{ line.next.effect }}</span>
        </span>
        <span class="cost">{{ line.next.cost }} <span class="unit">points</span></span>
      </button>
      <p v-else class="mt-1.5 text-sm text-muted">Fully evolved.</p>
    </section>
    <section aria-label="Do it once">
      <h3 class="text-xs font-medium text-muted">Do it once</h3>
      <button
        v-for="act in ACTS"
        :key="act.id"
        type="button"
        class="offer"
        :disabled="!canAct(game, act)"
        @click="$emit('perform', act.id)"
      >
        <span class="min-w-0 flex-1">
          <span class="block font-medium">{{ act.name }}</span>
          <span class="block text-xs text-muted">
            {{ act.id === 'swarm' && game.isSwarming ? 'You are swarming until the turn ends' : act.effect }}
          </span>
        </span>
        <span class="cost">{{ actCost(game, act) }} <span class="unit">points</span></span>
      </button>
    </section>
  </div>
</template>

<style scoped>
.offer {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  margin-top: 0.375rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  text-align: left;
}

.offer:hover:enabled {
  background: var(--surface-2);
}

.offer:disabled {
  border-color: var(--border);
  border-style: dashed;
  cursor: not-allowed;
}

.offer:disabled .cost {
  color: var(--text-subtle);
}

.cost {
  font-weight: 500;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.unit {
  display: block;
  color: var(--text-subtle);
  font-size: 0.75rem;
  font-weight: 400;
}
</style>
