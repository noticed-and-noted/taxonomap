<script setup lang="ts">
/**
 * The square photo of an open row in the results lists (a record or a species), which enlarges on click, with its
 * licence and, given `count`, how many photos the lightbox holds. Initials stand in when there is no photo.
 */
import { computed, type StyleValue } from 'vue';
import LicenceBadge from '~/components/atoms/LicenceBadge.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { initials } from '~/lib/format';
import type { UsableImage } from '~/lib/gbif';

const props = withDefaults(
  defineProps<{
    photo?: UsableImage | undefined;
    /** What the photo shows, for its initials and the enlarge button. */
    name: string;
    /** How many photos the lightbox holds, shown as a badge; none shows no badge. */
    count?: number | undefined;
    /** Whether the photo has loaded at some size, so its skeleton can go. */
    isLoaded?: boolean;
    /** The photo's view-transition name while its row opens or closes. */
    photoStyle?: StyleValue | undefined;
  }>(),
  { count: undefined, isLoaded: true, photo: undefined, photoStyle: undefined },
);
const emit = defineEmits<{ loaded: [photo: UsableImage]; broken: [photo: UsableImage]; enlarge: [] }>();

const enlargeLabel = computed(() =>
  props.count === undefined ? `Enlarge photo of ${props.name}` : `Enlarge photo, 1 of ${props.count}`,
);
</script>

<template>
  <div class="photo-box relative aspect-square overflow-hidden rounded-sm bg-photo" :style="photoStyle">
    <template v-if="photo">
      <!-- The row's 200x thumbnail is already cached: show it at once, and fade the sharper 400x in over it. -->
      <SkeletonBlock v-if="!isLoaded" class="absolute inset-0" height="100%" rounded="sm" aria-hidden="true" />
      <ThumbImage
        :image="photo"
        size="200x"
        class="absolute inset-0 size-full object-cover"
        @loaded="emit('loaded', photo)"
      />
      <ThumbImage
        :image="photo"
        size="400x"
        class="absolute inset-0 size-full object-cover"
        @loaded="emit('loaded', photo)"
        @broken="emit('broken', photo)"
      />
      <!-- A sibling of the badge, not its parent: the badge holds a link. -->
      <button
        type="button"
        class="enlarge absolute inset-0 cursor-zoom-in"
        :aria-label="enlargeLabel"
        @click="emit('enlarge')"
      >
        <span
          v-if="count !== undefined"
          class="absolute right-1 top-1 flex items-center gap-1 rounded-sm bg-black/55 px-1.5 backdrop-blur-sm py-0.5 text-[0.6875rem] text-white tabular-nums"
          aria-hidden="true"
        >
          <UiIcon name="photo" size="13" />{{ count }}
        </span>
      </button>
      <LicenceBadge
        class="absolute bottom-1 left-1 max-w-[calc(100%-0.5rem)]!"
        :licence="photo.licence"
        :creator="photo.creator"
        :rights-holder="photo.rightsHolder"
      />
    </template>
    <span v-else class="grid size-full place-items-center font-display text-xl text-subtle">
      {{ initials(name) }}
    </span>
  </div>
</template>

<style scoped>
/* On hover, a frame and a slight zoom. The images are the button's siblings, hence :has. */
.photo-box :deep(img) {
  transition: transform var(--dur-fast) var(--ease);
}

.photo-box:has(.enlarge:hover) {
  box-shadow: 0 0 0 1px var(--border-strong);
}

.photo-box:has(.enlarge:hover) :deep(img) {
  transform: scale(1.1);
}

.enlarge:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
</style>
