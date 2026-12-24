<script setup lang="ts">
/** How the game is played, and which parts of it are real. */
</script>

<template>
  <div class="space-y-3 border-t border-border pt-4 text-sm text-muted">
    <details>
      <summary class="cursor-pointer font-medium text-text">How to play</summary>
      <ul class="mt-2 list-disc space-y-1.5 pl-5">
        <li>Each turn is three years. Pick a ship to stow away on, spend your points, then end the turn.</li>
        <li>On land you spread by yourself, wherever the climate suits you: the lighter land on the globe.</li>
        <li>The more of a country you fill, the sooner it notices. Then it searches ships, and later it kills.</li>
        <li>Lying low slows you down, but countries notice far less and kill half as much.</li>
        <li>Hold 70% of the world you could live in to win. You have until 2026.</li>
        <li>Everyone who plays on the same day gets the same ships and the same luck.</li>
      </ul>
    </details>
    <details>
      <summary class="cursor-pointer font-medium text-text">What is real, and what isn’t</summary>
      <div class="mt-2 space-y-2">
        <p>
          Real: the ports, the climate of each place, the sea routes’ lengths, where and by when the real species has
          been recorded (GBIF.org), and the countries where it is listed as introduced or invasive (GRIIS).
        </p>
        <p>
          Invented: the strengths, the odds, the points, the headlines and what every country does about you. In reality
          most of these species had already left home by 1900. Records also lag behind arrivals, so the real spread was
          earlier than its map shows.
        </p>
        <p>
          Sources: GBIF.org; Pagad et al. (2022), Country Compendium of the Global Register of Introduced and Invasive
          Species, CC BY 4.0; ERA5 climate, 1990 to 2017, Copernicus Climate Change Service, through WeatherBench 2;
          Natural Earth.
        </p>
      </div>
    </details>
  </div>
</template>
