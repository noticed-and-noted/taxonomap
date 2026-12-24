<script setup lang="ts">
/** The end of a game: how it went, set against the real invasion, and ways to share it or go again. */
import { computed, onMounted, ref } from 'vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import { useOutbreakPictures } from '~/composables/useOutbreakPictures';
import { yearOf } from '~/lib/patient-zero/calendar';
import { CARD_SIZE } from '~/lib/patient-zero/card';
import { challengeHash, type Rival } from '~/lib/patient-zero/link';
import { checkCountries, overlap, type CountryCheck } from '~/lib/patient-zero/reality';
import { headline, peakShare, peakYear, percentText, rankOf } from '~/lib/patient-zero/score';
import type { Game, OutbreakLayer, Table } from '~/lib/patient-zero/types';
import { introducedRange } from '~/lib/species/introduced';

const props = defineProps<{ game: Game; table: Table; rival: Rival | null; best: number; isReplaying: boolean }>();
defineEmits<{ again: [isSameLuck: boolean]; replay: [] }>();
const layer = defineModel<OutbreakLayer>('layer', { required: true });

const LAYERS = [
  { value: 'yours', label: 'Yours' },
  { value: 'real', label: 'Real' },
  { value: 'both', label: 'Both' },
] as const;
const LAYER_NOTES: Record<OutbreakLayer, string> = {
  yours: 'Everywhere you ever reached.',
  real: 'Where the real one has been recorded, in its first home and since.',
  both: 'Filled: you. Outlined: the real one.',
};
const MOST_FIRSTS = 5;

const picture = ref<HTMLCanvasElement>();
const { progress, saveReplay, saveCard, cardBlob } = useOutbreakPictures(
  picture,
  () => props.game,
  () => props.table,
);
const notice = ref('');
const check = ref<CountryCheck | null>(null);

const title = computed(() => headline(props.game, props.table));
const share = computed(() => peakShare(props.game));
const shared = computed(() => overlap(props.game, props.table));
const link = computed(() => `${window.location.origin}/play/patient-zero/#${challengeHash(props.game, props.table)}`);

const ending = computed(() => {
  if (props.game.ending === 'planet') return `By ${yearOf(props.game.turn)} there was nowhere left worth taking.`;
  if (props.game.ending === 'wiped') return `The last of you was found in ${yearOf(props.game.turn)}.`;
  return `It is 2026, and the world is still standing. You held the most in ${peakYear(props.game)}.`;
});

/** How the game compares with the one it was set against, or with the player's own best. */
const verdict = computed(() => {
  const { rival } = props;
  if (!rival) return share.value >= props.best ? 'Your best yet.' : `Your best is ${percentText(props.best)}.`;
  const [yours, theirs] = [Math.round(share.value * 1000), Math.round(rival.share * 1000)];
  const isQuicker = props.game.ending === 'planet' && props.game.turn < rival.turn;
  if (yours === theirs && props.game.turn === rival.turn) return `Level with ${rival.name}.`;
  if (props.game.ending === 'planet' && theirs >= 700) {
    return isQuicker ? `You were quicker than ${rival.name}.` : `${rival.name} was quicker.`;
  }
  return yours > theirs ? `You beat ${rival.name}.` : `${rival.name} beat you, with ${percentText(rival.share)}.`;
});

/** Countries it got to and the real one hasn't, a few of them by name. */
const firsts = computed(() => {
  const names = check.value?.firsts ?? [];
  const listed = names.slice(0, MOST_FIRSTS).join(', ');
  return names.length > MOST_FIRSTS ? `${listed} and ${names.length - MOST_FIRSTS} more` : listed;
});

onMounted(async () => {
  try {
    const range = await introducedRange(props.table.invader.taxonKey);
    check.value = range && checkCountries(props.game, props.table, range);
  } catch {
    // Without the country list the map's own comparison still stands.
  }
});

const message = computed(() => `${title.value}. Can you do better?`);

async function copyLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(`${message.value} ${link.value}`);
    notice.value = 'Link copied. Whoever opens it plays against you.';
  } catch {
    notice.value = 'Couldn’t copy the link.';
  }
}

