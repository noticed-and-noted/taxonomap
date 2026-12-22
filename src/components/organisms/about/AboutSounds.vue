<script setup lang="ts">
/** About's Sounds tab: every recording of the species, each in its own player with its own credit. */
import { useTemplateRef } from 'vue';
import SoundPlayer from '~/components/molecules/SoundPlayer.vue';
import SoundsSkeleton from '~/components/molecules/SoundsSkeleton.vue';
import type { UsableSound } from '~/lib/gbif/licence';

/** `sounds` is null while they are looked up. */
defineProps<{ sounds: readonly UsableSound[] | null }>();

const list = useTemplateRef<HTMLUListElement>('list');

/** Pauses the other recordings when one starts, so two never play over each other. */
function pauseOthers(event: Event) {
  for (const audio of list.value?.querySelectorAll('audio') ?? []) {
    if (audio !== event.target) audio.pause();
  }
}
</script>

<template>
  <SoundsSkeleton v-if="!sounds" class="mx-4 mt-4! mb-4!" />
  <!-- Captured, as an audio element's play event doesn't bubble. -->
  <ul v-else ref="list" class="space-y-5 p-4" @play.capture="pauseOthers">
    <li v-for="sound in sounds" :key="sound.url"><SoundPlayer :sound="sound" /></li>
  </ul>
</template>
