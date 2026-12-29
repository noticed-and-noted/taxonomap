<script setup lang="ts">
/** One record at a picked place: its photo with its credit, when, by whom, where and from which source, and ways on. */
import { computed, ref, watch } from 'vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import SoundPlayer from '~/components/molecules/SoundPlayer.vue';
import { attribution, usableImages, usableSounds, type Occurrence } from '~/lib/gbif';
import { recordFacts, recordPage } from '~/lib/map/dotRecord';
import { aboutKey } from '~/lib/record-fields';
import { openAbout } from '~/stores/about';
import DotFacts from './DotFacts.vue';

const props = defineProps<{ occurrence: Occurrence; name: string }>();

const photo = computed(() => usableImages(props.occurrence)[0]);
const sound = computed(() => usableSounds(props.occurrence)[0]);
const page = computed(() => recordPage(props.occurrence));
const taxonKey = computed(() => aboutKey(props.occurrence));
const isPhotoBroken = ref(false);
watch(photo, () => (isPhotoBroken.value = false));
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <figure v-if="photo && !isPhotoBroken">
        <div class="aspect-[8/5] bg-photo">
          <ThumbImage
            :key="photo.url"
            :image="photo"
            size="800x"
            :alt="`Photo of ${name}`"
            class="size-full object-cover"
            @broken="isPhotoBroken = true"
          />
        </div>
        <figcaption class="px-4 pt-1.5 text-xs text-subtle">Photo: {{ attribution(photo) }}</figcaption>
      </figure>
      <SoundPlayer v-if="sound" :key="sound.url" class="mx-4 mt-3" :sound="sound" />
      <DotFacts class="px-4 py-1" :facts="recordFacts(occurrence)" />
    </div>
    <div class="flex shrink-0 flex-wrap gap-2 border-t border-border px-4 py-3 text-sm">
      <a class="row-action row-action-primary" :href="page.href" target="_blank" rel="noopener">{{ page.label }}</a>
      <button v-if="taxonKey !== undefined" type="button" class="row-action" @click="openAbout(taxonKey)">
        Species in Explore
      </button>
    </div>
  </div>
</template>
