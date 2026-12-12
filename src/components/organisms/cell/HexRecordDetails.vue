<script setup lang="ts">
/**
 * An expanded record's details: its photo (opening the lightbox of all its photos), who recorded it,
 * how precise it is, who published it, its source, its sound, and links to the species and to GBIF.
 * Clicking a recorder or the publisher filters the map to their records. Share opens the share card on this record.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, watch, type StyleValue } from 'vue';
import LicenceBadge from '~/components/atoms/LicenceBadge.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import ChartTip from '~/components/atoms/ChartTip.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SoundPlayer from '~/components/molecules/SoundPlayer.vue';
import { getOrganization, type Occurrence, type UsableImage } from '~/lib/gbif';
import { usableSounds } from '~/lib/gbif/licence';
import { initials } from '~/lib/format';
import { accuracy, recordRecorders } from '~/lib/record-fields';
import { $mapUnsupported } from '~/stores/map-messages';
import { $publisherKeys } from '~/stores/publisher';
import { $recorders } from '~/stores/recorder';
import { openShare } from '~/stores/share';

const props = defineProps<{
  occurrence: Occurrence;
  /** The record's photos that haven't failed to load; the first is shown. */
  photos: readonly UsableImage[];
  /** Whether the first photo has loaded at some size, so its skeleton can go. */
  isPhotoLoaded: boolean;
  /** The record's display name. */
  name: string;
  /** The species page to link to, when the record is named to a taxon. */
  aboutHref?: string | undefined;
  /** The photo's view-transition name while the row opens or closes. */
  photoStyle?: StyleValue | undefined;
}>();
const emit = defineEmits<{
  'photo-loaded': [photo: UsableImage];
  'photo-broken': [photo: UsableImage];
  enlarge: [];
}>();

const photo = computed(() => props.photos[0]);
const isObservation = computed(() => props.occurrence.basisOfRecord === 'HUMAN_OBSERVATION');
const source = computed(() => props.occurrence.datasetName ?? props.occurrence.publisher);
const sound = computed(() => usableSounds(props.occurrence)[0]);
const publisher = ref<string>();

const recorders = computed(() => recordRecorders(props.occurrence));

/** The share card needs the map, which some browsers can't draw. */
const mapUnsupported = useStore($mapUnsupported);

const shareRecord = () => openShare(props.occurrence.key);

/** Filter the map to a recorder's records from this record's publisher. */
function filterToRecorder(recorder: string): void {
  $recorders.set([recorder]);
  // Different people share a name across publishers, so keep to the one that published this record.
  // Without one, an earlier record's publisher filter mustn't linger and hide this recorder's records.
  const publisherKey = props.occurrence.publishingOrgKey;
  $publisherKeys.set(publisherKey ? [publisherKey] : []);
}

/** Filter the map to this record's publisher, dropping an earlier recorder filter that would hide its records. */
function filterToPublisher(publisherKey: string): void {
  $recorders.set([]);
  $publisherKeys.set([publisherKey]);
}

/** The hover tooltip of a recorder link (naming its recorder) or the publisher link, centred above it. */
const linkTip = ref<{ recorder?: string | undefined; x: number; y: number }>();

/** Show a link's tooltip when a mouse hovers it; touch taps go straight to the filter. */
function showLinkTip(event: PointerEvent, recorder?: string): void {
  if (event.pointerType !== 'mouse') return;
  const link = (event.currentTarget as HTMLElement).getBoundingClientRect();
  linkTip.value = { recorder, x: link.left + link.width / 2, y: link.top };
}

// Records carry only the publishing organisation's key, so its name is looked up.
watch(
  () => props.occurrence.publishingOrgKey,
  async (key) => {
    publisher.value = undefined;
    if (!key) return;
    // A failed lookup just leaves the row out; the GBIF link still credits the publisher.
    const organization = await getOrganization(key).catch(() => null);
    if (key === props.occurrence.publishingOrgKey) publisher.value = organization?.title;
  },
  { immediate: true },
);
</script>

