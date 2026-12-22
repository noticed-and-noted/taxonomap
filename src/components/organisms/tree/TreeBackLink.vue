<script setup lang="ts">
/**
 * The installed app's way out of the tree, back to the page before it, as there is no browser to go back with. A
 * circle at the left of the phone's floating bar, or the left end of the docked one; whatever it stands beside makes
 * room with `--back-room` (TreePhoneLayout), which is nothing in a browser.
 */
import { useStore } from '@nanostores/vue';

import UiIcon from '~/components/atoms/UiIcon.vue';
import { $treeReturnPath } from '~/stores/tree-return';

defineProps<{ isDocked: boolean }>();

const returnPath = useStore($treeReturnPath);
</script>

<template>
  <a :href="returnPath" class="tree-back" :class="{ docked: isDocked }" aria-label="Leave the Tree of Life">
    <UiIcon name="arrow-left" size="1.25rem" />
  </a>
</template>

<style scoped>
.tree-back {
  position: absolute;
  bottom: max(0.75rem, env(safe-area-inset-bottom));
  left: var(--header-gap);
  /* Over the bar, which docks under it. */
  z-index: 22;
  display: none;
  place-items: center;
  width: 3.5rem;
  height: 3.5rem;
  border: 1px solid var(--border);
  border-radius: 1.75rem;
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--text);
  transition-duration: var(--dur);
  transition-property: bottom, left, height, border-radius, background-color;
  transition-timing-function: var(--ease);
}

/* The docked bar's own rule shows above it. */
.tree-back.docked {
  bottom: 0;
  left: 0;
  height: calc(var(--tree-bar) - 1px);
  padding-bottom: env(safe-area-inset-bottom);
  border-color: transparent;
  border-radius: 0;
  background: var(--surface-2);
  box-shadow: none;
}

@media (display-mode: standalone) {
  .tree-back {
    display: grid;
  }
}
</style>
