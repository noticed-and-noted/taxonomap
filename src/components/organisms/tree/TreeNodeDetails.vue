<script setup lang="ts">
/**
 * The selected (or focused) group in the tree: its photo, names, count by the chosen metric, share of its siblings,
 * and links. Compact, for the phone sheet's bar: a small photo and a one-line title, without the scientific name or links.
 */
import { computed, useTemplateRef } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import PhotoLightbox from '~/components/organisms/photos/PhotoLightbox.vue';
import TreeNodeLinks from '~/components/organisms/tree/TreeNodeLinks.vue';
import { RANK_BY_CODE } from '~/lib/data/ranks';
import { compact, full, percent, RANK_LABELS } from '~/lib/format';
import type { UsableImage } from '~/lib/gbif';
import type { TreeNode } from '~/lib/tree/model';

const props = defineProps<{
  node: TreeNode;
  /** The group's lead photo, once found. */
  photo: UsableImage | null;
  /** From the pick until the photo has drawn (or there turns out to be none). */
  isPhotoLoading: boolean;
  metric: 'records' | 'species';
  /** The node's share of its siblings' total, 0 to 1, by the chosen metric. */
  share: number;
  isCompact?: boolean;
}>();
const emit = defineEmits<{ 'photo-settled': [] }>();

const LARGEST_TITLE_PX = 26;
const SMALLEST_TITLE_PX = 18;
const COMPACT_TITLE_PX = 20;
/** Room beside the photo and the rank pill, and a generous guess at a serif character's width. */
const TITLE_ROOM_PX = 230;
const CHARACTER_WIDTH_EM = 0.55;

const lightbox = useTemplateRef<InstanceType<typeof PhotoLightbox>>('lightbox');

const isRoot = computed(() => props.node.rank === 'ROOT');
const title = computed(() => props.node.common ?? props.node.name);
const count = computed(() => (props.metric === 'records' ? props.node.records : props.node.species));
const countNoun = computed(() => {
  if (props.metric === 'species') return 'species';
  return count.value === 1 ? 'record' : 'records';
});
const parentName = computed(() => {
  const parent = props.node.parent;
  return parent ? (parent.common ?? parent.name) : null;
});

/** Long names shrink so the title and its rank pill share a line; past the smallest size they wrap. */
const titleSize = computed(() => {
  if (props.isCompact) return `${COMPACT_TITLE_PX}px`;
  const fitted = Math.floor(TITLE_ROOM_PX / (title.value.length * CHARACTER_WIDTH_EM));
  return `${Math.max(SMALLEST_TITLE_PX, Math.min(LARGEST_TITLE_PX, fitted))}px`;
});
</script>

<template>
  <div class="flex items-stretch" :class="isCompact ? 'gap-3' : 'gap-3.5'">
    <div
      class="photo relative grid shrink-0 place-items-center overflow-hidden rounded-md bg-photo"
      :class="isCompact ? 'size-14' : 'min-h-24 w-24'"
    >
      <SkeletonBlock v-if="isPhotoLoading" height="100%" class="absolute inset-0" label="Loading photo" />
      <template v-if="photo">
        <ThumbImage
          :key="photo.url"
          :image="photo"
          size="200x"
          class="absolute inset-0 size-full object-cover"
          @loaded="emit('photo-settled')"
          @broken="emit('photo-settled')"
        />
        <!-- Stops the phone sheet's drag handling, which would otherwise capture the tap. -->
        <button
          type="button"
          class="enlarge absolute inset-0 cursor-zoom-in rounded-[inherit] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--focus)]"
          :aria-label="`Enlarge photo of ${title}`"
          @pointerdown.stop
          @click="lightbox?.open(0)"
        ></button>
        <PhotoLightbox
          ref="lightbox"
          :images="[photo]"
          :name="title"
          :taxon="node.rank === 'ROOT' ? undefined : { key: node.key, rank: RANK_BY_CODE[node.rank] }"
        />
      </template>
      <img
        v-else-if="isRoot"
        src="/images/blue-marble.webp"
        alt=""
        title="The Blue Marble, Apollo 17 (NASA, public domain)"
        class="absolute inset-0 size-full object-cover"
      />
      <span v-else-if="!isPhotoLoading" class="text-center text-xs text-subtle">No photo</span>
    </div>
    <div class="flex min-w-0 flex-1 flex-col justify-center">
      <div class="flex min-w-0 items-center gap-2.5">
        <h2
          class="min-w-0 font-display leading-tight"
          :class="isCompact ? 'truncate' : '[overflow-wrap:anywhere]'"
          :style="{ fontSize: titleSize }"
        >
          {{ title }}
        </h2>
        <span v-if="!isRoot" class="shrink-0 rounded-sm bg-surface-2 px-2 py-px text-xs text-muted">
          {{ RANK_LABELS[node.rank] }}
        </span>
      </div>
      <p v-if="node.common && !isCompact" class="sci-name mt-0.5 text-muted">{{ node.name }}</p>
      <!-- From 768px the stats strip under the details carries the figures. -->
      <p v-if="isCompact" class="mt-0.5 truncate text-[0.8125rem] text-muted">
        <span class="font-medium tabular-nums text-text" :title="full(count)">{{ compact(count) }}</span>
        {{ countNoun }}
        <template v-if="parentName"
          ><span aria-hidden="true"> · </span>{{ percent(share) }} of {{ parentName }}</template
        >
      </p>
    </div>
  </div>
  <TreeNodeLinks v-if="!isRoot && !isCompact" :node="node" />
</template>

<style scoped>
/* The house photo hover, as on the other photos that open the lightbox: a frame and a slight zoom. */
.photo :deep(img) {
  transition: transform var(--dur-fast) var(--ease);
}

/* Inset, since the box clips an outer frame. */
.enlarge:hover {
  box-shadow: inset 0 0 0 1px var(--border-strong);
}

.photo:has(.enlarge:hover) :deep(img) {
  transform: scale(1.1);
}
</style>
