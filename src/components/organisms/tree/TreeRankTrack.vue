<script setup lang="ts">
/**
 * Kingdom to Species as a row of rank pills over the panel's list, as the house pill tabs look: the rank the list
 * holds is lifted, with how many it lists; the ranks above it go back up to that level; the next one down is faded,
 * and any further ones fold into an ellipsis, since they can't be reached from here.
 */
import { computed } from 'vue';
import { displayName, type TreeNode } from '~/lib/tree/model';
import type { RankStep } from '~/lib/tree/ranks';

const props = defineProps<{
  steps: readonly RankStep[];
  /** How many groups the list holds, shown on its rank. */
  count?: number | undefined;
}>();
const emit = defineEmits<{ go: [node: TreeNode] }>();

const reachable = computed(() => props.steps.filter((step) => step.state !== 'disabled'));
const nextOut = computed(() => props.steps.find((step) => step.state === 'disabled'));
const hasMoreOut = computed(() => props.steps.filter((step) => step.state === 'disabled').length > 1);
const lastCurrent = computed(() => reachable.value.findLast((step) => step.state === 'current'));

/** What a passed rank's button says to a screen reader. */
const backLabel = (step: RankStep) =>
  `Back to the ${step.label.toLowerCase()} level, in ${step.lister ? displayName(step.lister) : ''}`;
</script>

<template>
  <nav aria-label="Rank of the groups listed" class="rank-track">
    <template v-for="step in reachable" :key="step.rank">
      <button
        v-if="step.state === 'passed' && step.lister"
        type="button"
        class="rung rung-passed"
        :aria-label="backLabel(step)"
        @click="emit('go', step.lister)"
      >
        {{ step.label }}
      </button>
      <span v-else class="rung rung-current" aria-current="step">
        {{ step.label }}
        <span v-if="step === lastCurrent && count != null" class="count">{{ count }}</span>
        <span class="sr-only">, listed now</span>
      </span>
    </template>
    <span v-if="nextOut" class="rung rung-disabled" aria-disabled="true">{{ nextOut.label }}</span>
    <span v-if="hasMoreOut" class="rung rung-disabled" aria-hidden="true">…</span>
  </nav>
</template>

<style scoped>
.rank-track {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  height: 2.75rem;
  padding: 0 0.625rem;
  border-bottom: 1px solid var(--border);
}

/* Passed ranks give way first when the row is tight; the current one keeps its name and count. */
.rung {
  display: flex;
  flex: 0 1 auto;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
  height: 1.875rem;
  padding: 0 0.5rem;
  border-radius: var(--radius);
  font-size: 0.8125rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rung-passed {
  display: block;
  line-height: 1.875rem;
  color: var(--text-muted);
  transition:
    background-color var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}

.rung-passed:hover {
  background: var(--surface-2);
  color: var(--text);
}

.rung-current {
  flex-shrink: 0;
  background: var(--surface-3);
  color: var(--text);
}

.count {
  color: var(--text-subtle);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

/* Faded on purpose: these ranks can't be reached from here, and say so with aria-disabled too. */
.rung-disabled {
  flex-shrink: 0;
  color: color-mix(in srgb, var(--text-subtle) 55%, transparent);
}
</style>
