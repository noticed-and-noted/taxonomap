<script setup lang="ts">
/**
 * The open group's sub-groups as blocks filling the box (lib/tree/blocks): solid fills with an ink that reads on each,
 * every block big enough to press. Pressing one opens its group; the block or strip for the groups too small to draw
 * hands over to the list. On desktop the blocks are finer, and the one under the pointer lights its row in the list.
 */
import { computed, ref, type StyleValue } from 'vue';

import UiIcon from '~/components/atoms/UiIcon.vue';
import { useBoxSize } from '~/composables/useBoxSize';
import { compact, percent } from '~/lib/format';
import { DESKTOP_BLOCKS, layoutBlocks, nameSize, PHONE_BLOCKS, type TreeBlock } from '~/lib/tree/blocks';
import { colourOf, inkOn, tintOf } from '~/lib/tree/colours';
import { groupTotal, type TreeMetric } from '~/lib/tree/groups';
import { displayName, type TreeNode } from '~/lib/tree/model';
import { smallerGroups } from '~/lib/tree/ranks';

const props = withDefaults(
  defineProps<{
    focus: TreeNode;
    /** Bumped whenever the (non-reactive) tree is mutated. */
    version: number;
    metric: TreeMetric;
    selectedKey: number | null;
    loadingKey: number | null;
    /** The group under the pointer, here or in the list. */
    hoverKey?: number | null;
    isDesktop?: boolean;
  }>(),
  { hoverKey: null, isDesktop: false },
);
const emit = defineEmits<{
  pick: [node: TreeNode];
  rest: [groups: readonly TreeNode[]];
  hover: [key: number | null];
}>();

/** The type is set in rem, so it follows the reading text size. */
const ROOT_FONT_PX = 16;
/** Gap between neighbouring blocks. */
const GAP_PX = 2;
/** A block this wide or wider has room for the larger name. */
const ROOMY_WIDTH_PX = 150;
const COSY_WIDTH_PX = 84;
/** What a name's lines and the share under it take, to clip a long name at a whole line. */
const NAME_LINE_PX = 17;
const SHARE_AND_PADDING_PX = 32;
/** A desktop block this wide has room for the count beside the share. */
const COUNT_WIDTH_PX = 112;

const box = ref<HTMLElement>();
const { width, height } = useBoxSize(box);

const scale = computed(() => (props.isDesktop ? DESKTOP_BLOCKS : PHONE_BLOCKS));
const blocks = computed(() => {
  void props.version;
  return layoutBlocks(props.focus, props.metric, { width: width.value, height: height.value }, scale.value);
});

/** The least a strip may be to say of what its groups are, then to say its share is theirs together, with an arrow. */
const STRIP_RANK_PX = 190;
const STRIP_WHOLE_PX = 250;

const isStrip = (block: TreeBlock) => Boolean(block.rest) && block.width > block.height * 3;
const blockKey = (block: TreeBlock) => (block.rest ? `rest-${block.node.key}` : block.node.key);

/** Blocks inside another are a shade lighter, and so is one that stands for several groups. */
function fillOf(block: TreeBlock): string {
  const colour = colourOf(block.rest?.[0] ?? block.node);
  return tintOf(colour, block.depth + (block.rest ? 1 : 0));
}

function styleOf(block: TreeBlock): StyleValue {
  const fill = fillOf(block);
  const nameLines = Math.max(1, Math.floor((block.height - SHARE_AND_PADDING_PX) / NAME_LINE_PX));
  return {
    left: `${block.left + GAP_PX / 2}px`,
    top: `${block.top + GAP_PX / 2}px`,
    width: `${block.width - GAP_PX}px`,
    height: `${block.height - GAP_PX}px`,
    background: fill,
    color: inkOn(fill),
    '--name-lines': nameLines,
    '--open-header': `${scale.value.headerHeight}px`,
    ...(props.isDesktop && { fontSize: `${nameSize(block) / ROOT_FONT_PX}rem` }),
  };
}

/** The name's size on a phone, by the block's room. */
function sizeClass(block: TreeBlock) {
  if (props.isDesktop) return undefined;
  if (block.width >= ROOMY_WIDTH_PX) return 'text-[1.0625rem]';
  return block.width >= COSY_WIDTH_PX ? 'text-sm' : 'tight text-xs';
}

