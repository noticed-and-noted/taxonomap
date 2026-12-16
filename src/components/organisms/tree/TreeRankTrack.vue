<script setup lang="ts">
/**
 * Kingdom to Species as a track over the sidebar's list: the rank the list holds is marked,
 * the ranks above it go back up to that level, and the ones out of reach are faded.
 */
import type { RankStep } from '~/lib/tree/ranks';
import type { TreeNode } from '~/lib/tree/model';

defineProps<{ steps: readonly RankStep[] }>();
const emit = defineEmits<{ go: [node: TreeNode] }>();

/** What a passed rank's button says to a screen reader. */
const backLabel = (step: RankStep) =>
  `Back to the ${step.label.toLowerCase()} level, in ${step.lister?.common ?? step.lister?.name}`;
</script>

<template>
  <nav aria-label="Rank of the groups listed" class="flex gap-[3px]">
    <template v-for="step in steps" :key="step.rank">
      <button
        v-if="step.state === 'passed' && step.lister"
        type="button"
        class="rung rung-passed"
        :aria-label="backLabel(step)"
        @click="emit('go', step.lister)"
      >
        {{ step.label }}
      </button>
      <span v-else-if="step.state === 'current'" class="rung rung-current" aria-current="step">
        {{ step.label }}<span class="sr-only">, listed now</span>
      </span>
      <span v-else class="rung rung-disabled" aria-disabled="true">{{ step.label }}</span>
    </template>
  </nav>
</template>

<style scoped>
.rung {
  flex: 1 1 auto;
  min-width: 0;
  padding-bottom: 6px;
  box-shadow: inset 0 -3px 0 var(--border-strong);
  font-size: 0.8125rem;
  line-height: 1.4;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rung-passed {
  color: var(--text);
  transition:
    color var(--dur-fast) var(--ease),
    box-shadow var(--dur-fast) var(--ease);
}

.rung-passed:hover {
  color: var(--accent);
  box-shadow: inset 0 -3px 0 var(--accent);
}

.rung-current {
  color: color-mix(in srgb, var(--accent) 85%, var(--text));
  font-weight: 500;
  box-shadow: inset 0 -3px 0 var(--accent);
}

/* Faded on purpose: these ranks can't be reached from here, and say so with aria-disabled too. */
.rung-disabled {
  color: color-mix(in srgb, var(--text-subtle) 55%, transparent);
  box-shadow: inset 0 -3px 0 color-mix(in srgb, var(--border) 60%, transparent);
}
</style>
