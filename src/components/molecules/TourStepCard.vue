<script setup lang="ts">
/**
 * One step of a tour, for `Spotlight`'s card: its title and words, then a foot holding where you are (the count and a
 * pip per step) and the buttons, so every step has them in the same place. Skip goes on the last step, where Next is
 * Done.
 */
import { computed } from 'vue';

const props = defineProps<{
  title: string;
  /** The heading's id, which the spotlight's dialog is labelled by. */
  titleId: string;
  /** Counted from 0. */
  index: number;
  total: number;
  canGoBack: boolean;
}>();
const emit = defineEmits<{ back: []; next: []; skip: [] }>();

const isLast = computed(() => props.index === props.total - 1);
</script>

<template>
  <div class="px-4 pt-4 pb-3.5">
    <h2 :id="titleId" class="font-display text-lg">{{ title }}</h2>
    <p class="mt-1 text-sm leading-relaxed text-muted"><slot /></p>
  </div>
  <div class="tour-foot">
    <span class="tabular-nums">{{ index + 1 }} of {{ total }}</span>
    <span class="pips" aria-hidden="true">
      <span v-for="pip in total" :key="pip" class="pip" :class="{ reached: pip <= index + 1 }" />
    </span>
    <span class="ml-auto flex items-center gap-1.5">
      <button v-if="!isLast" type="button" class="tour-btn quiet" @click="emit('skip')">Skip</button>
      <button v-if="canGoBack" type="button" class="tour-btn" @click="emit('back')">Back</button>
      <button type="button" class="tour-btn primary" @click="emit('next')">{{ isLast ? 'Done' : 'Next' }}</button>
    </span>
  </div>
</template>

<style scoped>
/* The pips give way first, so the buttons never run out of room. */
.pips {
  display: flex;
  gap: 3px;
  min-width: 0;
}

.pip {
  flex: 0 1 0.875rem;
  min-width: 0.25rem;
  height: 3px;
  border-radius: 2px;
  background: var(--border-strong);
}

.pip.reached {
  background: var(--accent);
}

/* In a narrow card the count says it; the pips would crowd the buttons. */
@container (max-width: 20.5rem) {
  .pips {
    display: none;
  }
}
</style>