/** "3 more" in a block, "141 smaller families" where there's room to say of what. */
const nameOf = (block: TreeBlock) => {
  if (!block.rest) return displayName(block.node);
  return isStrip(block) && block.width >= STRIP_RANK_PX ? smallerGroups(block.rest) : `${block.rest.length} more`;
};

/** "82.7M · 6.6%" in a desktop block with the room, else the share alone. */
const figureOf = (block: TreeBlock) => {
  const share = percent(block.share);
  if (isStrip(block) && block.width >= STRIP_WHOLE_PX) return `${share} together`;
  const hasRoom = props.isDesktop && block.depth === 0 && !block.isOpen && !block.rest && block.width >= COUNT_WIDTH_PX;
  return hasRoom ? `${compact(block.node[props.metric])} · ${share}` : share;
};

const isLit = (block: TreeBlock) => !block.rest && block.node.key === props.hoverKey;

const labelOf = (block: TreeBlock) => {
  const share = `${percent(block.share)} of ${props.metric}`;
  return block.rest
    ? `${smallerGroups(block.rest)} in ${displayName(block.node)}, ${share} together`
    : `${displayName(block.node)}, ${share}`;
};

/** The rest of the open group is in the list; the rest of a block inside it means opening that block's group. */
function onPick(block: TreeBlock) {
  if (block.rest && block.node === props.focus) emit('rest', block.rest);
  else emit('pick', block.node);
}
</script>

<template>
  <div
    ref="box"
    class="relative size-full select-none"
    role="group"
    :aria-label="`Blocks of ${displayName(focus)}, sized by ${metric}: ${compact(groupTotal(focus, metric))} in all`"
  >
    <button
      v-for="block in blocks"
      :key="blockKey(block)"
      type="button"
      class="block"
      :class="[
        sizeClass(block),
        {
          open: block.isOpen,
          strip: isStrip(block),
          lit: isLit(block),
          picked: !block.rest && block.node.key === selectedKey,
          'animate-pulse': !block.rest && block.node.key === loadingKey,
        },
      ]"
      :style="styleOf(block)"
      :aria-current="!block.rest && block.node.key === selectedKey ? 'true' : undefined"
      @click="onPick(block)"
      @pointerenter="emit('hover', block.rest ? null : block.node.key)"
      @pointerleave="emit('hover', null)"
    >
      <span class="sr-only">{{ labelOf(block) }}</span>
      <span class="name" aria-hidden="true">{{ nameOf(block) }}</span>
      <span class="share" aria-hidden="true">{{ figureOf(block) }}</span>
      <UiIcon
        v-if="isStrip(block) && block.width >= STRIP_WHOLE_PX"
        name="chevron-right"
        size="1.125rem"
        class="ml-auto"
      />
    </button>
  </div>
</template>

<style scoped>
.block {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0.375rem 0.5rem;
  overflow: hidden;
  border-radius: var(--radius-sm);
  text-align: left;
  transition:
    top var(--dur) var(--ease),
    left var(--dur) var(--ease),
    width var(--dur) var(--ease),
    height var(--dur) var(--ease);
}

.block:focus-visible {
  outline-offset: -3px;
  outline-color: currentColor;
}

/* Enough for a ten-letter name whole; a longer one is hyphenated. */
.tight {
  padding-inline: 0.3125rem;
}

/* An open block names itself on one line over the blocks inside it. */
.open {
  flex-direction: row;
  justify-content: space-between;
  gap: 0.5rem;
  line-height: calc(var(--open-header) - 0.75rem);
}

.strip {
  flex-direction: row;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

/* Lit by the pointer here or on its row; nothing else dims. */
.lit {
  box-shadow: inset 0 0 0 2px currentColor;
}

/* Two rings, so it shows on every fill: the block's ink inside the page's own colour. */
.picked {
  box-shadow:
    inset 0 0 0 2px var(--text),
    inset 0 0 0 4px var(--bg);
}

.name {
  display: -webkit-box;
  flex: none;
  max-width: 100%;
  overflow: hidden;
  font-weight: 500;
  line-height: 1.2;
  overflow-wrap: anywhere;
  hyphens: auto;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: var(--name-lines);
}

.open .name {
  flex: 0 1 auto;
  line-height: inherit;
  -webkit-line-clamp: 1;
}

.share {
  flex: none;
  font-size: 0.75rem;
  line-height: 1.25;
}

.open .share {
  line-height: inherit;
}
</style>
