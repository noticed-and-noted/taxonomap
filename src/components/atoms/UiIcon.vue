<script lang="ts">
/** Small stroke icons used in place of Unicode arrows, which render differently per OS (some as emoji). */
const PATHS = {
  'sort-asc': 'm7 14 5-5 5 5',
  'sort-desc': 'm7 10 5 5 5-5',
  sort: 'm8 9 4-4 4 4m-8 6 4 4 4-4',
  external: 'M14 5h5v5m0-5-8 8m7 1v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4',
  'arrow-right': 'M5 12h14m-6-6 6 6-6 6',
  'arrow-left': 'M19 12H5m6-6-6 6 6 6',
  'arrow-up': 'M12 19V5m-6 6 6-6 6 6',
  'arrow-down': 'M12 5v14m-6-6 6 6 6-6',
  // Double-headed, for swipe hints.
  'arrows-horizontal': 'M4 12h16M8 8l-4 4 4 4m8-8 4 4-4 4',
  'arrows-vertical': 'M12 4v16M8 8l4-4 4 4m-8 8 4 4 4-4',
  'arrows-all': 'M12 3v18M3 12h18M9 6l3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3',
  'chevron-right': 'm9 6 6 6-6 6',
  'chevron-left': 'm15 6-6 6 6 6',
  'chevron-down': 'm6 9 6 6 6-6',
  calendar: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM16 3v4M8 3v4M4 11h16',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12 5 5 9-10',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14m9 16-3.5-3.5',
  // A crosshair round a dot, for finding where you are.
  locate: 'M12 3v3M12 18v3M3 12h3M18 12h3M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
  'map-pin': 'M9 11a3 3 0 1 0 6 0 3 3 0 0 0-6 0M17.66 16.66l-4.25 4.24a2 2 0 0 1-2.82 0l-4.25-4.24a8 8 0 1 1 11.32 0z',
  reset: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4',
  filter: 'M4 7h16M7 12h10M10 17h4',
  // Lucide's earth (ISC).
  globe:
    'M21.54 15H17a2 2 0 0 0-2 2v4.54M7 3.34V5a3 3 0 0 0 3 3 2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17M11 21.95V18a2 2 0 0 0-2-2 2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0',
  // Three dots (small circles, as the stroke alone draws pinpricks), for a menu of more actions.
  more: 'M10.8 5a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0M10.8 12a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0M10.8 19a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0',
  // Three ruled lines with bullets, for a list of records.
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  // Two slider tracks with their knobs, for a settings summary.
  sliders: 'M4 8h9m4 0h3M15 6v4M4 16h3m4 0h9M9 14v4',
  // The header's Tree of Life sprout.
  tree: 'M12 21V11M12 11c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5z',
  info: 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18zM12 11v5M12 8h.01',
  // A camera, for a photo's credit.
  camera:
    'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3zM9 13a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  // A picture frame: mountain and sun.
  photo: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 16l5-5 6 6m-1-3 2-2 4 4M15 8h.01',
  // An arrow up out of a tray, for sharing.
  share: 'M12 4v11M8 8l4-4 4 4M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12',
  download: 'M12 4v11m-4-4 4 4 4-4M5 20h14',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  // The link struck through, for a link that is undone.
  'link-off':
    'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1M4 4l16 16',
  // GIS mode's tools, and what can be done to an area.
  pointer: 'M6 4l12 8-5.5 1.2L9.5 19z',
  ruler: 'M4 17L17 4l3 3L7 20zM8 13l2 2M11 10l2 2M14 7l2 2',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10',
  layers: 'M12 4l9 5-9 5-9-5zM3 14l9 5 9-5',
  table: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 10v9',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  'chevron-up': 'm6 15 6-6 6 6',
  polygon: 'M6 6l12-2 2 10-8 6-8-5z',
  rectangle: 'M4 6h16v12H4z',
  circle: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
  viewport: 'M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4',
  upload: 'M12 15V4M8 8l4-4 4 4M5 20h14',
  plus: 'M12 5v14M5 12h14',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  trash: 'M5 7h14M10 4h4M7 7l1 13h8l1-13M10 11v5M14 11v5',
  play: 'M8 5v14l11-7z',
  pause: 'M8 5v14M16 5v14',
  // Split into buttons; FILLS highlights the left one, for click hints.
  mouse: 'M10 3h4a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 3v8M6 11h12',
  // A pointing finger, for tap hints.
  touch:
    'M8 13V4.5a1.5 1.5 0 0 1 3 0V12m0-.5v-2a1.5 1.5 0 0 1 3 0V12m0-1.5a1.5 1.5 0 0 1 3 0V12m0-.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L5 19c-.3-.5-1.4-2.4-3.3-5.7a1.5 1.5 0 0 1 .5-2 1.9 1.9 0 0 1 2.3.3L6 13',
} as const;

/** Solid parts drawn under an icon's strokes. */
const FILLS: Partial<Record<keyof typeof PATHS, string>> = {
  play: 'M8 5v14l11-7z',
  mouse: 'M12 3h-2a4 4 0 0 0-4 4v4h6z',
};

/** Every icon's name. */
export type IconName = keyof typeof PATHS;
</script>

<script setup lang="ts">
const { name, size = '1em' } = defineProps<{ name: IconName; size?: string | number }>();
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="ui-icon"
  >
    <path v-if="FILLS[name]" :d="FILLS[name]" fill="currentColor" stroke="none" />
    <path :d="PATHS[name]" />
  </svg>
</template>

<style scoped>
.ui-icon {
  display: inline-block;
  flex: none;
  vertical-align: -0.125em;
}
</style>