/** Offers the picture and link to the phone's share sheet, or copies the link where there is none. */
async function shareGame(): Promise<void> {
  const blob = await cardBlob();
  const files = blob ? [new File([blob], 'patient-zero.png', { type: 'image/png' })] : [];
  const withPicture = { text: message.value, url: link.value, files };
  try {
    if (navigator.canShare?.(withPicture)) await navigator.share(withPicture);
    else await copyLink();
  } catch (error) {
    // Closing the share sheet is a choice, not a failure.
    if (!(error instanceof DOMException && error.name === 'AbortError')) await copyLink();
  }
}
</script>

<template>
  <section aria-labelledby="outbreak-end" class="space-y-5">
    <div>
      <p class="text-sm text-muted">{{ rankOf(share) }}</p>
      <h2 id="outbreak-end" class="font-display text-3xl text-balance">{{ title }}</h2>
      <p class="mt-2">{{ ending }}</p>
      <p class="mt-2 text-lg tabular-nums">
        {{ percentText(share) }} of its world at its height. <span class="text-muted">{{ verdict }}</span>
      </p>
    </div>

    <div>
      <div class="grid grid-cols-[3fr_2fr] gap-2">
        <button
          type="button"
          class="rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast"
          @click="shareGame"
        >
          Challenge a friend
        </button>
        <button
          type="button"
          class="rounded-md border border-border-strong px-4 py-3 hover:bg-surface-2"
          @click="$emit('again', true)"
        >
          Try again
        </button>
      </div>
      <p v-if="notice" class="mt-2 text-sm text-muted" role="status">{{ notice }}</p>
    </div>

    <section aria-labelledby="outbreak-real">
      <h3 id="outbreak-real" class="font-display text-xl">You against the real one</h3>
      <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <SegmentedControl v-model="layer" legend="Show on the globe" :options="LAYERS" />
        <button type="button" class="text-sm underline hover:text-accent" @click="$emit('replay')">
          {{ isReplaying ? 'Stop' : 'Watch it spread' }}
        </button>
      </div>
      <p class="mt-1.5 text-xs text-muted">{{ LAYER_NOTES[layer] }}</p>
      <dl class="mt-3 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt class="text-muted">Only you</dt>
          <dd class="text-lg tabular-nums">{{ shared.onlyYours }} cells</dd>
        </div>
        <div>
          <dt class="text-muted">Both</dt>
          <dd class="text-lg tabular-nums">{{ shared.both }} cells</dd>
        </div>
        <div>
          <dt class="text-muted">Only the real one</dt>
          <dd class="text-lg tabular-nums">{{ shared.onlyReal }} cells</dd>
        </div>
      </dl>
      <div v-if="check" class="mt-3 space-y-2 text-sm">
        <p>
          On this map the real {{ table.invader.english.toLowerCase() }} is listed as introduced in
          {{ check.introduced }} {{ check.introduced === 1 ? 'country' : 'countries' }}, and as invasive in
          {{ check.invasive }} of them. You reached {{ check.matched }} of the {{ check.introduced }}.
        </p>
        <p v-if="firsts">You also got to places where nobody has listed or recorded the real one: {{ firsts }}.</p>
      </div>
      <p class="mt-3 border-l-2 border-border-strong pl-3 text-sm text-muted">{{ table.invader.fact }}</p>
    </section>

    <div>
      <canvas
        ref="picture"
        :width="CARD_SIZE.width"
        :height="CARD_SIZE.height"
        class="w-full rounded-lg border border-border"
        role="img"
        :aria-label="`${title}: two globes, one of this game and one of the real invasion`"
      />
      <div class="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <button type="button" class="underline hover:text-accent" @click="saveCard">Save the picture</button>
        <button type="button" class="underline hover:text-accent" :disabled="progress !== null" @click="saveReplay">
          {{ progress === null ? 'Save the replay as a GIF' : `Making the GIF, ${Math.round(progress * 100)}%` }}
        </button>
        <button type="button" class="underline hover:text-accent" @click="copyLink">Copy the link</button>
        <button type="button" class="underline hover:text-accent" @click="$emit('again', false)">New luck</button>
      </div>
    </div>
  </section>
</template>
