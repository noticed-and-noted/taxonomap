<script setup lang="ts">
/** Before a run: which valley, whose name, and any run left unfinished. */
import { computed, ref } from 'vue';
import { full } from '~/lib/format';
import { LAST_YEAR } from '~/lib/rewild/game';
import { MAX_NAME_LENGTH, type SavedRun } from '~/lib/rewild/link';
import type { ValleyId } from '~/lib/rewild/types';
import { VALLEYS, valleyOf } from '~/lib/rewild/valleys';
import type { BestScores } from '~/stores/rewild';

const props = defineProps<{
  isReady: boolean;
  unfinished: SavedRun | null;
  isLinkBroken: boolean;
  bestScores: BestScores;
}>();
const emit = defineEmits<{ start: [name: string]; resume: [] }>();
const valleyId = defineModel<ValleyId>({ required: true });

const name = ref('');
const yearsPlayed = computed(() => props.unfinished?.moves.split('.').length ?? 0);
</script>

<template>
  <div class="space-y-5 p-4 md:p-6">
    <header>
      <h1 class="font-display text-3xl">Rewild</h1>
      <p class="mt-2 text-lg">You get one dead valley and {{ LAST_YEAR }} years.</p>
      <p class="mt-2 text-muted">
        Bring back the species that really live nearby, in the right order. Plants need soil, animals need food, and
        plant-eaters need something to fear. Then you leave, and we see what lasts.
      </p>
    </header>
    <p v-if="isLinkBroken" class="rounded-lg border border-border p-3" role="status">
      That link doesn’t lead to a valley any more. You can grow your own instead.
    </p>
    <button
      v-if="unfinished"
      type="button"
      class="w-full rounded-md border border-border-strong px-4 py-3 text-left hover:bg-surface-2"
      @click="emit('resume')"
    >
      <span class="block font-medium">Carry on in {{ valleyOf(unfinished.valley).name }}</span>
      <span class="text-sm text-muted">Year {{ yearsPlayed - 1 }} of {{ LAST_YEAR }}</span>
    </button>

    <form class="space-y-5" @submit.prevent="emit('start', name)">
      <fieldset>
        <legend class="font-medium">Choose a valley</legend>
        <div class="mt-2 space-y-2">
          <label
            v-for="valley in VALLEYS"
            :key="valley.id"
            class="valley"
            :class="{ 'is-picked': valley.id === valleyId }"
          >
            <input v-model="valleyId" type="radio" name="valley" class="sr-only" :value="valley.id" />
            <span class="flex items-baseline justify-between gap-2">
              <span class="font-display text-lg">{{ valley.name }}</span>
              <span v-if="bestScores[valley.id]" class="text-xs text-muted tabular-nums"
                >Best {{ full(bestScores[valley.id]!) }}</span
              >
            </span>
            <span class="block text-sm text-muted">{{ valley.place }}. {{ valley.challenge }}</span>
          </label>
        </div>
      </fieldset>
      <label class="block">
        <span class="font-medium">Your name</span>
        <span class="text-sm text-muted"> goes on the valley when you share it</span>
        <input
          v-model="name"
          type="text"
          autocomplete="off"
          :maxlength="MAX_NAME_LENGTH"
          class="mt-2 block w-full rounded-md border border-border bg-bg px-3 py-2.5"
        />
      </label>
      <button
        type="submit"
        class="w-full rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast disabled:opacity-50"
        :disabled="!isReady"
      >
        Start in {{ valleyOf(valleyId).name }}
      </button>
    </form>
  </div>
</template>

<style scoped>
.valley {
  display: block;
  padding: 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  cursor: pointer;
}

.valley:hover {
  background: var(--surface-2);
}

.valley.is-picked {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.valley:has(:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
