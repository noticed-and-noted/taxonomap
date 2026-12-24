<script setup lang="ts">
/** A stop: what can be eaten here, at what odds, and who else was recorded here this month. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { pluralise } from '~/lib/format';
import { monthName, monthOn } from '~/lib/long-way/calendar';
import { sentenceName } from '~/lib/long-way/encounters';
import type { Table } from '~/lib/long-way/game';
import { danger, dangerWord, presentIn } from '~/lib/long-way/stop';
import type { Game, StopOption } from '~/lib/long-way/types';
import LongWayChoice from './LongWayChoice.vue';
import LongWayShape from './LongWayShape.vue';
import LongWaySpeciesPhoto from './LongWaySpeciesPhoto.vue';

const props = defineProps<{ game: Game; table: Table }>();
defineEmits<{ spend: [index: number]; leave: [] }>();

const SHOWN_HUNTERS = 3;
/** Risk worth showing in red. */
const RISKY = 0.25;
const ICONS = { blind: 'search', rest: 'arrow-down', food: 'search', join: 'arrow-right' } as const;

const isMeal = ({ kind }: StopOption) => kind === 'food' || kind === 'blind';
const percent = (share: number) => `${Math.round(share * 100)}%`;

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

/** What each thing done here costs in time, and how long any company will wait. */
const pace = computed(() => {
  const { game, table } = props;
  const days = `${table.journey.stopDays} ${pluralise(table.journey.stopDays, 'day')}`;
  const wait = game.company
    ? ` Your ${table.journey.company!.word} waits for ${game.patience} more ${pluralise(game.patience, 'thing')}.`
    : '';
  const meals = game.options.some(isMeal)
    ? ', and each meal draws more notice'
    : '. There is nothing for you to eat here';
  return `Each thing you do takes ${days}${meals}.${wait}`;
});
</script>

<template>
  <section aria-label="This stop">
    <h2 class="font-display text-xl first-letter:uppercase">{{ table.world.name(game.cell) }}</h2>
    <p class="mt-1 text-sm text-muted">
      <strong class="font-medium text-text">{{ risk }}.</strong> {{ company }}
    </p>
    <p class="mt-1 text-sm text-muted">{{ pace }}</p>
    <ul class="mt-3 space-y-2">
      <li v-for="(option, index) in game.options" :key="option.label">
        <LongWayChoice
          :label="option.label"
          :note="option.note"
          :gain="option.energy ? `+${option.energy}` : undefined"
          :odds="isMeal(option) ? percent(option.chance) : undefined"
          :is-risky="option.risk >= RISKY"
          :risk="isMeal(option) && option.risk ? `${percent(option.risk)} risk` : undefined"
          @click="$emit('spend', index)"
        >
          <LongWaySpeciesPhoto v-if="speciesOf(option)" :species="speciesOf(option)!" class="size-14" />
          <span v-else class="grid size-14 shrink-0 place-items-center rounded-sm bg-surface-3 text-muted">
            <UiIcon :name="ICONS[option.kind]" class="size-5" />
          </span>
        </LongWayChoice>
      </li>
    </ul>
    <div class="sticky -bottom-4 bg-surface py-3 md:static">
      <button
        type="button"
        class="w-full rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast"
        @click="$emit('leave')"
      >
        Set off
      </button>
    </div>
    <LongWayShape :game="game" :journey="table.journey" />
  </section>
</template>
