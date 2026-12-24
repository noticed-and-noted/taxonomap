<script setup lang="ts">
/** Who took the photos on the cards in play, and their licences. */
import { computed } from 'vue';
import LicenceBadge from '~/components/atoms/LicenceBadge.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { type Face, faceName } from '~/lib/turf-war/faces';

const props = defineProps<{ faces: ReadonlyMap<number, Face>; speciesKeys: readonly number[] }>();

const credits = computed(() =>
  props.speciesKeys.flatMap((speciesKey) => {
    const face = props.faces.get(speciesKey);
    return face?.image ? [{ speciesKey, name: faceName(face), image: face.image }] : [];
  }),
);
</script>

<template>
  <details v-if="credits.length" class="text-xs text-muted">
    <summary class="flex items-center gap-1.5"><UiIcon name="camera" />Photo credits</summary>
    <ul class="mt-2 grid gap-1.5 sm:grid-cols-2">
      <li v-for="{ speciesKey, name, image } in credits" :key="speciesKey" class="flex items-center gap-2">
        <span class="shrink-0">{{ name }}</span>
        <LicenceBadge :licence="image.licence" :creator="image.creator" :rights-holder="image.rightsHolder" />
      </li>
    </ul>
  </details>
</template>
