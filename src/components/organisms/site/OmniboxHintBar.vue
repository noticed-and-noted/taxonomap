<script setup lang="ts">
/**
 * The header search's foot of keyboard hints: what Enter does now and the modifier shortcuts that apply, then the
 * arrows at the right. Only where there is likely a keyboard: from 640 px, with hover.
 */
import KeyHint from '~/components/atoms/KeyHint.vue';
import PanelFoot from '~/components/atoms/PanelFoot.vue';

defineProps<{
  /** What Enter does for the highlighted row. */
  enterLabel: string;
  /** Whether Cmd/Ctrl-Enter opens the previewed result's About page. */
  canOpenAbout: boolean;
  /** Where Cmd/Ctrl-Shift-Enter switches to ("Places" or "Species"), when it applies. */
  switchLabel?: string | undefined;
}>();

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const modifierKey = isMac ? '⌘' : 'Ctrl';
</script>

<template>
  <PanelFoot class="hint-bar" aria-hidden="true">
    <span class="hint"><KeyHint keys="↵" />{{ enterLabel }}</span>
    <span v-if="canOpenAbout" class="hint"><KeyHint :keys="modifierKey" /><KeyHint keys="↵" />About</span>
    <span v-if="switchLabel" class="hint"
      ><KeyHint :keys="modifierKey" /><KeyHint keys="⇧" /><KeyHint keys="↵" />{{ switchLabel }}</span
    >
    <template #hints>
      <span class="hint"><KeyHint keys="↑" /><KeyHint keys="↓" /></span>
    </template>
  </PanelFoot>
</template>

<style scoped>
/* Doubled, to win over the foot's own display whichever stylesheet loads last. */
.hint-bar.hint-bar {
  display: none;
}

.hint {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-right: 0.375rem;
}

@media (min-width: 640px) and (hover: hover) {
  .hint-bar.hint-bar {
    display: flex;
  }
}
</style>
