<script setup lang="ts">
/** The foot of the panel: what happened this year, then either a choice to make or the years to let pass. */
import { computed } from 'vue';
import { choose, incomeOf, toldOf, wait, type Game } from '~/lib/rewild/game';

const props = defineProps<{ game: Game }>();
defineEmits<{ move: [move: string]; run: [] }>();

const news = computed(() => props.game.news.filter(({ year, kind }) => year === props.game.year && kind !== 'back'));

const ABOUT: Readonly<Record<string, string>> = {
  livestock: 'A farmer blames your {name} for three dead animals.',
  poachers: 'Someone is setting snares, and your {name} are walking into them.',
  cattle: 'A neighbour is short of grazing and wants yours for the summer.',
  film: 'A film crew wants to get close to your {name}.',
  loggers: 'A sawmill has noticed how well your {name} have grown.',
};

const options = computed(() =>
  (props.game.choice?.rule.effects ?? []).map((effect, index) => {
    const money = effect.money ?? 0;
    return {
      ...{ index, money },
      label: 'label' in effect ? effect.label : '',
      isAffordable: props.game.money + money >= 0,
    };
  }),
);
</script>

<template>
  <div class="turn">
    <div role="status" class="news">
      <p v-for="item in news" :key="item.text" :class="{ 'is-loss': item.kind === 'lost' }">{{ item.text }}</p>
    </div>
    <section v-if="game.choice" aria-labelledby="rewild-choice">
      <h2 id="rewild-choice" class="font-display text-xl">{{ game.choice.rule.title }}</h2>
      <p class="mt-1">{{ toldOf(ABOUT[game.choice.rule.id]!, game.choice.subject) }}</p>
      <div class="mt-3 grid grid-cols-2 gap-2">
        <button
          v-for="option in options"
          :key="option.index"
          type="button"
          class="rounded-md border border-border-strong px-3 py-2.5 text-left hover:bg-surface-2 disabled:opacity-50"
          :disabled="!option.isAffordable"
          @click="$emit('move', choose(option.index))"
        >
          <span class="block font-medium">{{ option.label }}</span>
          <span class="text-sm text-muted">
            <template v-if="option.money < 0">Costs £{{ -option.money }}k</template>
            <template v-else-if="option.money > 0">Brings in £{{ option.money }}k</template>
            <template v-else>Free</template>
          </span>
        </button>
      </div>
    </section>
    <div v-else class="flex items-center gap-2">
      <p class="mr-auto leading-tight">
        <span class="font-display text-2xl tabular-nums">£{{ game.money }}k</span>
        <span class="block text-xs text-muted tabular-nums">£{{ incomeOf(game) }}k more next year</span>
      </p>
      <button
        type="button"
        class="rounded-md border border-border px-3 py-2.5 hover:bg-surface-2"
        title="Up to five years, stopping if something happens"
        @click="$emit('run')"
      >
        Let it run
      </button>
      <button
        type="button"
        class="rounded-md bg-accent px-4 py-2.5 font-medium text-accent-contrast"
        @click="$emit('move', wait())"
      >
        Next year
      </button>
    </div>
  </div>
</template>

<style scoped>
.turn {
  padding: 0.875rem 1rem;
  padding-bottom: max(0.875rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
  background: var(--surface);
}

.news {
  max-height: 7.5rem;
  overflow-y: auto;
  font-size: 0.875rem;
}

.news:not(:empty) {
  margin-bottom: 0.75rem;
}

.is-loss {
  color: var(--danger);
}
</style>
