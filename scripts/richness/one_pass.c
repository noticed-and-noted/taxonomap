/*
 * One-pass NEST: species richness for every hex straight from a sorted list of (hex, species, records).
 *
 * Each species needs only three running totals over a hex and its 18 neighbours: its records, the effort of the hexes
 * that hold it, and how many hexes hold it. group_map.c feeds it.
 *
 * A hex's effort is its share of the nearby records, not their number as in the full NEST model, so the term for how
 * well the hex itself was searched barely acts. That is deliberate: with a number, and the settings fitted again on the
 * same region, held-out error fell where surroundings are thin (0.60 to 0.56) but rose more where they are well recorded
 * (0.37 to 0.44). Change the two together, and measure.
 */
typedef unsigned u32;
typedef float Floats __attribute__((vector_size(16)));
typedef int Ints __attribute__((vector_size(16)));

enum { LANES = 4, AROUND = 19, INNER = 7, OUTER_STEP = 8, PATTERNS = 128, PATTERN_VECTORS = PATTERNS / LANES };
enum { MINIMUM_SPECIES = 6, MINIMUM_HEXES = 5, FRESCALO_STEPS = 30 };

static const float OUTER_WEIGHT = 0.6f, DOUBT = 1, NEST_SHARE = 0.8f;
static const float BASE_CHANCE = 0.2f, CHANCE_SLOPE = 3.5f, TYPICAL_SINGLES = 0.25f, LEAST_CHANCE = 0.02f, MOST_CHANCE = 0.95f;
static const float FRESCALO_PHI = 0.74f, FRESCALO_SETTLED = 1e-5f, NEARLY_ONE = 1 - 1e-6f, LOG_2 = 0.69314718f;

/* One species' running totals. Kept together so each record touches one cache line. */
typedef struct {
  float records, effort;
  u32 pattern; /* hexes holding it: inner ones + 8 × outer ones */
  float here;  /* 1 when the hex being estimated holds it */
} Tally;

/* The species around one hex, packed for four-at-a-time sums. */
typedef struct {
  float *records, *effort, *odds, *here;
} Columns;

typedef struct {
  int inner, outer;
  float effort, weight;
} Around;

static Floats all(float value) { return (Floats){value, value, value, value}; }
static float sum(Floats lanes) { return lanes[0] + lanes[1] + lanes[2] + lanes[3]; }
static Floats *vectors(float *values) { return (Floats *)values; }
static Floats only(Floats values, Ints mask) { return (Floats)((Ints)values & mask); }
static float clamp(float value, float low, float high) { return value < low ? low : value > high ? high : value; }

static Floats exponent(Floats value) {
  Ints power = __builtin_convertvector(value * all(1 / LOG_2) - all(0.5f), Ints);
  Floats rest = value - __builtin_convertvector(power, Floats) * all(LOG_2);
  Floats series = all(1 / 720.f);
  for (int term = 5; term >= 0; term--) {
    static const float INVERSE_FACTORIAL[] = {1, 1, 1 / 2.f, 1 / 6.f, 1 / 24.f, 1 / 120.f};
    series = series * rest + all(INVERSE_FACTORIAL[term]);
  }
  return only(series * (Floats)((power + 127) << 23), value > all(-87));
}

static float logarithm(float value) {
  union { float number; u32 bits; } parts = {value};
  int power = (int)(parts.bits >> 23) - 127;
  parts.bits = (parts.bits & 0x7fffff) | 0x3f800000;
  if (parts.number > 1.41421356f) { parts.number *= 0.5f; power++; }
  float ratio = (parts.number - 1) / (parts.number + 1), square = ratio * ratio;
  return power * LOG_2 + 2 * ratio * (1 + square * (1 / 3.f + square * (1 / 5.f + square * (1 / 7.f + square / 9))));
}

static float pattern_weight(int pattern) { return pattern % OUTER_STEP + OUTER_WEIGHT * (pattern / OUTER_STEP); }

