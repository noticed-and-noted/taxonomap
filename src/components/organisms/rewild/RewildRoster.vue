<script setup lang="ts">
/** Every species of the valley in two lists: those that could come back, and those living there now. */
import { computed, ref } from 'vue';
import ListRow from '~/components/atoms/ListRow.vue';
import ListSection from '~/components/atoms/ListSection.vue';
import PanelTabs from '~/components/atoms/PanelTabs.vue';
import type { Game, Table } from '~/lib/rewild/game';
import { KIND_RULES } from '~/lib/rewild/kinds';
import { KINDS } from '~/lib/rewild/types';
import { isInTrouble, readinessOf, STANDING_WORDS } from '~/lib/rewild/words';
import RewildSpeciesPhoto from './RewildSpeciesPhoto.vue';

const props = defineProps<{ game: Game; table: Table }>();
defineEmits<{ pick: [place: number] }>();

type Tab = 'missing' | 'living';
const tab = ref<Tab>('missing');

const entries = computed(() =>
  props.table.cast.map((species, place) => ({
    ...{ species, place },
    number: props.game.now.numbers[place]!,
    standing: props.game.standing[place]!,
    readiness: readinessOf(species, props.game.now),
  })),
);
const living = computed(() => entries.value.filter(({ number }) => number > 0));
const missing = computed(() => entries.value.filter(({ number }) => number === 0));
const tabs = computed(() => [
  { value: 'missing' as const, label: 'Bring back', count: missing.value.length },
  { value: 'living' as const, label: 'Living here', count: living.value.length },
]);
const groups = computed(() =>
  KINDS.map((kind) => ({
    kind,
    ...KIND_RULES[kind],
    members: (tab.value === 'living' ? living.value : missing.value).filter(({ species }) => species.kind === kind),
  })).filter(({ members }) => members.length),
);
</script>

<template>
  <section aria-labelledby="rewild-species">
    <h2 id="rewild-species" class="sr-only">Species</h2>
    <PanelTabs v-model="tab" :tabs="tabs" label="Species" id-prefix="rewild" />
    <div :id="`rewild-panel-${tab}`" role="tabpanel" :aria-labelledby="`rewild-tab-${tab}`" class="px-2 pb-4">
      <p v-if="!groups.length" class="px-2 py-6 text-center text-muted">
        {{ tab === 'living' ? 'Nothing lives here yet. Start with a plant.' : 'Everything is back.' }}
      </p>
      <template v-for="group in groups" :key="group.kind">
        <ListSection
          :title="group.label"
          :detail="tab === 'missing' ? `£${group.cost}k each` : undefined"
          heading-tag="h3"
        />
        <ListRow v-for="entry in group.members" :key="entry.place" @click="$emit('pick', entry.place)">
          <template #leading><RewildSpeciesPhoto :species="entry.species" class="size-10" /></template>
          {{ entry.species.english }}
          <template #subtitle>
            <span v-if="tab === 'missing'" :class="{ 'text-gain': entry.readiness.isReady }">{{
              entry.readiness.words
            }}</span>
            <span v-else :class="{ 'text-danger': isInTrouble(entry.standing) }">{{
              STANDING_WORDS[entry.standing]
            }}</span>
          </template>
          <template v-if="tab === 'living'" #trailing>
            <span class="bar" aria-hidden="true"><span :style="{ width: `${entry.number * 100}%` }" /></span>
            <span class="w-9 text-right">{{ Math.round(entry.number * 100) }}%</span>
          </template>
        </ListRow>
      </template>
    </div>
  </section>
</template>

<style scoped>
.text-gain {
  color: var(--gain);
}

.text-danger {
  color: var(--danger);
}

.bar {
  width: 3.5rem;
  height: 0.375rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
}

.bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--ramp-4);
  transition: width var(--dur-slow) var(--ease);
}
</style>
