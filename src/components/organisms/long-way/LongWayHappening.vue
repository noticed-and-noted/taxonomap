<script setup lang="ts">
/** Something happens, and the traveller has to decide. */
import { computed } from 'vue';
import type { Table } from '~/lib/long-way/game';
import type { Happening } from '~/lib/long-way/types';
import LongWayChoice from './LongWayChoice.vue';
import LongWaySpeciesPhoto from './LongWaySpeciesPhoto.vue';

const props = defineProps<{ happening: Happening; table: Table }>();
defineEmits<{ decide: [index: number] }>();

const species = computed(() => props.table.wildlife.species.find((other) => other.key === props.happening.speciesKey));
</script>

<template>
  <section aria-label="Something happens">
    <div class="flex items-start gap-3">
      <LongWaySpeciesPhoto v-if="species" :species="species" class="size-20" />
      <div>
        <h2 class="font-display text-xl">{{ happening.title }}</h2>
        <p class="mt-1 text-muted">{{ happening.text }}</p>
      </div>
    </div>
    <ul class="mt-4 space-y-2">
      <li v-for="(choice, index) in happening.choices" :key="choice.label">
        <LongWayChoice
          :label="choice.label"
          :note="choice.hint"
          :odds="choice.chance === undefined ? undefined : `${Math.round(choice.chance * 100)}%`"
          @click="$emit('decide', index)"
        />
      </li>
    </ul>
  </section>
</template>
