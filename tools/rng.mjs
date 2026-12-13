// Counter-based, deterministic randomness (docs/02 §5).
//
// There is no shared random stream. Every draw is a pure hash of its context:
//   rand(worldSeed, stream, ...keys)
// so a draw for one decision can never be shifted by an unrelated decision
// ("butterfly isolation"). Only Math.imul and 32-bit integer operations are
// used, which behave identically in every JavaScript engine.

export function str32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mix(h, k) {
  k = Math.imul(k >>> 0, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  k = Math.imul(k, 0x1b873593);
  h ^= k;
  h = (h << 13) | (h >>> 19);
  return (Math.imul(h, 5) + 0xe6546b64) >>> 0;
}

function fmix(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

// The hash of a string never changes, and the same few strings (seeds, stream names,
// kinds) are hashed again and again: keep them. Cleared when it grows, so names made
// on the fly cannot fill memory. Only speed changes, never a value.
const STR32 = new Map();
function str32Kept(s) {
  let h = STR32.get(s);
  if (h === undefined) {
    h = str32(s);
    if (STR32.size >= 4096) STR32.clear();
    STR32.set(s, h);
  }
  return h;
}

const key32 = (k) => (typeof k === 'string' ? str32Kept(k) : k >>> 0);

/** A uint32 that depends only on (seed, stream, keys). */
export function rand(seed, stream, ...keys) {
  let h = mix(0x9e3779b9, key32(seed));
  h = mix(h, str32Kept(stream));
  for (const k of keys) h = mix(h, key32(k));
  return fmix(h ^ (keys.length + 2));
}

// n * r < 2^53 for n < 2^21, and dividing by 2^32 is exact, so this is
// identical on every device.
const below = (r, n) => Math.floor((r * n) / 4294967296);

/** A sequence of draws for one decision context: draw i is rand(..., i). */
export function cursor(seed, stream, ...keys) {
  let i = 0;
  const next = () => rand(seed, stream, ...keys, i++);
  const api = {
    next,
    below: (n) => below(next(), n),
    range: (lo, hi) => lo + below(next(), hi - lo + 1),
    chance: (pct) => below(next(), 100) < pct,
    pick: (arr) => arr[below(next(), arr.length)],
    weighted: (pairs) => {
      // pairs: [[value, weight], ...] with integer weights
      let total = 0;
      for (const [, w] of pairs) total += w;
      let r = below(next(), total);
      for (const [v, w] of pairs) {
        if (r < w) return v;
        r -= w;
      }
      return pairs[pairs.length - 1][0];
    },
    shuffle: (arr) => {
      const out = arr.slice();
      for (let j = out.length - 1; j > 0; j--) {
        const k = below(next(), j + 1);
        [out[j], out[k]] = [out[k], out[j]];
      }
      return out;
    },
  };
  return api;
}
