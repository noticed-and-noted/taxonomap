<script setup lang="ts">
/** A finished valley, the player's own or a friend's: what lasted, its story, and ways to share it or go again. */
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { full } from '~/lib/format';
import { CARD_SIZE, drawCard, summaryOf, titleOf } from '~/lib/rewild/card';
import { readColours } from '~/lib/rewild/colours';
import type { Game, Table } from '~/lib/rewild/game';
import { visitHash, type SavedRun } from '~/lib/rewild/link';
import { setStage } from '~/lib/rewild/scene';
import type { Legacy } from '~/lib/rewild/score';
import type { Wildlife } from '~/lib/rewild/types';

const props = defineProps<{
  game: Game;
  table: Table;
  wildlife: Wildlife;
  legacy: Legacy;
  run: SavedRun;
  best: number;
  isVisit: boolean;
}>();
defineEmits<{ again: [isSameLuck: boolean] }>();

const IMAGE_NAME = 'rewild.png';

const picture = useTemplateRef<HTMLCanvasElement>('picture');
const notice = ref('');
const title = computed(() => titleOf(props.game.name, props.table.valley.name));
const link = computed(() => `${window.location.origin}/play/rewild/#${visitHash(props.run)}`);
const message = computed(
  () => `${title.value}: ${summaryOf(props.legacy)} Come and look, then see if yours does better.`,
);
const story = computed(() => {
  const years = new Map<number, string[]>();
  for (const { year, text } of props.game.news) years.set(year, [...(years.get(year) ?? []), text]);
  return [...years];
});

async function paint(): Promise<void> {
  const style = getComputedStyle(document.documentElement);
  const fonts = { serif: style.getPropertyValue('--font-serif'), sans: style.getPropertyValue('--font-sans') };
  await Promise.all([document.fonts.load(`600 60px ${fonts.serif}`), document.fonts.load(`30px ${fonts.sans}`)]);
  const pen = picture.value?.getContext('2d');
  if (!pen) return;
  const stage = setStage(props.table.valley, props.table.cast, props.wildlife.shapes);
  drawCard(pen, stage, props.game, props.legacy, { colours: readColours(style), fonts });
}
onMounted(paint);

async function copyLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(`${message.value} ${link.value}`);
    notice.value = 'Link copied. Whoever opens it can walk around this valley.';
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
  <section class="p-4 md:p-6" aria-labelledby="rewild-end">
    <p v-if="isVisit" class="text-muted">You’re visiting</p>
    <h1 id="rewild-end" class="font-display text-3xl">{{ title }}</h1>
    <p class="mt-2 text-lg">
      <strong class="font-medium text-accent">{{ legacy.verdict }}.</strong> {{ summaryOf(legacy) }}
    </p>
    <p class="mt-2 text-lg tabular-nums">
      {{ full(legacy.score) }} points.
      <span v-if="!isVisit" class="text-muted">{{
        legacy.score >= best ? 'Your best yet here.' : `Your best here is ${full(best)}.`
      }}</span>
    </p>
    <div class="mt-4 grid grid-cols-2 gap-2">
      <template v-if="isVisit">
        <button
          type="button"
          class="col-span-2 rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast"
          @click="$emit('again', true)"
        >
          Take on the same valley
        </button>
      </template>
      <template v-else>
        <button type="button" class="rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast" @click="share">
          Invite a friend
        </button>
        <button
          type="button"
          class="rounded-md border border-border px-4 py-3 hover:bg-surface-2"
          @click="$emit('again', true)"
        >
          Try again
        </button>
      </template>
    </div>
    <p v-if="notice" class="mt-2 text-sm text-muted" role="status">{{ notice }}</p>

    <table class="mt-6 w-full text-sm">
      <caption class="sr-only">
        Score
      </caption>
      <tbody>
        <tr v-for="line in legacy.lines" :key="line.label" class="border-t border-border">
          <th scope="row" class="py-1.5 text-left font-normal text-muted">{{ line.label }}</th>
          <td class="py-1.5 text-right tabular-nums">{{ full(line.points) }}</td>
        </tr>
      </tbody>
    </table>

    <details class="mt-6">
      <summary class="cursor-pointer font-display text-xl hover:text-accent">The story, year by year</summary>
      <ol class="mt-2 space-y-2 border-l border-border pl-4 text-sm">
        <li v-for="[year, texts] in story" :key="year">
          <span class="text-muted tabular-nums">Year {{ year }}.</span> {{ texts.join(' ') }}
        </li>
      </ol>
    </details>

    <canvas
      ref="picture"
      :width="CARD_SIZE.width"
      :height="CARD_SIZE.height"
      class="mt-6 w-full rounded-lg border border-border"
      role="img"
      :aria-label="`A picture of ${title} in year 50`"
    />
    <div class="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
      <button type="button" class="underline hover:text-accent" @click="savePicture">Save the picture</button>
      <button type="button" class="underline hover:text-accent" @click="copyLink">Copy the link</button>
      <button type="button" class="underline hover:text-accent" @click="$emit('again', false)">
        Same valley, new luck
      </button>
    </div>
  </section>
</template>
