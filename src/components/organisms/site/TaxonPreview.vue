<script setup lang="ts">
/**
 * Preview of the highlighted header-search result: photo (its licence and credit in a strip at the foot), record count
 * and up to two actions (add/select if offered, and its About page, for any rank). Data loads after a short
 * pause on a result, so arrowing through the list stays cheap, and moving to another result cancels
 * what the last one was still asking for. Requests go through the cached client.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import NameSkeleton from '~/components/molecules/NameSkeleton.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { compact } from '~/lib/format';
import { occurrenceFacets, type NameHit, type UsableImage } from '~/lib/gbif';
import { LICENCE_URLS } from '~/lib/gbif/licence';
import { leadPhotos } from '~/lib/photos/taxon-photos';
import { debounce } from '~/lib/util/debounce';

/** Pause on a result before asking for its data. */
const LOAD_DELAY_MS = 300;

const props = defineProps<{
  hit: NameHit;
  href: string;
  aboutLabel: string;
  /** Picking the result in place: full label for screen readers, short caption beside or under the icon. */
  select?: { label: string; caption: string; icon: 'globe' | 'tree' } | undefined;
}>();
const emit = defineEmits<{ select: []; about: [] }>();

const image = ref<UsableImage>();
const liveCount = ref<number | null>(null);
const imageLoading = ref(false);
/** The photo file itself has loaded; until then the thumb shimmers. */
const imageShown = ref(false);
let controller: AbortController | undefined;

const count = computed(() => props.hit.count ?? liveCount.value);
/** Only live suggestions wait for a count; `imageLoading` covers both requests, so a failed count stops shimmering too. */
const isCountLoading = computed(() => props.hit.count === undefined && liveCount.value === null && imageLoading.value);
/** The photo, or whether there is one, is still on its way: the thumb and the credit strip shimmer. */
const isPhotoPending = computed(() => imageLoading.value || (image.value !== undefined && !imageShown.value));
const photoCredit = computed(() => image.value?.creator ?? image.value?.rightsHolder);
const name = computed(() =>
  props.hit.isNamePending ? props.hit.scientificName : (props.hit.commonName ?? props.hit.scientificName),
);

const load = debounce(async (hit: NameHit) => {
  const { signal } = (controller = new AbortController());
  imageLoading.value = true;
  // The baked index knows counts; a live suggestion's rides along with its photo search.
  const isCountNeeded = hit.count === undefined;
  const lead = await leadPhotos([{ key: hit.key, rank: hit.rank }], { signal, withCounts: isCountNeeded }).catch(
    () => null,
  );
  if (signal.aborted) return;
  image.value = lead?.images.get(hit.key);
  liveCount.value = lead?.counts.get(hit.key) ?? null;
  if (isCountNeeded && liveCount.value === null) liveCount.value = await countOf(hit, signal);
  if (signal.aborted) return;
  imageLoading.value = false;
}, LOAD_DELAY_MS);

/** A taxon's record count when the photo search didn't bring it (an iNaturalist photo was found), or null. */
async function countOf(hit: NameHit, signal: AbortSignal): Promise<number | null> {
  const total = await occurrenceFacets({ taxonKey: hit.key }, [], { signal }).catch(() => null);
  return total?.count ?? null;
}

watch(
  () => props.hit.key,
  () => {
    controller?.abort();
    image.value = undefined;
    imageShown.value = false;
    liveCount.value = null;
    imageLoading.value = true;
    load(props.hit);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  load.cancel();
  controller?.abort();
});
</script>

