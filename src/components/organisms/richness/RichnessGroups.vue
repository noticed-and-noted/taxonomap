<script setup lang="ts">
/** The Richness tab's group picker: a search over every mapped group, familiar ones first until something is typed. */
import { computed, ref } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import ListRow from '~/components/atoms/ListRow.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { full } from '~/lib/format';
import type { GroupCatalogue } from '~/lib/richness/catalogue';
import { searchGroups } from '~/lib/richness/groupSearch';

const props = defineProps<{
  catalogue: GroupCatalogue;
  /** The group on the map: its place in the table. */
  selected: number;
}>();
const emit = defineEmits<{ pick: [group: number] }>();

const query = ref('');
const groups = computed(() => searchGroups(props.catalogue.table, props.catalogue.names, query.value));
</script>

<template>
  <!-- Never shorter than the search and a few rows: a short panel scrolls to fit them. -->
  <div class="flex min-h-61 flex-1 flex-col">
    <div class="px-4">
      <SearchInput v-model="query" strip placeholder="Search any species group" aria-label="Search species groups" />
    </div>
    <ul
      v-if="groups.length"
      aria-label="Species groups"
      class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2"
    >
      <li v-for="group in groups" :key="group.group">
        <ListRow
          :is-selected="group.group === selected"
          :aria-current="group.group === selected || undefined"
          @click="emit('pick', group.group)"
        >
          {{ group.title }}
          <template v-if="group.detail" #subtitle>{{ group.detail }}</template>
          <template #trailing>
            <DotTag v-if="group.group === selected">On the map</DotTag>
            <span>{{ full(group.species) }} species</span>
          </template>
        </ListRow>
      </li>
    </ul>
    <p v-else class="flex-1 px-4 py-6 text-[0.8125rem]">
      No mapped group matches “{{ query }}”. Single species and small groups have no map.
    </p>
  </div>
</template>
