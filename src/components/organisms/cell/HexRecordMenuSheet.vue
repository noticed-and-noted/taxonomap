<script setup lang="ts">
/**
 * The actions of an open record, as the sheet its header's "more" button opens over its details: its species page
 * (when it is named to a taxon), Share (which opens the share card on this record) and its page on GBIF. Choosing
 * one closes the menu.
 */
import { useStore } from '@nanostores/vue';
import RowMenuItem from '~/components/molecules/RowMenuItem.vue';
import RowMenuSheet from '~/components/molecules/RowMenuSheet.vue';
import { $mapUnsupported } from '~/stores/map-messages';
import { openShare } from '~/stores/share';

const props = defineProps<{
  isOpen: boolean;
  /** The record's key, which names its GBIF page and the record to share. */
  recordKey: number;
  /** The record's display name. */
  name: string;
  /** The species page to link to, when the record is named to a taxon. */
  aboutHref?: string | undefined;
}>();
const emit = defineEmits<{ close: [] }>();

/** The share card needs the map, which some browsers can't draw. */
const mapUnsupported = useStore($mapUnsupported);

function share() {
  openShare(props.recordKey);
  emit('close');
}
</script>

<template>
  <RowMenuSheet :is-open="isOpen" :label="`Actions for ${name}`" class="top-0">
    <RowMenuItem v-if="aboutHref" icon="info" :href="aboutHref">About {{ name }}</RowMenuItem>
    <RowMenuItem v-if="!mapUnsupported" icon="share" @click="share">Share this record</RowMenuItem>
    <RowMenuItem
      icon="external"
      :href="`https://www.gbif.org/occurrence/${recordKey}`"
      is-external
      @click="emit('close')"
    >
      View on GBIF<span class="sr-only"> (opens in a new tab)</span>
    </RowMenuItem>
  </RowMenuSheet>
</template>
