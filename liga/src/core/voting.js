// Streckenabstimmung: eine Stimme pro Teilnehmer, gezogen wird gleichverteilt unter den Stimmen.
import { shuffle, weighted } from './random.js';

export const FAVORITES = 6;
export const DISLIKES = 6;

/** Jeder COM bekommt gleich viele Vorlieben und Abneigungen. Ohne Vorgabe werden die Lieblingsstrecken gelost. */
export function assignPreferences(trackIds, rng, favorites = []) {
  const mixed = [...favorites, ...shuffle(trackIds.filter(id => !favorites.includes(id)), rng)];
  return {
    favorites: mixed.slice(0, FAVORITES),
    dislikes: mixed.slice(FAVORITES, FAVORITES + DISLIKES),
    loyalty: 0.8 + rng() * 0.4,      // Faktor auf die eingestellte Lieblingsstrecken-Quote
    consistency: 0.85 + rng() * 0.3, // Streuung; ändert den erwarteten Platz nicht
  };
}

/** Durchschnittliche Abweichung von der Erwartung auf einer Strecke, bei wenig Daten nahe 0. */
export const trackForm = book => (book && book.n ? book.residual / (book.n + 4) : 0);

export function voteWeights({ pool, prefs, bookOf, loyalty }) {
  const favs = new Set(prefs.favorites);
  const raw = pool.map(id => {
    const book = bookOf(id);
    const habit = 1 + 0.15 * Math.min(book?.votes ?? 0, 6);
    return habit * Math.exp(3 * trackForm(book)) * (prefs.dislikes.includes(id) ? 0.4 : 1);
  });
  const sum = isFav => pool.reduce((s, id, i) => s + (favs.has(id) === isFav ? raw[i] : 0), 0);
  const favSum = sum(true), restSum = sum(false);
  const share = favSum && restSum ? Math.min(0.9, loyalty * prefs.loyalty) : favSum ? 1 : 0;
  return pool.map((id, i) => (favs.has(id) ? (share * raw[i]) / favSum : ((1 - share) * raw[i]) / restSum));
}

export const comVote = (opts, rng) => weighted(opts.pool, voteWeights(opts), rng);

/** votes: [{ p, trackId }] -> [{ trackId, count, chance, voters }] */
export function tally(votes) {
  const map = new Map();
  for (const v of votes) {
    if (!map.has(v.trackId)) map.set(v.trackId, { trackId: v.trackId, count: 0, voters: [] });
    const t = map.get(v.trackId);
    t.count++;
    t.voters.push(v.p);
  }
  return [...map.values()].map(t => ({ ...t, chance: t.count / votes.length })).sort((a, b) => b.count - a.count);
}

export const drawVote = (votes, rng) => Math.floor(rng() * votes.length);

export function openPool(pool, played, avoidRepeats) {
  const free = avoidRepeats ? pool.filter(id => !played.includes(id)) : pool;
  return free.length ? free : pool;
}
