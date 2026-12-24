<script setup lang="ts">
/** A stop: what can be eaten here, at what odds, and who else was recorded here this month. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { monthName, monthOn } from '~/lib/long-way/calendar';
import { sentenceName } from '~/lib/long-way/encounters';
import type { Table } from '~/lib/long-way/game';
import { danger, dangerWord, presentIn } from '~/lib/long-way/stop';
import type { Game, StopOption } from '~/lib/long-way/types';
import LongWayChoice from './LongWayChoice.vue';
import LongWaySpeciesPhoto from './LongWaySpeciesPhoto.vue';

const props = defineProps<{ game: Game; table: Table }>();
defineEmits<{ spend: [index: number] }>();

const SHOWN_HUNTERS = 3;
const ICONS = { blind: 'search', rest: 'arrow-down', food: 'search' } as const;

const month = computed(() => monthOn(props.table.journey, props.game.day));
const speciesOf = (option: StopOption) => props.table.wildlife.species.find((food) => food.key === option.speciesKey);

/** Who might turn up, in a sentence. */
const company = computed(() => {
  const { wildlife } = props.table;
  const around = [
    ...presentIn(wildlife, 'hunter', props.game.cell, month.value),
    ...presentIn(wildlife, 'thief', props.game.cell, month.value),
  ].map((species) => sentenceName(species.english));
  if (around.length === 0) return `Nothing that troubles you was recorded here in ${monthName(month.value)}.`;
  const names = around.slice(0, SHOWN_HUNTERS).join(', ');
  const more = around.length > SHOWN_HUNTERS ? ` and ${around.length - SHOWN_HUNTERS} more` : '';
  return `Also recorded here in ${monthName(month.value)}: ${names}${more}.`;
});
const risk = computed(() => dangerWord(danger(props.table.wildlife, props.game.cell, month.value)));
</script>

<template>
  <section aria-label="This stop">
    <h2 class="font-display text-xl first-letter:uppercase">{{ table.world.name(game.cell) }}</h2>
    <p class="mt-1 text-sm text-muted">
      <strong class="font-medium text-text">{{ risk }}.</strong> {{ company }}
    </p>
    <ul class="mt-3 space-y-2">
      <li v-for="(option, index) in game.options" :key="option.label">
        <LongWayChoice
          :label="option.label"
          :note="option.note"
          :gain="option.energy ? `+${option.energy}` : undefined"
          :odds="option.kind === 'rest' ? undefined : `${Math.round(option.chance * 100)}%`"
          @click="$emit('spend', index)"
        >
          <LongWaySpeciesPhoto v-if="speciesOf(option)" :species="speciesOf(option)!" class="size-14" />
          <span v-else class="grid size-14 shrink-0 place-items-center rounded-sm bg-surface-3 text-muted">
            <UiIcon :name="ICONS[option.kind]" class="size-5" />
          </span>
        </LongWayChoice>
      </li>
    </ul>
  </section>
</template>
