<script setup lang="ts">
/**
 * A taxon's photos across the top of About: a large one and up to four more, each opening the lightbox on all of them.
 * In a phone's half-open sheet they are a strip that scrolls sideways, to leave room for the text; each photo moves and
 * grows to its place in the cluster as the sheet opens fully, and back.
 */
import { computed, ref } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import PhotoLightbox from '~/components/organisms/photos/PhotoLightbox.vue';
import { ABOUT_PHOTOS_SHOWN } from '~/composables/useAboutSpecies';
import type { UsableImage } from '~/lib/gbif';

const props = defineProps<{
  /** The photos, or null while they are looked up. */
  photos: readonly UsableImage[] | null;
  name: string;
}>();

const shown = computed(() => props.photos?.slice(0, ABOUT_PHOTOS_SHOWN) ?? []);
const moreCount = computed(() => (props.photos?.length ?? 0) - shown.value.length);

const lightbox = ref<InstanceType<typeof PhotoLightbox>>();
</script>

<template>
  <div
    v-if="!photos"
    class="about-photos count-5 shrink-0"
    :style="{ '--count': ABOUT_PHOTOS_SHOWN }"
    role="status"
    aria-label="Loading photos"
  >
    <!-- No inline size, so the layouts below set it. -->
    <SkeletonBlock
      v-for="(_, index) in ABOUT_PHOTOS_SHOWN"
      :key="index"
      class="photo"
      :style="{ '--index': index }"
      width=""
      height=""
      aria-hidden="true"
    />
  </div>
  <p v-else-if="!photos.length" class="grid h-24 shrink-0 place-items-center bg-photo text-sm text-subtle">
    No openly licensed photos yet
  </p>
  <section v-else class="shrink-0" aria-label="Photos">
    <div class="about-photos overscroll-contain" :class="`count-${shown.length}`" :style="{ '--count': shown.length }">
      <button
        v-for="(photo, index) in shown"
        :key="photo.url"
        type="button"
        class="photo"
        :style="{ '--index': index }"
        :aria-label="`Enlarge photo ${index + 1} of ${photos.length}`"
        @click="lightbox?.open(index)"
      >
        <ThumbImage
          :image="photo"
          :size="index === 0 ? '800x' : '200x'"
          :alt="index === 0 ? name : ''"
          class="size-full object-cover"
        />
        <span
          v-if="moreCount && index === shown.length - 1"
          class="absolute inset-0 grid place-items-center bg-black/50 text-sm font-medium text-white"
          >+{{ moreCount }}</span
        >
      </button>
    </div>
    <PhotoLightbox ref="lightbox" :images="photos" :name="name" />
  </section>
</template>

<style scoped>
/* A large 4:3 photo beside a square of four; fewer photos share the square between them. */
.about-photos {
  display: grid;
  grid-template-columns: 4fr 1.5fr 1.5fr;
  grid-template-rows: 1fr 1fr;
  gap: 2px;
}

.photo {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border-radius: 0;
  background: var(--photo-placeholder);
}

.photo:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}

.photo:first-child {
  grid-row: span 2;
  aspect-ratio: 4 / 3;
}

/* Out of the flow, so a tall photo can't stretch its row past the large one's shape. */
.photo :deep(img) {
  position: absolute;
  inset: 0;
}

.count-1 .photo {
  grid-column: 1 / -1;
}

.count-2 .photo:last-child {
  grid-row: span 2;
}

.count-2 .photo:last-child,
.count-3 .photo:not(:first-child),
.count-4 .photo:last-child {
  grid-column: span 2;
}

/* A sheet places each photo itself, as a grid's or a strip's own layout can't be animated from one to the other. */
@media (max-width: 767px) {
  .about-photos {
    --gap: 2px;
    /* The sheet spans the screen. */
    --lead-width: calc((100vw - 2 * var(--gap)) * 4 / 7);
    --small-width: calc((100vw - 2 * var(--gap)) * 1.5 / 7);
    --wide-width: calc(2 * var(--small-width) + var(--gap));
    --cluster-height: calc(var(--lead-width) * 3 / 4);
    --row-height: calc((var(--cluster-height) - var(--gap)) / 2);

    position: relative;
    display: block;
    height: var(--cluster-height);
    overflow: hidden;
    transition: height var(--dur) var(--ease);
  }

  .photo {
    position: absolute;
    top: 0;
    left: calc(var(--lead-width) + var(--gap));
    width: var(--small-width);
    height: var(--row-height);
    transition: var(--dur) var(--ease);
    transition-property: top, left, width, height;
  }

  .photo:first-child {
    left: 0;
    width: var(--lead-width);
    height: var(--cluster-height);
    aspect-ratio: auto;
  }

  .count-1 {
    --lead-width: 100vw;
  }

  .count-2 .photo:last-child {
    height: var(--cluster-height);
  }

  .count-2 .photo:last-child,
  .count-3 .photo:not(:first-child),
  .count-4 .photo:last-child {
    width: var(--wide-width);
  }

  .count-4 .photo:nth-child(3),
  .count-5 .photo:nth-child(3),
  .count-5 .photo:nth-child(5) {
    left: calc(var(--lead-width) + var(--small-width) + 2 * var(--gap));
  }

  .count-3 .photo:nth-child(3),
  .photo:nth-child(n + 4) {
    top: calc(var(--row-height) + var(--gap));
  }

  :global(.bottom-sheet:not([data-sheet-full]) .about-photos) {
    height: 6.5rem;
    overflow-x: auto;
    scrollbar-width: none;
  }

  /* Side by side, sharing the width when they would leave some over. */
  :global(.bottom-sheet:not([data-sheet-full]) .about-photos > .photo:nth-child(n)) {
    --strip-width: max(7.5rem, (100vw - (var(--count) - 1) * var(--gap)) / var(--count));

    top: 0;
    left: calc(var(--index) * (var(--strip-width) + var(--gap)));
    width: var(--strip-width);
    height: 6.5rem;
  }
}
</style>
