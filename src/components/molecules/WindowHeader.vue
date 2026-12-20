<script setup lang="ts">
/**
 * A window's 44 px title bar: the serif title, then its context after a hairline (the first part muted, the rest
 * fainter), then quiet buttons at the right. The `leading` slot holds a back chevron before the title, `actions`
 * the buttons before the close button, which shows when `closeLabel` is given.
 */
import PanelSubtitle from '~/components/atoms/PanelSubtitle.vue';
import QuietIconButton from './QuietIconButton.vue';

defineProps<{
  title: string;
  /** Small details after the title. */
  subtitle?: readonly string[] | undefined;
  /** The close button's name; without one there is no close button. */
  closeLabel?: string | undefined;
  /** The heading's level, h2 by default. */
  headingTag?: 'h2' | 'h3';
}>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <header class="window-header">
    <slot name="leading" />
    <component :is="headingTag ?? 'h2'" class="title">
      <!-- The subtitle gives way first: the title only truncates when it alone overflows. -->
      <span class="max-w-full shrink-0 truncate">{{ title }}</span>{{ ' ' }}
      <PanelSubtitle v-if="subtitle?.length" :parts="subtitle" />
    </component>
    <slot name="actions" />
    <QuietIconButton v-if="closeLabel" icon="close" :label="closeLabel" @click="emit('close')" />
  </header>
</template>

<style scoped>
/* :where(), so a caller's classes (a sheet's taller bar) win whichever stylesheet loads last. */
:where(.window-header) {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.25rem;
  height: var(--header-height);
  padding: 0 0.375rem 0 1rem;
  border-bottom: 1px solid var(--border);
}

/* A back chevron takes the title's indent. */
.window-header:has(> :first-child:not(.title)) {
  padding-left: 0.375rem;
}

.title {
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 0.625rem;
  min-width: 0;
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1rem;
  font-weight: 400;
  white-space: nowrap;
}
</style>
