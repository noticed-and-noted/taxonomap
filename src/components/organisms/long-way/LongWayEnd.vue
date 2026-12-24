<script setup lang="ts">
/** The end of a run: how it went, its story and score, and ways to share it or go again. */
import { computed, onMounted, ref, watch } from 'vue';
import { boardState } from '~/lib/long-way/board';
import { CARD_SIZE, drawCard } from '~/lib/long-way/card';
import { readColours } from '~/lib/long-way/colours';
import type { Table } from '~/lib/long-way/game';
import { raceHash, type Ghost } from '~/lib/long-way/link';
import { daylightSeen, headline, kmTravelled, scoreLines, scoreOf } from '~/lib/long-way/score';
import { tellStory } from '~/lib/long-way/story';
import type { Game } from '~/lib/long-way/types';

const props = defineProps<{ game: Game; table: Table; ghost: Ghost | null; best: number }>();
defineEmits<{ again: [isSameWeather: boolean] }>();

const IMAGE_NAME = 'the-long-way.png';

const picture = ref<HTMLCanvasElement>();
const notice = ref('');
const title = computed(() => headline(props.game.name, props.game.ending!, props.game.day));
const score = computed(() => scoreOf(props.game, props.table.journey));
const lines = computed(() => scoreLines(props.game, props.table.journey));
const story = computed(() =>
  tellStory(props.game, props.table.journey, props.table.world, props.table.wildlife.species),
);
const link = computed(() => `${window.location.origin}/play/long-way/#${raceHash(props.game, score.value)}`);
const number = (value: number) => Math.round(value).toLocaleString('en-GB');

/** How the run compares with the one it raced. */
const verdict = computed(() => {
  if (!props.ghost) return score.value >= props.best ? 'Your best yet.' : `Your best is ${number(props.best)}.`;
  const gap = score.value - props.ghost.score;
  if (gap === 0) return `Level with ${props.ghost.name}.`;
  return gap > 0
    ? `You beat ${props.ghost.name} by ${number(gap)}.`
    : `${props.ghost.name} beat you by ${number(-gap)}.`;
});

async function paint(): Promise<void> {
  const style = getComputedStyle(document.documentElement);
  const fonts = { serif: style.getPropertyValue('--font-serif'), sans: style.getPropertyValue('--font-sans') };
  await Promise.all([document.fonts.load(`600 60px ${fonts.serif}`), document.fonts.load(`30px ${fonts.sans}`)]);
  const context = picture.value?.getContext('2d');
  if (!context) return;
  const { journey, world, wildlife } = props.table;
  const state = boardState(journey, world, wildlife, props.game.day);
  drawCard(context, props.game, props.table, state, { colours: readColours(style), fonts, score: score.value });
}

onMounted(paint);
watch(() => props.game, paint);

const message = computed(() => `${title.value}. Can you do better?`);

async function copyLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(`${message.value} ${link.value}`);
    notice.value = 'Link copied. Whoever opens it races you.';
  } catch {
    notice.value = 'Couldn’t copy the link.';
  }
}

/** Offers the picture and link to the phone's share sheet, or copies the link where there is none. */
async function share(): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => picture.value!.toBlob(resolve, 'image/png'));
  const files = blob ? [new File([blob], IMAGE_NAME, { type: 'image/png' })] : [];
  const withPicture = { text: message.value, url: link.value, files };
  try {
    if (navigator.canShare?.(withPicture)) await navigator.share(withPicture);
    else await copyLink();
  } catch (error) {
    // Closing the share sheet is a choice, not a failure.
    if (!(error instanceof DOMException && error.name === 'AbortError')) await copyLink();
  }
}

function savePicture(): void {
  const anchor = document.createElement('a');
  anchor.download = IMAGE_NAME;
  anchor.href = picture.value!.toDataURL('image/png');
  anchor.click();
}
</script>

<template>
  <section aria-labelledby="long-way-end">
    <h2 id="long-way-end" class="font-display text-3xl first-letter:uppercase">{{ title }}</h2>
    <p class="mt-2 text-lg tabular-nums">
      {{ number(score) }} points. <span class="text-muted">{{ verdict }}</span>
    </p>
    <div class="mt-4 grid grid-cols-[3fr_2fr] gap-2">
      <button type="button" class="rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast" @click="share">
        Challenge a friend
      </button>
      <button
        type="button"
        class="rounded-md border border-border px-4 py-3 hover:bg-surface-2"
        @click="$emit('again', true)"
      >
        Try again
      </button>
    </div>
    <p v-if="notice" class="mt-2 text-sm text-muted" role="status">{{ notice }}</p>

    <h3 class="mt-6 font-display text-xl">The story of {{ game.name }}</h3>
    <ol class="mt-2 space-y-2 border-l border-border pl-4">
      <li v-for="sentence in story" :key="sentence">{{ sentence }}</li>
    </ol>

    <dl class="mt-6 grid grid-cols-3 gap-3 text-sm">
      <div>
        <dt class="text-muted">Travelled</dt>
        <dd class="text-lg tabular-nums">{{ number(kmTravelled(game.track)) }} km</dd>
      </div>
      <div>
        <dt class="text-muted">Daylight</dt>
        <dd class="text-lg tabular-nums">{{ number(daylightSeen(game, table.journey)) }} h</dd>
      </div>
      <div>
        <dt class="text-muted">Kinds eaten</dt>
        <dd class="text-lg tabular-nums">{{ game.eaten.length }}</dd>
      </div>
    </dl>
    <table class="mt-4 w-full text-sm">
      <caption class="sr-only">
        Score
      </caption>
      <tbody>
        <tr v-for="line in lines" :key="line.label" class="border-t border-border">
          <th scope="row" class="py-1.5 text-left font-normal text-muted">{{ line.label }}</th>
          <td class="py-1.5 text-right tabular-nums">{{ number(line.points) }}</td>
        </tr>
      </tbody>
    </table>

    <canvas
      ref="picture"
      :width="CARD_SIZE.width"
      :height="CARD_SIZE.height"
      class="mt-6 w-full rounded-lg border border-border"
      role="img"
      :aria-label="`${title}: the route on a globe`"
    />
    <div class="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
      <button type="button" class="underline hover:text-accent" @click="savePicture">Save the picture</button>
      <button type="button" class="underline hover:text-accent" @click="copyLink">Copy the link</button>
      <button type="button" class="underline hover:text-accent" @click="$emit('again', false)">New weather</button>
    </div>
    <p class="mt-6 border-t border-border pt-4 text-sm text-muted">
      <strong class="font-medium text-text">The real thing.</strong> {{ table.journey.fact }}
    </p>
  </section>
</template>
