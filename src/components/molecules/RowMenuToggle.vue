<script setup lang="ts">
/**
 * The "more" button (three vertical dots) of an open row's actions menu, lit while the menu is open. Its click is
 * the owner's to handle; `focus` hands focus back to it when the menu closes.
 */
import { ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';

defineProps<{
  /** The button's accessible name, such as "Actions for Eurasian Blackbird". */
  label: string;
  isOpen: boolean;
}>();

const button = ref<HTMLButtonElement>();

defineExpose({ focus: () => button.value?.focus() });
</script>

<template>
  <button
    ref="button"
    type="button"
    class="grid size-8 shrink-0 place-items-center rounded-md text-subtle hover:bg-surface-3 hover:text-text max-md:size-11"
    :class="{ 'bg-surface-3 text-text': isOpen }"
    :aria-label="label"
    :aria-expanded="isOpen"
    aria-haspopup="menu"
  >
    <UiIcon name="more" size="1.125rem" />
  </button>
</template>
