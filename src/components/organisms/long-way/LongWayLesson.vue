<script setup lang="ts">
/** Part of the way there: something learnt, to choose from three. It lasts for the rest of the run. */
import { lessonOf } from '~/lib/long-way/powers';
import type { Game } from '~/lib/long-way/types';
import LongWayChoice from './LongWayChoice.vue';

defineProps<{ game: Game }>();
defineEmits<{ learn: [index: number] }>();
</script>

<template>
  <section aria-label="Something learnt">
    <h2 class="font-display text-xl">The way has taught you something</h2>
    <p class="mt-1 text-muted">What was it? You keep it for the rest of the way.</p>
    <ul class="mt-4 space-y-2">
      <li v-for="(id, index) in game.offers" :key="id">
        <LongWayChoice :label="lessonOf(id).name" :note="lessonOf(id).note" @click="$emit('learn', index)" />
      </li>
    </ul>
  </section>
</template>
