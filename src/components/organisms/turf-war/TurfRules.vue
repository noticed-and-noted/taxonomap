<script setup lang="ts">
/** How to play, folded away: what each contest rewards, and the food chain. */
import PathIcon from '~/components/atoms/PathIcon.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { FOOD_CHAIN_BONUS } from '~/lib/turf-war/battle';
import { CONTEST_IDS, CONTESTS } from '~/lib/turf-war/cards';
import { GROUP_IDS, GROUPS } from '~/lib/turf-war/groups';
</script>

<template>
  <details class="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
    <summary class="flex items-center gap-2 font-medium">
      <UiIcon name="chevron-right" class="chevron" />How it works
    </summary>
    <p class="mt-3 text-muted">
      Your cards are species really recorded around your town, and a new hand is dealt each day. A battle is five
      rounds, each fought over something different. The higher score takes the round.
    </p>
    <dl class="mt-3 grid gap-1 sm:grid-cols-2">
      <div v-for="id in CONTEST_IDS" :key="id" class="flex gap-2">
        <dt class="font-medium">{{ CONTESTS[id].label }}</dt>
        <dd class="text-muted">{{ CONTESTS[id].rule }}</dd>
      </div>
    </dl>
    <p class="mt-3 text-muted">
      The food chain adds {{ FOOD_CHAIN_BONUS }} points when your card gets the better of theirs:
    </p>
    <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1">
      <li v-for="id in GROUP_IDS" :key="id" class="flex items-center gap-1.5">
        <PathIcon :path="GROUPS[id].icon" class="size-4 text-muted" />{{ GROUPS[id].beatsLine }}
      </li>
    </ul>
  </details>
</template>