<template>
  <section class="taxon-preview" :aria-label="`Preview: ${name}`">
    <div class="thumb">
      <SkeletonBlock v-if="isPhotoPending" class="absolute inset-0" height="100%" rounded="sm" aria-hidden="true" />
      <ThumbImage
        v-if="image"
        :key="image.url"
        :image="image"
        size="200x"
        alt=""
        class="relative size-full object-cover"
        @loaded="imageShown = true"
        @broken="image = undefined"
      />
      <span v-else-if="!imageLoading" class="text-xs text-subtle">No photo</span>
    </div>
    <div class="body">
      <p v-if="hit.isNamePending"><NameSkeleton /></p>
      <p v-else class="truncate font-medium text-text">{{ name }}</p>
      <p v-if="hit.commonName" class="sci-name truncate text-[0.8125rem] text-subtle">{{ hit.scientificName }}</p>
      <p class="meta">
        <span v-if="count !== null" class="tabular-nums">{{ compact(count) }} records</span>
        <SkeletonBlock v-else-if="isCountLoading" width="4.5rem" height="0.6rem" label="Loading record count" />
      </p>
    </div>
    <div class="actions">
      <button
        v-if="select"
        type="button"
        class="row-action"
        :aria-label="select.label"
        @mousedown.prevent
        @click="emit('select')"
      >
        <span class="action-icon"><UiIcon :name="select.icon" /></span>
        <span class="action-caption" aria-hidden="true">{{ select.caption }}</span>
      </button>
      <a :href="href" class="row-action about-link" @mousedown.prevent @click="emit('about')">
        <span class="action-icon"><UiIcon name="info" /></span>
        <span class="action-caption" aria-hidden="true">{{ aboutLabel }}</span>
        <span class="sr-only">{{ aboutLabel }} {{ name }}</span>
      </a>
    </div>
    <p v-if="image && imageShown" class="credit">
      <UiIcon name="camera" />
      <span v-if="photoCredit" class="min-w-0 truncate">{{ photoCredit }}</span>
      <span v-if="photoCredit" aria-hidden="true">·</span>
      <a
        :href="LICENCE_URLS[image.licence]"
        target="_blank"
        rel="license noopener"
        class="licence"
        @mousedown.prevent
        >{{ image.licence }}</a
      >
    </p>
    <p v-else-if="isPhotoPending" class="credit" aria-hidden="true">
      <UiIcon name="camera" />
      <SkeletonBlock width="8rem" height="0.5rem" rounded="sm" />
    </p>
  </section>
</template>

<style scoped>
/* Phones: a compact row under the results. From 640 px: a panel beside them, photo on top, buttons at the foot. */
.taxon-preview {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.625rem 0.75rem;
  font-size: 0.875rem;
}

.thumb {
  position: relative;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 3.5rem;
  height: 3.5rem;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--photo-placeholder);
}

.body {
  min-width: 0;
  flex: 1;
}

.meta {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 1.125rem; /* a text line's height, so the count's skeleton doesn't shorten the row */
  margin-top: 0.125rem;
  color: var(--text-subtle);
  font-size: 0.75rem;
  white-space: nowrap;
}

.actions {
  display: flex;
  flex-shrink: 0;
  gap: 0.375rem;
}

/* The photo's credit and licence, in a quiet band across the preview's foot rather than over the photo. */
.credit {
  display: flex;
  flex-basis: calc(100% + 1.5rem);
  align-items: center;
  gap: 0.375rem;
  height: 1.75rem; /* fixed, so the loading skeleton takes the same room as the credit */
  margin: 0 -0.75rem -0.625rem;
  padding: 0 0.75rem;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-subtle);
  font-size: 0.6875rem;
  white-space: nowrap;
}

.credit svg {
  flex-shrink: 0;
  width: 0.75rem;
  height: 0.75rem;
}

.licence {
  color: inherit;
  text-decoration: none;
}

.licence:hover {
  text-decoration: underline;
}

/* Phones: an icon tile over a short caption, like the filter rail, so both fit beside the names. */
@media (max-width: 639.98px) {
  .actions {
    gap: 0.5rem;
  }

  .actions .row-action {
    flex-direction: column;
    gap: 0.1875rem;
    min-width: 2.75rem;
    min-height: 0;
    padding: 0;
    border: 0;
    background: none;
    text-decoration: none;
  }

  .action-icon {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    transition:
      border-color var(--dur-fast) var(--ease),
      background-color var(--dur-fast) var(--ease);
  }

  .action-icon svg {
    width: 1.125rem;
    height: 1.125rem;
  }

  .about-link .action-icon {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .action-caption {
    font-size: 0.6875rem;
    line-height: 1;
    color: var(--text-muted);
  }
}

@media (min-width: 640px) {
  .taxon-preview {
    flex-direction: column;
    align-items: stretch;
    gap: 0;
    padding: 0;
  }

  .thumb {
    width: 100%;
    height: auto;
    aspect-ratio: 4 / 3;
    border-radius: 0;
  }

  .body {
    flex: none;
    display: grid;
    gap: 0.1875rem;
    padding: 0.75rem 0.875rem;
  }

  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin-top: auto;
    padding: 0 0.875rem 0.875rem;
  }

  .credit {
    flex-basis: auto;
    margin: 0;
    padding: 0 0.875rem;
  }

  /* 32 px here, though a phone's row actions grow to 44 px. */
  .actions .row-action {
    min-height: 2rem;
  }

  .action-icon {
    display: contents;
  }

  /* The main action, in accent: the foot's ⌘↵. */
  .about-link {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--accent-contrast);
    text-decoration: none;
  }
}

@media (min-width: 640px) and (hover: hover) {
  .about-link:hover {
    background: var(--accent-hover);
  }
}
</style>
