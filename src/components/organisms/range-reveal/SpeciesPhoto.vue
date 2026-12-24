<script setup lang="ts">
/** The species' lead photo, the one its About shows, with its credit. */
import { onMounted, ref, shallowRef } from 'vue';
import LicenceBadge from '~/components/atoms/LicenceBadge.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import { loadNameIndex } from '~/lib/data/name-index';
import type { UsableImage } from '~/lib/gbif';
import { leadPhoto } from '~/lib/photos/taxon-photos';

const props = defineProps<{ taxonKey: number; alt: string }>();

const image = shallowRef<UsableImage>();
const isPending = ref(true);

onMounted(async () => {
  // The index holds iNaturalist's IDs, which save looking the species up.
  await loadNameIndex();
  // Swallowed: with no photo the space says so.
  image.value = await leadPhoto({ key: props.taxonKey, rank: 'SPECIES' }).catch(() => undefined);
  isPending.value = false;
});
</script>

<template>
  <div class="photo">
    <SkeletonBlock v-if="isPending" height="100%" rounded="sm" label="Loading the photo" />
    <template v-else-if="image">
      <ThumbImage :image="image" size="800x" :alt="alt" class="size-full object-cover" @broken="image = undefined" />
      <LicenceBadge
        class="absolute bottom-1.5 left-1.5"
        :licence="image.licence"
        :creator="image.creator"
        :rights-holder="image.rightsHolder"
      />
    </template>
    <p v-else class="grid size-full place-items-center text-sm text-subtle">No photo to show</p>
  </div>
</template>

<style scoped>
.photo {
  position: relative;
  aspect-ratio: 3 / 2;
  overflow: hidden;
  border-radius: var(--radius);
  background: var(--photo-placeholder);
}
</style>
