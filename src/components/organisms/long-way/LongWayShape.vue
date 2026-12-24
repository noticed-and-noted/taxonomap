<script setup lang="ts">
/** The shape the traveller is in: what its weight, tiredness and company are doing, and what it has learnt. */
import { computed } from 'vue';
import { conditions } from '~/lib/long-way/condition';
import { lessonOf } from '~/lib/long-way/powers';
import type { Game, Journey } from '~/lib/long-way/types';

const props = defineProps<{ game: Game; journey: Journey }>();

const lines = computed(() => [
  ...conditions(props.game, props.journey),
  ...props.game.lessons.map(lessonOf).map(({ name, note }) => ({ label: name, note: `${note}.` })),
]);
</script>

<template>
  <ul v-if="lines.length" class="space-y-1 border-t border-border pt-3 text-sm text-muted" aria-label="Your shape">
    <li v-for="{ label, note } in lines" :key="label">
      <strong class="font-medium text-text">{{ label }}.</strong> {{ note }}
    </li>
  </ul>
</template>
