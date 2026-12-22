<script setup lang="ts">
/** The picked group at the head of the desktop panel: its photo, name, rank and scientific name. */
import { computed } from 'vue';

import TreeNodePhoto from '~/components/organisms/tree/TreeNodePhoto.vue';
import type { TreeRank } from '~/lib/data/types';
import { RANK_LABELS } from '~/lib/format';
import type { UsableImage } from '~/lib/gbif';
import { displayName, type TreeNode } from '~/lib/tree/model';

const props = defineProps<{ node: TreeNode; photo: UsableImage | null; isPhotoPending: boolean }>();

const isRoot = computed(() => props.node.rank === 'ROOT');
</script>

<template>
  <div class="flex shrink-0 items-center gap-3.5 border-b border-border px-4 py-3.5">
    <TreeNodePhoto :node="node" :photo="photo" :is-pending="isPhotoPending" class="size-14 rounded-md" />
    <div class="min-w-0">
      <h2 class="font-display text-[1.4375rem] leading-tight [overflow-wrap:anywhere]">{{ displayName(node) }}</h2>
      <p class="mt-0.5 text-[0.8125rem] text-muted">
        <template v-if="isRoot">All life on Earth</template>
        <template v-else>
          {{ RANK_LABELS[node.rank as TreeRank]
          }}<template v-if="node.common">
            · <span class="sci-name">{{ node.name }}</span></template
          >
        </template>
      </p>
    </div>
  </div>
</template>
