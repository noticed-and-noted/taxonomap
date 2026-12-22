/**
 * NEST in the browser. The same model as neighbours.py, with one row of `table` per species and column 0 the cell.
 */
const SETTINGS = { doubt: 3, richnessDoubt: 1000, spread: 0.55, minimumNeighbours: 4, minimumSpecies: 6 };
const CLUMPING = 1.5;
const STEPS = 40;
const FRESCALO_PHI = 0.74;
const FRESCALO_STEPS = 100;
const SETTLED = 1e-7;
const INTERVAL_WIDTH = 1.645;

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** Richness at Frescalo's standard effort (Hill 2012). */
export function frescalo(table, weights, speciesCount) {
  const width = weights.length;
  const totalWeight = sum(weights);
  const logAbsent = [];
  for (let species = 0; species < speciesCount; species++) {
    let share = 0;
    for (let cell = 0; cell < width; cell++) share += table[species * width + cell] > 0 ? weights[cell] : 0;
    if (share > 0) logAbsent.push(Math.log(1 - Math.min(share / totalWeight, 1 - 1e-6)));
  }

  let effort = 1;
  let richness = 0;
  for (let step = 0; step < FRESCALO_STEPS; step++) {
    let squares = 0;
    richness = 0;
    for (const value of logAbsent) {
      const rescaled = 1 - Math.exp(effort * value);
      richness += rescaled;
      squares += rescaled * rescaled;
    }
    const change = FRESCALO_PHI / (squares / richness);
    effort *= change;
    if (Math.abs(change - 1) < SETTLED) break;
  }
  return richness;
}

/** Records per species and per cell. */
function totals(table, speciesCount, width) {
  const bySpecies = new Float64Array(speciesCount);
  const byCell = new Float64Array(width);
  table.forEach((count, index) => {
    bySpecies[Math.floor(index / width)] += count;
    byCell[index % width] += count;
  });
  return { bySpecies, byCell };
}

/** One round of the fit: updates every chance of presence, and returns the sums the next round needs. */
function updatePresence(state, weights, totalWeight) {
  const { table, present, effort, richer, bySpecies, width } = state;
  const reach = new Float64Array(width);
  const found = new Float64Array(width);
  const expected = new Float64Array(width);
  const readiness = new Float64Array(bySpecies.length);

  for (let species = 0, row = 0; species < bySpecies.length; species++, row += width) {
    let reached = 0;
    for (let cell = 0; cell < width; cell++) reached += present[row + cell] * effort[cell];
    readiness[species] = bySpecies[species] / reached;
    for (let cell = 0; cell < width; cell++) reach[cell] += readiness[species] * present[row + cell];
  }
  for (let cell = 0; cell < width; cell++) effort[cell] = state.byCell[cell] / Math.max(reach[cell], 1e-12);

  for (let species = 0, row = 0; species < bySpecies.length; species++, row += width) {
    let nearby = SETTINGS.doubt / 2;
    for (let cell = 0; cell < width; cell++) nearby += present[row + cell] * weights[cell];
    const common = nearby / (totalWeight + SETTINGS.doubt);
    const commonOdds = common / (1 - common);
    for (let cell = 0; cell < width; cell++) {
      const prior = commonOdds * richer[cell];
      expected[cell] += prior / (1 + prior);
      if (table[row + cell] === 0) {
        const looked = 1 + (readiness[species] * effort[cell]) / CLUMPING;
        const odds = prior / (looked * Math.sqrt(looked)); // looked ** -CLUMPING, for a clumping of 1.5
        present[row + cell] = odds / (1 + odds);
      }
      found[cell] += present[row + cell];
    }
  }
  return { found, expected };
}

/** Each species' chance of being present in each cell. */
function fitPresence(table, weights, speciesCount) {
  const width = weights.length;
  const { bySpecies, byCell } = totals(table, speciesCount, width);
  const records = sum(byCell);
  const state = {
    table,
    width,
    bySpecies,
    byCell,
    present: Float64Array.from(table, (count) => (count > 0 ? 1 : 0.5)),
    effort: byCell.map((count) => count / records),
    richer: new Float64Array(width).fill(1),
  };
  const totalWeight = sum(weights);

  for (let step = 0; step < STEPS; step++) {
    const { found, expected } = updatePresence(state, weights, totalWeight);
    const doubt = SETTINGS.richnessDoubt;
    state.richer = state.richer.map((value, cell) => (value * (found[cell] + doubt)) / (expected[cell] + doubt));
    const middle = Math.exp(sum(state.richer.map(Math.log)) / width);
    state.richer = state.richer.map((value) => value / middle);
  }
  return { present: state.present, bySpecies };
}

/** Species nobody has recorded in any of the cells: Chao's bound for the area, times this cell's likely share. */
function beyondNeighbours({ present, bySpecies }, width) {
  let [once, twice, rare, chance] = [0, 0, 0, 0];
  bySpecies.forEach((count, species) => {
    if (count > 2) return;
    rare++;
    once += count === 1;
    twice += count === 2;
    chance += present[species * width];
  });
  if (rare === 0) return 0;
  return (Math.min((once * (once - 1)) / (2 * (twice + 1)), 2 * bySpecies.length) * chance) / rare;
}

/**
 * Estimates a cell's species from its own records and its recorded neighbours'.
 * @returns the estimate with a 90% range and each species' chance of presence, or null when there is too little to judge
 */
export function nest(table, weights, speciesCount) {
  const width = weights.length;
  let observed = 0;
  for (let species = 0; species < speciesCount; species++) observed += table[species * width] > 0;
  if (observed < SETTINGS.minimumSpecies || width - 1 < SETTINGS.minimumNeighbours) return null;

  const fit = fitPresence(table, weights, speciesCount);
  const chances = Array.from({ length: speciesCount }, (_, species) => fit.present[species * width]);
  const own = sum(chances) + beyondNeighbours(fit, width);
  const richness = Math.sqrt(own * Math.max(frescalo(table, weights, speciesCount), observed));
  const unseen = Math.max(richness - observed, 0);
  const factor = Math.exp(INTERVAL_WIDTH * Math.sqrt(SETTINGS.spread ** 2 + 1 / Math.max(unseen, 1)));
  return {
    observed,
    richness: observed + unseen,
    low: observed + unseen / factor,
    high: observed + unseen * factor,
    chances,
  };
}