/* The recorded hexes within two rings: how many, their records and their total weight. */
static Around look_around(const int *near, const float *totals) {
  Around around = {0, 0, 0, 0};
  for (int place = 0; place < AROUND; place++) {
    if (near[place] < 0) continue;
    if (place < INNER) around.inner++; else around.outer++;
    around.effort += totals[near[place]];
  }
  around.weight = around.inner + OUTER_WEIGHT * around.outer;
  return around;
}

/* Adds one hex's records to the tallies, listing species met for the first time. Returns how many are listed. */
static u32 add_hex(Tally *tallies, u32 *listed, u32 count, const u32 *species, const float *records, u32 rows, float effort, u32 step) {
  for (u32 row = 0; row < rows; row++) {
    Tally *tally = &tallies[species[row]];
    if (!tally->pattern) listed[count++] = species[row];
    tally->pattern += step;
    tally->records += records[row];
    tally->effort += effort;
  }
  return count;
}

/* Prior odds of a species being here, for every pattern of hexes that hold it. `chance` stands in where it is unrecorded. */
static void fill_odds(float *odds, float weight, float chance) {
  for (int pattern = 0; pattern < PATTERNS; pattern++) {
    float held = pattern_weight(pattern);
    float nearby = chance * weight + (1 - chance) * (held < weight ? held : weight) + DOUBT / 2;
    odds[pattern] = nearby / (weight + DOUBT - nearby);
  }
}

/* Moves the tallies into packed columns and clears them; counts species by pattern for Frescalo. */
static void pack(Tally *tallies, const u32 *listed, u32 count, const float *odds, Columns columns, float *by_pattern) {
  for (u32 index = 0; index < count; index++) {
    Tally *tally = &tallies[listed[index]];
    columns.records[index] = tally->records;
    columns.effort[index] = tally->effort;
    columns.odds[index] = odds[tally->pattern];
    columns.here[index] = tally->here;
    by_pattern[tally->pattern]++;
    *tally = (Tally){0, 0, 0, 0};
  }
  for (u32 index = count; index % LANES; index++) {
    columns.records[index] = columns.odds[index] = columns.here[index] = 0;
    columns.effort[index] = 1;
  }
}

/* Species here, plus each other one's chance of being here, plus a share of those nobody nearby has recorded. */
static float add_chances(Columns columns, u32 count, float chance, float effort, float once, float twice) {
  Floats low = all(chance), rest = all(1 - chance), one = all(1), reach = all(0);
  for (u32 index = 0; index < count; index += LANES) {
    Floats readiness = *vectors(columns.records + index) / (low + rest * *vectors(columns.effort + index));
    reach += readiness * (low + rest * *vectors(columns.here + index));
  }
  Floats own = all(effort / sum(reach)), total = all(0), rare_total = all(0), rare_count = all(0);
  for (u32 index = 0; index < count; index += LANES) {
    Floats records = *vectors(columns.records + index), here = *vectors(columns.here + index);
    Floats readiness = records / (low + rest * *vectors(columns.effort + index));
    Floats odds = *vectors(columns.odds + index) / (one + readiness * own);
    Floats present = odds / (one + odds);
    present += here * (one - present);
    Ints rare = (records > all(0.5f)) & (records < all(2.5f));
    total += present;
    rare_total += only(present, rare);
    rare_count += only(one, rare);
  }
  float rare = sum(rare_count), unseen = once * (once - 1) / (2 * (twice + 1));
  if (unseen > 2.f * count) unseen = 2.f * count;
  return sum(total) + (rare > 0 ? unseen * sum(rare_total) / rare : 0);
}

static void fill_log_absent(float *log_absent, float weight) {
  for (int pattern = 0; pattern < PATTERNS; pattern++) {
    float share = pattern_weight(pattern) / weight;
    log_absent[pattern] = logarithm(1 - (share < NEARLY_ONE ? share : NEARLY_ONE));
  }
}