<template>
  <div class="grid grid-cols-2 items-start gap-3">
    <div class="photo-box relative aspect-square overflow-hidden rounded-sm bg-photo" :style="photoStyle">
      <template v-if="photo">
        <!-- The row's 200x thumbnail is already cached: show it at once, and fade the sharper 400x in over it. -->
        <SkeletonBlock v-if="!isPhotoLoaded" class="absolute inset-0" height="100%" rounded="sm" aria-hidden="true" />
        <ThumbImage
          :image="photo"
          size="200x"
          class="absolute inset-0 size-full object-cover"
          @loaded="emit('photo-loaded', photo)"
        />
        <ThumbImage
          :image="photo"
          size="400x"
          class="absolute inset-0 size-full object-cover"
          @loaded="emit('photo-loaded', photo)"
          @broken="emit('photo-broken', photo)"
        />
        <!-- A sibling of the badge, not its parent: the badge holds a link. -->
        <button
          type="button"
          class="enlarge absolute inset-0 cursor-zoom-in"
          :aria-label="`Enlarge photo, 1 of ${photos.length}`"
          @click="emit('enlarge')"
        >
          <span
            class="absolute right-1 top-1 flex items-center gap-1 rounded-sm bg-black/55 px-1.5 backdrop-blur-sm py-0.5 text-[0.6875rem] text-white tabular-nums"
            aria-hidden="true"
          >
            <UiIcon name="photo" size="13" />{{ photos.length }}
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
    <!-- Out of flow so the photo alone sets the height: long details scroll and the buttons line up with its bottom edge. -->
    <div class="relative min-w-0 self-stretch">
      <div class="absolute inset-0 flex flex-col gap-1.5 text-xs">
        <dl
          class="details fade-list fade-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain [overflow-wrap:anywhere]"
          tabindex="0"
          aria-label="Record details"
        >
          <div v-if="recorders.length">
            <dt class="text-subtle">Recorded by</dt>
            <dd>
              <template v-for="(recorder, index) in recorders" :key="recorder">
                <template v-if="index">, </template>
                <button
                  type="button"
                  class="filter-link"
                  @pointerenter="showLinkTip($event, recorder)"
                  @pointerleave="linkTip = undefined"
                  @click="filterToRecorder(recorder)"
                >
                  {{ recorder }}&nbsp;<UiIcon name="filter" class="filter-icon" /><span class="sr-only"
                    >, filter the map</span
                  >
                </button>
              </template>
            </dd>
          </div>
          <div v-if="isObservation && accuracy(occurrence)">
            <dt class="text-subtle">Accuracy</dt>
            <dd>{{ accuracy(occurrence) }}</dd>
          </div>
          <div v-if="publisher">
            <dt class="text-subtle">Publisher</dt>
            <dd>
              <button
                type="button"
                class="filter-link"
                @pointerenter="showLinkTip($event)"
                @pointerleave="linkTip = undefined"
                @click="filterToPublisher(occurrence.publishingOrgKey!)"
              >
                {{ publisher }}&nbsp;<UiIcon name="filter" class="filter-icon" /><span class="sr-only"
                  >, filter the map</span
                >
              </button>
            </dd>
          </div>
          <div v-if="source">
            <dt class="text-subtle">Source</dt>
            <dd>{{ source }}</dd>
          </div>
        </dl>
        <div class="flex gap-1.5">
          <a
            v-if="aboutHref"
            :href="aboutHref"
            class="record-action record-action-icon"
            :aria-label="`About ${name}`"
            :title="`About ${name}`"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5M12 8h.01" />
            </svg>
          </a>
          <button
            v-if="!mapUnsupported"
            type="button"
            class="record-action record-action-icon"
            aria-label="Share this record"
            title="Share this record"
            @click="shareRecord"
          >
            <UiIcon name="share" />
          </button>
          <a
            :href="`https://www.gbif.org/occurrence/${occurrence.key}`"
            target="_blank"
            rel="noopener"
            class="record-action"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
            GBIF<span class="sr-only"> record (opens in a new tab)</span>
          </a>
        </div>
      </div>
    </div>
    <SoundPlayer v-if="sound" :key="sound.url" class="col-span-2" :sound="sound" />
    <ChartTip
      v-if="linkTip"
      class="max-w-72! wrap-anywhere"
      :x="linkTip.x"
      :y="linkTip.y"
      @dismiss="linkTip = undefined"
    >
      Show only records
      <template v-if="linkTip.recorder"
        >by <strong>{{ linkTip.recorder }}</strong></template
      >
      <template v-if="publisher">
        from <strong>{{ publisher }}</strong></template
      >
    </ChartTip>
  </div>
</template>

<style scoped>
.record-action {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 2rem;
  padding: 0 0.625rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  color: var(--text);
  transition: background-color var(--dur-fast) var(--ease);
}
.record-action-icon {
  justify-content: center;
  min-width: 2rem;
  padding: 0;
}
.record-action:hover {
  background: var(--surface-3);
}
.record-action:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.record-action svg {
  width: 0.875rem;
  height: 0.875rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.record-action-icon svg {
  width: 1.125rem;
  height: 1.125rem;
}
@media (max-width: 767px) {
  .record-action {
    min-height: 2.5rem;
  }
  .record-action-icon {
    min-width: 2.5rem;
  }
}
.filter-link {
  text-align: start;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 2px;
  transition: color var(--dur-fast) var(--ease);
}
.filter-link:hover {
  color: var(--accent);
}
/* Marks the name as a filter rather than a link elsewhere; the nbsp before it keeps it off a line of its own. */
.filter-icon {
  color: var(--text-subtle);
  transition: color var(--dur-fast) var(--ease);
}
.filter-link:hover .filter-icon {
  color: var(--accent);
}
.filter-link:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
/* The species table's photo hover: a frame and a slight zoom. The images are the button's siblings, hence :has. */
.photo-box :deep(img) {
  transition: transform var(--dur-fast) var(--ease);
}

.photo-box:has(.enlarge:hover) {
  box-shadow: 0 0 0 1px var(--border-strong);
}

.photo-box:has(.enlarge:hover) :deep(img) {
  transform: scale(1.1);
}

.details:focus-visible,
.enlarge:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
</style>
