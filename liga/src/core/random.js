// Zufall ist überall ein injizierter `rng()`; Tests nutzen den Seed-Generator.
export const secureRng = () => {
  const buf = new Uint32Array(256);
  let i = buf.length;
  return () => {
    if (i >= buf.length) { crypto.getRandomValues(buf); i = 0; }
    return buf[i++] / 2 ** 32;
  };
};

export const seededRng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

export const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export const shuffle = (list, rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Zieht Felder reihum aus einem gemischten Stapel, sodass alle gleich oft fahren. */
export function dealer(ids, size, rng) {
  let deck = [];
  return () => {
    if (ids.length <= size) return ids;
    const field = [];
    while (field.length < size) {
      let i = deck.findIndex(id => !field.includes(id));
      if (i < 0) { deck.push(...shuffle(ids, rng)); i = deck.findIndex(id => !field.includes(id)); }
      field.push(...deck.splice(i, 1));
    }
    return field;
  };
}

export const weighted = (list, weights, rng) => {
  let r = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) if ((r -= weights[i]) < 0) return list[i];
  return list[list.length - 1];
};

export const gauss = rng => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
