<script setup lang="ts">
/** The hatched beast: its card as the image to share, what may be printed on it, and where the record came from. */
import { computed, ref } from 'vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useBeastCard } from '~/composables/useBeastCard';
import { useTimedNotice } from '~/composables/useTimedNotice';
import { CARD_SIZE, photoCredit } from '~/lib/beast/card';
import type { Beast } from '~/lib/beast/draw';
import { beastLink, shareText, sightingText, widenedText, type CardDetails } from '~/lib/beast/words';
import { LICENCE_URLS } from '~/lib/gbif/licence';
import { savesToPhotos } from '~/lib/share/savesToPhotos';
import { aboutPath } from '~/lib/species/links';

const props = defineProps<{ beast: Beast; details: CardDetails }>();

const NOTICE_MS = 2500;
const { notice, announce } = useTimedNotice(NOTICE_MS);

/** Off until the player asks: a card gets passed around, and a birthday and home town are theirs to give out. */
const showsDetails = ref(false);
const { image, hasFailed } = useBeastCard(
  () => props.beast,
  () => (showsDetails.value ? props.details : null),
);

const widened = computed(() => widenedText(props.beast.sighting, props.details.birthday, props.details.place));
const sighting = computed(() => sightingText(props.beast.sighting, props.details.birthday, props.details.place));
const credit = computed(() => {
  const { creator, rightsHolder, licence } = props.beast.photo;
  return photoCredit({ creator: creator ?? rightsHolder, licence });
});
const link = computed(() => beastLink(window.location.origin, props.beast.key));
const canShareFile = computed(() => Boolean(image.value && navigator.canShare?.({ files: [image.value.file] })));
/** On iPhone and iPad a download lands in Files, and only the share sheet reaches Photos. */
const needsShareSheet = savesToPhotos(navigator.userAgent, navigator.maxTouchPoints);

async function shareCard() {
  if (!image.value) return;
  try {
    await navigator.share({ files: [image.value.file], text: `${shareText(props.beast)} ${link.value}` });
  } catch (error) {
    // Closing the share sheet rejects with AbortError, which needs no message.
    if ((error as Error).name !== 'AbortError') announce('Sharing didn’t work. Save the card instead.');
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(`${shareText(props.beast)} ${link.value}`);
    announce('Link copied');
  } catch {
    announce('Couldn’t copy the link');
  }
}
</script>

<template>
  <div>
    <div class="card-frame" :style="{ aspectRatio: `${CARD_SIZE.width} / ${CARD_SIZE.height}` }">
      <img v-if="image" class="card" :src="image.url" :alt="`Birthday Beast card: ${beast.name}, ${beast.rarity}`" />
      <p v-else-if="hasFailed" class="p-6 text-center text-muted">This browser couldn’t make the card.</p>
      <span v-else class="sr-only" role="status">Making your card</span>
    </div>

    <div class="mt-4 flex flex-wrap justify-center gap-2">
      <button v-if="canShareFile" type="button" class="tour-btn primary" @click="shareCard">
        <UiIcon name="share" /> Share card
      </button>
      <a
        v-if="image && !(needsShareSheet && canShareFile)"
        class="tour-btn"
        :class="{ primary: !canShareFile }"
        :href="image.url"
        :download="image.file.name"
      >
        <UiIcon name="download" /> Save card
      </a>
      <button type="button" class="tour-btn" @click="copyLink"><UiIcon name="link" /> Copy link</button>
    </div>
    <p class="mt-2 min-h-5 text-center text-sm text-muted" role="status">{{ notice }}</p>

    <div class="mt-2 rounded-lg border border-border bg-surface px-4 py-1">
      <ToggleSwitch
        v-model="showsDetails"
        label="Print my birthday and place on the card"
        detail="Links never include them. The photo is the real one from that day, so someone determined could trace its date and place."
      />
    </div>

    <p class="mt-4 text-sm"><strong class="font-medium">Photographed</strong> {{ sighting }}.</p>
    <p v-if="widened" class="mt-2 text-sm text-muted">{{ widened }}</p>
    <p class="mt-2 text-sm text-muted">
      Rarity counts records on GBIF, not animals in the wild.
      <a :href="aboutPath(beast.key)">See it on the map</a>
    </p>
    <p class="mt-2 text-xs text-subtle">
      {{ credit }}.
      <a :href="LICENCE_URLS[beast.photo.licence]" target="_blank" rel="license noopener">Photo licence</a>
    </p>
  </div>
</template>

<style scoped>
.card-frame {
  display: grid;
  place-items: center;
  width: min(100%, 26rem);
  margin-inline: auto;
  border-radius: var(--radius-lg);
  background: var(--surface-2);
}
.card {
  width: 100%;
  border-radius: var(--radius-lg);
  animation: hatch var(--dur-slow) var(--ease);
}
@keyframes hatch {
  from {
    transform: scale(0.9) rotate(-2deg);
    opacity: 0;
  }
}
</style>
