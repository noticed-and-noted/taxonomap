<script lang="ts">
import { ref } from 'vue';

import { $mode } from '~/stores/mode';

/**
 * True for the frame after a mode change made while a side panel was out: the new mode's panel then takes the old
 * one's place at once rather than sliding in. Shared by every panel, as one mode's panel leaves as the next's arrives.
 */
const isSwappingOpenPanel = ref(false);

$mode.listen(() => {
  // The page still shows the old mode here: Vue patches after the change.
  if (!document.querySelector('.side-panel:not(.collapsed)')) return;
  isSwappingOpenPanel.value = true;
  requestAnimationFrame(() => (isSwappingOpenPanel.value = false));
});
</script>

<script setup lang="ts">
/**
 * Desktop (≥768px): 400px right SidePanel. Mobile: BottomSheet.
 * `collapsible`: on desktop, closing slides the panel aside to a strip
 * instead of removing it; `open` asks for it back. Its tab emits `collapse`, its close button `close`.
 * `tabLabel` (with collapsible): a word written up the tucked panel's tab.
 * `subtitle`: small details after the title. `flush`: the body neither pads nor scrolls, so the content can
 * keep parts in place and scroll the rest itself. `mapGlance`: each change drops a phone's tall sheet to half height.
 */
import { onBeforeUnmount, onMounted } from 'vue';
import type { SubtitlePart } from '~/components/atoms/PanelSubtitle.vue';
import BottomSheet from './BottomSheet.vue';
import SidePanel from './SidePanel.vue';
import { SIDE_PANEL_QUERY } from '~/lib/breakpoints';

defineProps<{
  title: string;
  open: boolean;
  collapsible?: boolean;
  tabLabel?: string;
  subtitle?: readonly SubtitlePart[] | undefined;
  flush?: boolean;
  mapGlance?: number | undefined;
}>();
const emit = defineEmits<{ close: []; collapse: []; open: [] }>();

const desktop = ref(true);
let mediaQuery: MediaQueryList | undefined;
/**
 * Swapping layouts remounts the panel's content, which would close a modal dialog inside it (the photo lightbox).
 * The dialog covers the page anyway, so the swap waits until it closes.
 */
function update() {
  if (document.querySelector('dialog[open]')) return;
  desktop.value = !!mediaQuery?.matches;
}

onMounted(() => {
  mediaQuery = window.matchMedia(SIDE_PANEL_QUERY);
  update();
  mediaQuery.addEventListener('change', update);
  // `close` doesn't bubble, so listen in the capture phase.
  document.addEventListener('close', update, true);
});
onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', update);
  document.removeEventListener('close', update, true);
});
</script>

<template>
  <SidePanel
    v-if="desktop && collapsible"
    :instant="isSwappingOpenPanel"
    :title="title"
    open
    collapsible
    :collapsed="!open"
    closable
    :tab-label="tabLabel"
    :subtitle="subtitle"
    :flush="flush"
    @close="emit('close')"
    @collapse="emit('collapse')"
    @expand="emit('open')"
  >
    <template v-if="$slots.top" #top><slot name="top" /></template>
    <template v-if="$slots.leading" #leading><slot name="leading" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <slot />
  </SidePanel>
  <SidePanel
    v-else-if="desktop"
    :instant="isSwappingOpenPanel"
    :title="title"
    :subtitle="subtitle"
    :flush="flush"
    :open="open"
    @close="emit('close')"
  >
    <template v-if="$slots.top" #top><slot name="top" /></template>
    <template v-if="$slots.leading" #leading><slot name="leading" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <slot />
  </SidePanel>
  <BottomSheet
    v-else
    :title="title"
    :subtitle="subtitle"
    :flush="flush"
    :open="open"
    :map-glance="mapGlance"
    @close="emit('close')"
  >
    <template v-if="$slots.top" #top><slot name="top" /></template>
    <template v-if="$slots.leading" #leading><slot name="leading" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <slot />
  </BottomSheet>
</template>