/* Frescalo (Hill 2012) over the patterns, solving for its effort by Newton steps from the last hex's answer. */
static float frescalo(const Floats *by_pattern, const Floats *log_absent, float *effort) {
  float richness = 0;
  for (int step = 0; step < FRESCALO_STEPS; step++) {
    Floats total = all(0), squares = all(0), total_slope = all(0), squares_slope = all(0);
    for (int index = 0; index < PATTERN_VECTORS; index++) {
      Floats power = all(*effort) * log_absent[index], absent = exponent(power);
      Floats present = all(1) - absent, slope = -power * absent;
      total += by_pattern[index] * present;
      squares += by_pattern[index] * present * present;
      total_slope += by_pattern[index] * slope;
      squares_slope += by_pattern[index] * all(2) * present * slope;
    }
    richness = sum(total);
    float miss = sum(squares) / richness - FRESCALO_PHI;
    if (miss < FRESCALO_SETTLED && miss > -FRESCALO_SETTLED) break;
    float slope = (sum(squares_slope) * richness - sum(squares) * sum(total_slope)) / (richness * richness);
    float move = slope > 1e-6f ? -miss / slope : miss < 0 ? 1 : -1;
    *effort = clamp(*effort * exponent(all(clamp(move, -1.5f, 1.5f)))[0], 1e-6f, 1e6f);
  }
  return richness;
}

/*
 * Estimates hexes `from` to `to`. `starts` holds each hex's first row; `near` 19 hex numbers each (own, inner ring,
 * outer ring, -1 for none); `totals` each hex's records. `tallies` must be zero. `depths`
 * gets the records per species around each hex. Both get -1 where there is too little to judge.
 */
static void estimate(
    const u32 *starts, const u32 *species, const float *records, const int *near, const float *totals, int from, int to,
    Tally *tallies, u32 *listed, float *work, int most_species, float *depths, float *richness) {
  Floats odds[PATTERN_VECTORS], by_pattern[PATTERN_VECTORS], log_absent[PATTERN_VECTORS];
  Columns columns = {work, work + most_species, work + 2 * most_species, work + 3 * most_species};
  float effort = 1, log_weight = -1;
  for (int hex = from; hex < to; hex++) {
    u32 first = starts[hex], found = starts[hex + 1] - first, count = 0;
    Around around = look_around(near + hex * AROUND, totals);
    depths[hex] = richness[hex] = -1;
    if (found < MINIMUM_SPECIES || around.inner + around.outer < MINIMUM_HEXES) continue;

    for (int place = 0; place < AROUND; place++) {
      int other = near[hex * AROUND + place];
      if (other < 0) continue;
      count = add_hex(tallies, listed, count, species + starts[other], records + starts[other],
                      starts[other + 1] - starts[other], totals[other] / around.effort, place < INNER ? 1 : OUTER_STEP);
    }
    for (u32 row = first; row < first + found; row++) tallies[species[row]].here = 1;

    float once = 0, twice = 0;
    for (u32 index = 0; index < count; index++) {
      once += tallies[listed[index]].records == 1;
      twice += tallies[listed[index]].records == 2;
    }
    float chance = clamp(BASE_CHANCE + CHANCE_SLOPE * (once / count - TYPICAL_SINGLES), LEAST_CHANCE, MOST_CHANCE);
    fill_odds((float *)odds, around.weight, chance);
    for (int index = 0; index < PATTERN_VECTORS; index++) by_pattern[index] = all(0);
    pack(tallies, listed, count, (float *)odds, columns, (float *)by_pattern);

    if (around.weight != log_weight) fill_log_absent((float *)log_absent, log_weight = around.weight);
    float standard = frescalo(by_pattern, log_absent, &effort);
    if (standard < found) standard = found;
    float total = add_chances(columns, count, chance, totals[hex] / around.effort, once, twice);
    float blend = exponent(all(NEST_SHARE * logarithm(total) + (1 - NEST_SHARE) * logarithm(standard)))[0];
    depths[hex] = around.effort / count;
    richness[hex] = blend < found ? found : blend;
  }
}
