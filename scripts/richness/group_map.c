/*
 * One species group's map: totals, coverage and one-pass NEST richness for every hex that holds the group.
 * bake.py calls this once per group and hex size.
 */
#include <stdlib.h>
#include <string.h>

#include "one_pass.c"

enum { ALIGNMENT = 64, CELLS_PER_SORT = 16 };

/* What bake.py keeps for each hex. `cells` says which hex a row is for; the rest line up with it. */
typedef struct {
  u32 *cells, *found;
  double *records;
  float *coverage, *depths, *richness;
} GroupMap;

static int ascending(const void *left, const void *right) {
  u32 first = *(const u32 *)left, second = *(const u32 *)right;
  return (first > second) - (first < second);
}

/* The share of records from species already found (Chao and Jost 2012), or -1 for a single record. */
static float coverage_of(double records, double once, double twice) {
  if (records < 2) return -1;
  if (once == 0) return 1;
  double seen = twice > 0 ? (records - 1) * once : (records - 1) * (once - 1);
  return (float)(1 - once / records * seen / (seen + 2 * (twice > 0 ? twice : 1)));
}

/* Counts each hex's rows in `slots`, and lists the hexes met in rising order. */
static u32 list_cells(const u32 *row_cells, u32 rows, u32 all_cells, int *slots, u32 *cells) {
  u32 held = 0;
  for (u32 row = 0; row < rows; row++) {
    if (slots[row_cells[row]]++ == 0) cells[held++] = row_cells[row];
  }
  if (held < all_cells / CELLS_PER_SORT) {
    qsort(cells, held, sizeof *cells, ascending);
    return held;
  }
  held = 0;
  for (u32 cell = 0; cell < all_cells; cell++) {
    if (slots[cell]) cells[held++] = cell;
  }
  return held;
}

/* Turns the counts in `slots` into each hex's place in the list plus one, and fills where each hex's rows start. */
static void place_cells(const u32 *cells, u32 held, int *slots, u32 *starts) {
  starts[0] = 0;
  for (u32 place = 0; place < held; place++) {
    starts[place + 1] = starts[place] + slots[cells[place]];
    slots[cells[place]] = place + 1;
  }
}

/* Totals and coverage for each hex. */
static void add_up(const u32 *starts, const float *records, u32 held, float *totals, GroupMap map) {
  for (u32 place = 0; place < held; place++) {
    double sum = 0, once = 0, twice = 0;
    for (u32 row = starts[place]; row < starts[place + 1]; row++) {
      sum += records[row];
      once += records[row] == 1;
      twice += records[row] == 2;
    }
    map.found[place] = starts[place + 1] - starts[place];
    map.records[place] = totals[place] = sum;
    map.coverage[place] = coverage_of(sum, once, twice);
  }
}

static void *zeroed(size_t bytes) {
  size_t padded = (bytes + 2 * ALIGNMENT) / ALIGNMENT * ALIGNMENT;
  return memset(aligned_alloc(ALIGNMENT, padded), 0, padded);
}

/*
 * Rows are one species in one hex, in any order. `near` holds the 19 hexes around each of `all_cells`, -1 for none.
 * `slots` has a zero for each of `all_cells`, and is left that way. Returns how many hexes hold the group.
 */
u32 group_map(const u32 *row_cells, const u32 *row_species, const u32 *row_records, u32 rows, u32 first_species,
              u32 species_count, const int *near, u32 all_cells, int *slots, GroupMap *map) {
  u32 held = list_cells(row_cells, rows, all_cells, slots, map->cells);
  u32 *starts = zeroed((held + 1) * sizeof(u32)), *next = zeroed((held + 1) * sizeof(u32));
  u32 *species = zeroed(rows * sizeof(u32));
  float *records = zeroed(rows * sizeof(float)), *totals = zeroed(held * sizeof(float));
  place_cells(map->cells, held, slots, starts);
  memcpy(next, starts, held * sizeof(u32));
  for (u32 row = 0; row < rows; row++) {
    u32 at = next[slots[row_cells[row]] - 1]++;
    species[at] = row_species[row] - first_species;
    records[at] = row_records[row];
  }
  add_up(starts, records, held, totals, *map);

  int *around = zeroed(held * AROUND * sizeof(int));
  for (u32 place = 0; place < held * AROUND; place++) {
    int cell = near[(size_t)map->cells[place / AROUND] * AROUND + place % AROUND];
    around[place] = cell < 0 ? -1 : slots[cell] - 1;
  }
  u32 room = (species_count + LANES) / LANES * LANES;
  Tally *tallies = zeroed(room * sizeof(Tally));
  u32 *listed = zeroed(room * sizeof(u32));
  float *work = zeroed(room * 4 * sizeof(float));
  estimate(starts, species, records, around, totals, 0, held, tallies, listed, work, room, map->depths, map->richness);

  for (u32 place = 0; place < held; place++) slots[map->cells[place]] = 0;
  void *used[] = {starts, next, species, records, totals, around, tallies, listed, work};
  for (u32 index = 0; index < sizeof used / sizeof *used; index++) free(used[index]);
  return held;
}
