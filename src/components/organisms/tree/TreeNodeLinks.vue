<script setup lang="ts">
/** A tree group's ways out: its records on the map, its About page and its GBIF page. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { $speciesManifest, speciesPath } from '~/lib/species/links';
import type { TreeNode } from '~/lib/tree/model';

const props = defineProps<{ node: TreeNode }>();

const manifest = useStore($speciesManifest);
const aboutHref = computed(() => speciesPath(props.node.key, manifest.value));
</script>

<template>
  <!-- 44px tall on phones for touch, 36px from 768px. -->
  <div class="flex flex-wrap gap-2 text-[0.8125rem]">
    <a
      :href="`/?taxon=${node.key}`"
      class="inline-flex h-11 flex-1 items-center justify-center rounded-md bg-accent px-3 font-medium text-accent-contrast md:h-9 md:flex-none"
      >View on map</a
    >
    <a
      :href="aboutHref"
      class="inline-flex h-11 items-center rounded-md border border-border px-3 hover:border-accent md:h-9"
      >About page</a
    >
    <a
      :href="`https://www.gbif.org/species/${node.key}`"
      target="_blank"
      rel="noopener"
      class="inline-flex h-11 items-center gap-1.5 rounded-md border border-border px-3 hover:border-accent md:h-9"
      >GBIF <UiIcon name="external"
    /></a>
  </div>
</template>
