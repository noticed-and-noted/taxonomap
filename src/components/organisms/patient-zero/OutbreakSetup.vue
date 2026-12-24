<script setup lang="ts">
/** Before it starts: which species to be, what the first one is called and where it lives, and any game to pick up. */
import { computed, ref, watch } from 'vue';
import { yearOf } from '~/lib/patient-zero/calendar';
import { INVADERS, invaderOf } from '~/lib/patient-zero/invaders';
import { MAX_NAME_LENGTH, type Rival } from '~/lib/patient-zero/link';
import { percentText } from '~/lib/patient-zero/score';
import type { Game, InvaderId, Table } from '~/lib/patient-zero/types';
import type { Bests } from '~/stores/patient-zero';

const props = defineProps<{ table: Table; rival: Rival | null; unfinished: Game | null; bests: Bests }>();
const emit = defineEmits<{ start: [port: string, name: string]; resume: []; forget: [] }>();
const invaderId = defineModel<InvaderId>('invaderId', { required: true });
const startPort = defineModel<string>('startPort', { required: true });

const name = ref('');
const invader = computed(() => props.table.invader);
const ports = computed(() => invader.value.starts.map((id) => props.table.world.ports.find((port) => port.id === id)!));
const STRENGTHS = [
  { label: 'Overland', trait: 'spread', most: 0.3 },
  { label: 'At sea', trait: 'voyage', most: 1 },
  { label: 'Stealth', trait: 'stealth', most: 0.6 },
  { label: 'Toughness', trait: 'toughness', most: 0.6 },
] as const;

/** A challenge is played as its sender played it, with the same luck. */
const isChallenge = computed(() => props.rival !== null);

watch(invaderId, () => (name.value = ''));
</script>

<template>
  <div class="space-y-5">
    <header>
      <h1 class="font-display text-3xl">Patient Zero</h1>
      <p class="mt-1 text-muted">
        It is 1900. You are one small stowaway. Take over the world before it notices, by ship, by land and by luck.
      </p>
    </header>

    <button
      v-if="unfinished"
      type="button"
      class="w-full rounded-md border border-accent px-4 py-3 text-left hover:bg-surface-2"
      @click="$emit('resume')"
    >
      <span class="block font-medium">Carry on with {{ unfinished.name }}</span>
      <span class="block text-sm text-muted">
        {{ invaderOf(unfinished.invader).english }}, {{ yearOf(unfinished.turn) }}
      </span>
    </button>

    <section v-if="rival" class="rounded-lg border border-border-strong bg-surface-2 p-4" aria-label="The challenge">
      <p class="font-display text-xl">{{ rival.name }} {{ rival.boast }}</p>
      <p class="mt-1 text-sm text-muted">
        They held {{ percentText(rival.share) }} of the {{ invader.english.toLowerCase() }}’s world. The outlines on the
        globe show where they got to. You get the same start and the same luck.
      </p>
      <button type="button" class="mt-2 text-sm underline hover:text-accent" @click="$emit('forget')">
        Play your own game instead
      </button>
    </section>

    <form class="space-y-5" @submit.prevent="emit('start', startPort, name)">
      <fieldset v-if="!isChallenge">
        <legend class="text-sm font-medium">Who are you?</legend>
        <div class="mt-2 grid grid-cols-2 gap-1.5">
          <label
            v-for="{ id, english, scientific } in INVADERS"
            :key="id"
            class="option rounded-md border border-border px-3 py-2 hover:bg-surface-2"
          >
            <input v-model="invaderId" type="radio" name="invader" :value="id" class="sr-only" />
            <span class="block font-medium">{{ english }}</span>
            <span class="sci-name block truncate text-xs text-muted">{{ scientific }}</span>
            <span v-if="bests[id]" class="block text-xs text-subtle">Best: {{ percentText(bests[id]) }}</span>
          </label>
        </div>
      </fieldset>

      <div>
        <p class="text-sm">{{ invader.pitch }}</p>
        <dl class="mt-2 grid grid-cols-2 gap-x-5 gap-y-1.5 text-xs">
          <div v-for="{ label, trait, most } in STRENGTHS" :key="label" class="flex items-center gap-2">
            <dt class="w-16 text-muted">{{ label }}</dt>
            <dd class="h-1.5 flex-1 overflow-clip rounded-sm bg-surface-3">
              <span class="block h-full bg-(--ramp-4)" :style="{ width: `${(invader[trait] / most) * 100}%` }" />
              <span class="sr-only">{{ Math.round((invader[trait] / most) * 100) }} of 100</span>
            </dd>
          </div>
        </dl>
      </div>

      <fieldset v-if="!isChallenge && ports.length > 1">
        <legend class="text-sm font-medium">Where do you start?</legend>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <label
            v-for="port in ports"
            :key="port.id"
            class="option rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-2"
          >
            <input v-model="startPort" type="radio" name="port" :value="port.id" class="sr-only" />
            {{ port.name }}
          </label>
        </div>
      </fieldset>

      <label class="block text-sm font-medium">
        Name your patient zero
        <input
          v-model="name"
          type="text"
          :maxlength="MAX_NAME_LENGTH"
          :placeholder="invader.nickname"
          autocomplete="off"
          class="mt-2 block w-full rounded-md border border-border-strong bg-bg px-3 py-2.5 text-base font-normal"
        />
      </label>

      <button type="submit" class="w-full rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast">
        Stow away
      </button>
    </form>
  </div>
</template>

<style scoped>
.option {
  position: relative;
  cursor: pointer;
}

.option:has(:checked) {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.option:has(:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
