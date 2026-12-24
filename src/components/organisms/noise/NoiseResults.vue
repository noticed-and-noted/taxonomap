<script setup lang="ts">
/** The end of a game: the score, each noise's answer, and a challenge to send to a friend. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { useTimedNotice } from '~/composables/useTimedNotice';
import { isDailyPack } from '~/lib/noise/pack';
import { MAX_SCORE, titleFor } from '~/lib/noise/score';
import { challengeUrl, describeRound, shareText } from '~/lib/noise/share';
import type { Noise, RoundResult } from '~/lib/noise/types';
import { aboutPath } from '~/lib/species/links';
import { $lastDaily } from '~/stores/noise';

const props = defineProps<{
  pack: string;
  noises: Noise[];
  results: RoundResult[];
  score: number;
  /** A friend's score, from their challenge link; null without one. */
  scoreToBeat: number | null;
}>();
const emit = defineEmits<{ playMore: [] }>();

const NOTICE_MS = 4000;
const { notice, announce } = useTimedNotice(NOTICE_MS);
const lastDaily = useStore($lastDaily);

const streak = computed(() => (lastDaily.value?.pack === props.pack ? lastDaily.value.streak : 0));

const comparison = computed(() => {
  if (props.scoreToBeat === null) return null;
  const lead = props.score - props.scoreToBeat;
  if (lead === 0) return 'A dead heat with your friend. Suspicious.';
  const margin = Math.abs(lead).toLocaleString('en');
  return lead > 0 ? `You beat your friend by ${margin}. Tell them.` : `Your friend wins by ${margin}. Say nothing.`;
});

async function copyChallenge(text: string, url: string) {
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    announce('Copied. Go and paste it at somebody.');
  } catch {
    announce('Couldn’t copy it');
  }
}

/** Opens the device's share sheet where there is one, else copies the challenge. */
async function challenge() {
  const text = shareText(props.pack, props.results, props.score);
  const url = challengeUrl(window.location.origin, props.pack, props.score);
  if (!navigator.share) return copyChallenge(text, url);
  try {
    await navigator.share({ text, url });
  } catch (error) {
    // Closing the sheet rejects with AbortError: the viewer changed their mind.
    if (!(error instanceof DOMException && error.name === 'AbortError')) await copyChallenge(text, url);
  }
}
</script>

<template>
  <section aria-labelledby="noise-score">
    <h2 id="noise-score" class="font-display text-4xl">
      <span class="tabular-nums">{{ score.toLocaleString('en') }}</span>
      <span class="text-xl text-muted"> / {{ MAX_SCORE.toLocaleString('en') }}</span>
    </h2>
    <p class="mt-1 text-lg">{{ titleFor(score) }}</p>
    <p v-if="comparison" class="mt-3 font-medium">{{ comparison }}</p>
    <p v-if="streak > 1" class="mt-3 text-muted">{{ streak }} days in a row of listening to this.</p>

    <ol class="mt-6 divide-y divide-border border-y border-border">
      <li v-for="(noise, index) in noises" :key="noise.slug" class="flex items-baseline justify-between gap-4 py-2.5">
        <span class="min-w-0">
          <a :href="aboutPath(noise.taxonKey)" class="underline">{{ noise.name }}</a>
          <span v-if="results[index]" class="block text-sm text-muted">{{ describeRound(results[index]) }}</span>
        </span>
        <span class="tabular-nums">{{ results[index]?.points ?? 0 }}</span>
      </li>
    </ol>

    <div class="mt-6 flex flex-wrap items-center gap-3">
      <button type="button" class="noise-primary" @click="challenge">Challenge a friend</button>
      <button type="button" class="noise-secondary" @click="emit('playMore')">Five more noises</button>
    </div>
    <p class="mt-3 min-h-6 text-sm text-muted" role="status">{{ notice }}</p>
    <p v-if="isDailyPack(pack)" class="text-sm text-muted">Everyone gets the same five each day. New ones tomorrow.</p>
  </section>
</template>
