<script setup lang="ts">
/**
 * Where the tree is, on one line: the page's title at the top of the tree, else a button up a level and the path, each
 * step a way back. A path too long for the line folds its middle into "…", which opens it out to scroll sideways.
 */
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';

import KeyHint from '~/components/atoms/KeyHint.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useBoxSize } from '~/composables/useBoxSize';
import { displayName, type TreeNode } from '~/lib/tree/model';
import { foldPath, pathSteps } from '~/lib/tree/path';
import { countLine } from '~/lib/tree/ranks';

const props = defineProps<{
  focus: TreeNode;
  /** Shows that Esc goes up a level, where there are keys to press. */
  hasKeyHint?: boolean;
}>();
const emit = defineEmits<{ go: [node: TreeNode]; up: [] }>();

const bar = ref<HTMLElement>();
const { width: barWidth } = useBoxSize(bar);
const list = useTemplateRef<HTMLElement>('list');
/** The button up a level, with its key hint. */
const UP_BUTTON_PX = 72;

const isOpenedOut = ref(false);
const steps = computed(() => pathSteps(props.focus));
const folded = computed(() =>
  isOpenedOut.value ? { before: steps.value, after: [] } : foldPath(steps.value, barWidth.value - UP_BUTTON_PX),
);

/** Shows the whole path, from its start, with focus on the first step that was folded away. */
async function openOut() {
  isOpenedOut.value = true;
  await nextTick();
  list.value?.querySelectorAll('button')[folded.value.before.length ? 1 : 0]?.focus();
}

watch(
  () => props.focus,
  () => (isOpenedOut.value = false),
);
</script>

<template>
  <div ref="bar" class="h-11 shrink-0">
    <div v-if="!focus.parent" class="flex h-full items-center gap-3.5" :class="{ 'justify-between': !hasKeyHint }">
      <h1 id="tree-h" class="font-display text-2xl">Tree of Life</h1>
      <p class="text-[0.8125rem] text-muted">{{ countLine(focus.children ?? []) }}</p>
    </div>

    <div v-else class="-ml-2 flex h-full items-center">
      <h1 id="tree-h" class="sr-only">Tree of Life</h1>
      <button
        type="button"
        class="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-md"
        @click="emit('up')"
      >
        <UiIcon name="chevron-left" size="1.375rem" />
        <span class="sr-only">Up to {{ displayName(focus.parent) }}</span>
        <KeyHint v-if="hasKeyHint" aria-hidden="true" keys="esc" class="mr-1.5" />
      </button>
      <nav aria-label="Tree position" class="min-w-0 flex-1 text-sm">
        <ol ref="list" class="flex items-center" :class="{ 'overflow-x-auto overscroll-contain': isOpenedOut }">
          <template v-for="(part, partName) in folded" :key="partName">
            <li v-if="partName === 'after' && part.length" class="flex shrink-0 items-center">
              <button type="button" class="step min-w-11" aria-label="Show the levels between" @click="openOut">
                …
              </button>
              <span class="text-subtle" aria-hidden="true">›</span>
            </li>
            <li
              v-for="step in part"
              :key="step.node.key"
              class="flex items-center"
              :class="step.node === focus && !isOpenedOut ? 'min-w-0' : 'shrink-0'"
            >
              <span v-if="step.node === focus" aria-current="location" class="truncate px-1.5 font-medium">
                <span :class="{ 'sci-name': step.isScientific }">{{ step.label }}</span>
              </span>
              <template v-else>
                <button
                  type="button"
                  class="step truncate"
                  :class="{ 'max-w-32': folded.after.length || isOpenedOut }"
                  @click="emit('go', step.node)"
                >
                  <span :class="{ 'sci-name': step.isScientific }">{{ step.label }}</span>
                </button>
                <span class="text-subtle" aria-hidden="true">›</span>
              </template>
            </li>
          </template>
        </ol>
      </nav>
    </div>
  </div>
</template>

<style scoped>
.step {
  height: 2.75rem;
  padding: 0 0.375rem;
  color: var(--text-muted);
  white-space: nowrap;
  transition: color var(--dur-fast) var(--ease);
}

.step:hover {
  color: var(--text);
}
</style>
