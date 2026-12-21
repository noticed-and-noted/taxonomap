<script setup lang="ts">
/**
 * The actions of an open species row, behind a "more" button in its header: View records, Show on the map and About.
 * The list opens as a sheet over the row's details, under its header (the row is its positioned ancestor; the
 * header is 2.875rem tall), which stays visible with the button that closes it again. Escape, a press outside
 * or focus leaving closes it.
 */
import { ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import RowMenuItem from '~/components/molecules/RowMenuItem.vue';
import RowMenuSheet from '~/components/molecules/RowMenuSheet.vue';
import RowMenuToggle from '~/components/molecules/RowMenuToggle.vue';
import { useDismiss } from '~/composables/useDismiss';

defineProps<{
  name: string;
  /** The species' page. */
  href: string;
  /** Whether the map is already filtered to just this species, which Show on the map would do. */
  isOnMap: boolean;
}>();
const emit = defineEmits<{ records: []; show: [] }>();

const root = ref<HTMLElement>();
const toggle = ref<InstanceType<typeof RowMenuToggle>>();
const isOpen = ref(false);

useDismiss(root, () => (isOpen.value = false));

/** Closes the list, handing focus back to the "more" button. */
function close() {
  isOpen.value = false;
  toggle.value?.focus();
}

/** Runs an action and closes the list. */
function choose(action: () => void) {
  action();
  close();
}

/** Focus leaving the menu (Tab elsewhere) closes it. */
function onFocusOut(event: FocusEvent) {
  if (!root.value?.contains(event.relatedTarget as Node | null)) isOpen.value = false;
}
</script>

<template>
  <!-- -mr-2 lines the button up with the search band's filter button above (measured: the open row would otherwise sit 8px left of it). -->
  <div ref="root" class="-mr-2 shrink-0" @focusout="onFocusOut">
    <RowMenuToggle ref="toggle" :label="`Actions for ${name}`" :is-open="isOpen" @click="isOpen = !isOpen" />

    <RowMenuSheet :is-open="isOpen" :label="`Actions for ${name}`" class="top-11.5">
      <RowMenuItem icon="list" @click="choose(() => emit('records'))">
        View records
        <template #trailing><UiIcon name="chevron-right" size="1rem" /></template>
      </RowMenuItem>
      <div class="mx-1.5 my-1 h-px bg-border" role="separator"></div>
      <RowMenuItem
        icon="globe"
        :class="{ 'cursor-default text-subtle hover:bg-transparent': isOnMap }"
        :aria-disabled="isOnMap || undefined"
        @click="isOnMap || choose(() => emit('show'))"
      >
        Show on the map
        <template v-if="isOnMap" #trailing>
          <span class="rounded-full bg-surface-3 px-2 py-0.5 text-xs text-muted">Already showing</span>
        </template>
      </RowMenuItem>
      <RowMenuItem icon="info" :href="href">About {{ name }}</RowMenuItem>
    </RowMenuSheet>
  </div>
</template>
