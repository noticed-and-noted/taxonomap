<script setup lang="ts">
/**
 * Kingdom to Species, all seven in full across the row over the list: the rank the list holds is underlined, the ones
 * above it go back up to that level, and the ones below are faded, since they can't be reached from here.
 */
import { displayName, type TreeNode } from '~/lib/tree/model';
import type { RankStep } from '~/lib/tree/ranks';

defineProps<{ steps: readonly RankStep[] }>();
const emit = defineEmits<{ go: [node: TreeNode] }>();

/** What a passed rank's button says to a screen reader. */
const backLabel = (step: RankStep) =>
  `Back to the ${step.label.toLowerCase()} level, in ${step.lister ? displayName(step.lister) : ''}`;
</script>

<template>
  <nav aria-label="Rank of the groups listed" class="rank-track">
    <div class="rungs">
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
          {{ step.label }}
          <span class="sr-only">, listed now</span>
        </span>
        <span v-else class="rung rung-disabled" aria-disabled="true">{{ step.label }}</span>
      </template>
    </div>
  </nav>
</template>

<style scoped>
/* The type follows the panel's width, so all seven fit the narrowest. */
.rank-track {
  flex: none;
  container-type: inline-size;
  border-bottom: 1px solid var(--border);
}

.rungs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 2.75rem;
  padding: 0 0.625rem;
}

.rung {
  display: flex;
  flex: none;
  align-items: center;
  height: 100%;
  padding: 0 0.125rem;
  font-size: clamp(0.6875rem, 3.2cqi, 0.8125rem);
  white-space: nowrap;
}

.rung-passed {
  color: var(--text-muted);
  transition: color var(--dur-fast) var(--ease);
}

.rung-passed:hover {
  color: var(--text);
}

.rung-current {
  box-shadow: inset 0 -3px 0 var(--accent);
  color: var(--text);
  font-weight: 500;
}

/* Faded on purpose: these ranks can't be reached from here, and say so with aria-disabled too. */
.rung-disabled {
  color: color-mix(in srgb, var(--text-subtle) 75%, transparent);
}
</style>
