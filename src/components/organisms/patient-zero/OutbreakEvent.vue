<script setup lang="ts">
/** Something that turned up between turns, with two ways to take it. */
import { choiceText, eventOf } from '~/lib/patient-zero/events';

defineProps<{ id: string }>();
defineEmits<{ choose: [index: 0 | 1] }>();
</script>

<template>
  <section aria-labelledby="outbreak-event" class="rounded-lg border border-border-strong bg-surface-2 p-4">
    <h2 id="outbreak-event" class="font-display text-xl">{{ eventOf(id).title }}</h2>
    <p class="mt-1 text-sm text-muted">{{ eventOf(id).text }}</p>
    <div class="mt-3 grid gap-2">
      <button
        v-for="(choice, index) in eventOf(id).choices"
        :key="choice.label"
        type="button"
        class="rounded-md border border-border-strong bg-surface px-3 py-2.5 text-left hover:bg-surface-3"
        @click="$emit('choose', index as 0 | 1)"
      >
        <span class="block font-medium">{{ choice.label }}</span>
        <span class="block text-xs text-muted">{{ choiceText(choice) }}</span>
      </button>
    </div>
  </section>
</template>
