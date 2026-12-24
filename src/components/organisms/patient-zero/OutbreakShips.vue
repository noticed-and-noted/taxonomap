<script setup lang="ts">
/** The ships in port: where each is bound, a stowaway's chances, and what stands in the way. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { crates, riskText } from '~/lib/patient-zero/ships';
import { countryName } from '~/lib/patient-zero/territory';
import type { Game, Ship } from '~/lib/patient-zero/types';

const props = defineProps<{ game: Game; ships: readonly Ship[]; aboard: readonly string[] }>();
defineEmits<{ board: [id: string] }>();

const room = computed(() => crates(props.game));
const isAboard = (ship: Ship) => props.aboard.includes(ship.id);
</script>

<template>
  <div>
    <p class="text-sm text-muted">
      {{ room === 1 ? 'Pick a ship to stow away on.' : `Pick up to ${room} ships to stow away on.` }}
    </p>
    <ul v-if="ships.length" class="mt-2 space-y-1.5">
      <li v-for="ship in ships" :key="ship.id">
        <button
          type="button"
          class="ship flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left"
          :class="isAboard(ship) ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2'"
          :aria-pressed="isAboard(ship)"
          @click="$emit('board', ship.id)"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium">
              {{ ship.to.name
              }}<span v-if="countryName(ship.to.country) !== ship.to.name" class="font-normal text-muted"
                >, {{ countryName(ship.to.country) }}</span
              >
            </span>
            <span class="block text-xs text-pretty text-muted"
              >From {{ ship.from.name }}. {{ riskText(ship, game) }}</span
            >
          </span>
          <UiIcon v-if="isAboard(ship)" name="check" size="1.1rem" class="text-accent" />
          <span class="text-right tabular-nums">
            <span class="block font-medium">{{ Math.round(ship.chance * 100) }}%</span>
            <span class="block text-xs text-subtle">chance</span>
          </span>
        </button>
      </li>
    </ul>
    <p v-else class="mt-2 text-sm">
      No ship is any use this time. Your colonies in port need to fill up, or you are everywhere already.
    </p>
  </div>
</template>
