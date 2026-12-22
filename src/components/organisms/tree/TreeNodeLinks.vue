<script setup lang="ts">
/**
 * A tree group's ways out, in one quiet row over the list: its About (in the map's side panel) first, then its records on the map
 * and its GBIF page. Life has no pages of its own, so it offers the map alone.
 */
import { computed } from 'vue';

import UiIcon from '~/components/atoms/UiIcon.vue';
import type { TreeRank } from '~/lib/data/types';
import { aboutPath } from '~/lib/species/links';
import { displayName, type TreeNode } from '~/lib/tree/model';
import { singularOf } from '~/lib/tree/ranks';

const props = defineProps<{ node: TreeNode }>();

const name = computed(() => displayName(props.node));
</script>

<template>
  <div class="ways-out flex h-12 shrink-0 items-center border-b border-border text-sm text-muted">
    <a v-if="node.rank === 'ROOT'" href="/" class="way-out main">
      <UiIcon name="globe" size="1.125rem" />
      See all records on the map
      <UiIcon name="chevron-right" size="1rem" class="text-subtle" />
    </a>
    <template v-else>
      <a :href="aboutPath(node.key)" class="way-out main">
        <UiIcon name="info" size="1.125rem" />
        About this {{ singularOf(node.rank as TreeRank) }}
        <UiIcon name="chevron-right" size="1rem" class="text-subtle" />
      </a>
      <a :href="`/?taxon=${node.key}`" class="way-out" :aria-label="`Map of ${name}`">Map</a>
      <a
        :href="`https://www.gbif.org/species/${node.key}`"
        target="_blank"
        rel="noopener"
        class="way-out"
        :aria-label="`GBIF page for ${name}, opens in a new tab`"
        >GBIF <UiIcon name="external" size="0.875rem"
      /></a>
    </template>
  </div>
</template>

<style scoped>
.ways-out {
  transition: background-color var(--dur-fast) var(--ease);
}

/* About is the row's main link, so its hover fills the whole row, behind Map and GBIF too. */
.ways-out:has(.main:hover) {
  background: var(--surface-2);
}

.way-out {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  height: 100%;
  padding: 0 0.5rem;
  outline-offset: -2px;
  white-space: nowrap;
  transition: color var(--dur-fast) var(--ease);
}

.way-out:hover {
  color: var(--text);
}

.way-out:last-child {
  padding-right: 1rem;
}

.way-out.main {
  flex: 1;
  gap: 0.625rem;
  padding-left: 1rem;
  color: var(--text);
  font-size: 0.9375rem;
  font-weight: 500;
}
</style>
