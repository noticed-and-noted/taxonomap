<script setup lang="ts">
/** The picked group's photo, which opens the lightbox on all of its photos; Life has the Blue Marble. Size it with classes. */
import { computed } from 'vue';

import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import EnlargeablePhoto from '~/components/organisms/photos/EnlargeablePhoto.vue';
import { RANK_BY_CODE } from '~/lib/data/ranks';
import type { TreeRank } from '~/lib/data/types';
import type { UsableImage } from '~/lib/gbif';
import { displayName, type TreeNode } from '~/lib/tree/model';

const props = defineProps<{
  node: TreeNode;
  photo: UsableImage | null;
  /** The photo is still being looked up. */
  isPending: boolean;
}>();

const isRoot = computed(() => props.node.rank === 'ROOT');
</script>

<template>
  <!-- Over the phone bar's own button, which the rest of the bar presses. -->
  <span class="block shrink-0 overflow-hidden" :class="{ 'relative z-1': photo && !isRoot }">
    <img
      v-if="isRoot"
      src="/images/blue-marble.webp"
      alt=""
      title="The Blue Marble, Apollo 17 (NASA, public domain)"
      class="size-full object-cover"
    />
    <EnlargeablePhoto
      v-else-if="photo"
      :image="photo"
      :name="displayName(node)"
      :taxon="{ key: node.key, rank: RANK_BY_CODE[node.rank as TreeRank] }"
      class="block size-full"
    />
    <SpeciesThumb v-else :image="undefined" :pending="isPending" :name="displayName(node)" class="block size-full" />
  </span>
</template>
