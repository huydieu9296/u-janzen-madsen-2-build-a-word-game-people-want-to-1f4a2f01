// Seeded random numbers for INKWELL. One tiny deterministic generator —
// mulberry32 — so the same seed always deals the same board, the same
// shuffle and the same game. The game builds one generator per game and
// passes it to every roll; nothing here ever touches Math.random, so a
// screenshot seed replays exactly.

/**
 * mulberry32: a small 32-bit generator with a long period and a good spread.
 * `seed` is any integer; it is folded to an unsigned 32-bit state first.
 * Returns a function that yields the next number in [0, 1) on each call.
 */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The game's generator: one mulberry32 stream per game, seeded from the
 * game's seed. Boards, shuffles and any later roll all draw from it, in
 * order, so the whole game is a pure function of its seed.
 */
export function createRandom(seed) {
  return mulberry32(seed);
}

/**
 * A whole number from 0 up to (but not including) `count`, drawn from the
 * generator. Used to pick words, cells and letters.
 */
export function randomInt(random, count) {
  if (count <= 0) return 0;
  return Math.floor(random() * count);
}

/**
 * A shuffled copy of `items` (Fisher-Yates), drawn from the generator. The
 * input array is left alone.
 */
export function shuffled(random, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomInt(random, i + 1);
    const held = out[i];
    out[i] = out[j];
    out[j] = held;
  }
  return out;
}
