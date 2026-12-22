<script setup lang="ts">
/** Content that unfolds to its own height as it appears and folds away as it goes, moving what is below it. */
defineProps<{ isShown: boolean }>();
</script>

<template>
  <Transition name="unfold">
    <div v-if="isShown" class="unfold">
      <div class="min-h-0 min-w-0"><slot /></div>
    </div>
  </Transition>
</template>

<style scoped>
.unfold {
  display: grid;
  flex: none;
  grid-template-rows: 1fr;
}

.unfold-enter-active,
.unfold-leave-active {
  overflow: clip;
  transition:
    grid-template-rows var(--dur) var(--ease),
    opacity var(--dur) var(--ease);
}

.unfold-enter-active > div,
.unfold-leave-active > div {
  overflow: clip;
}

.unfold-enter-from,
.unfold-leave-to {
  grid-template-rows: 0fr;
  opacity: 0;
}
</style>
