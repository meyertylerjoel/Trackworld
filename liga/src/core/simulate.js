// Renn-Simulation. Liest den Ligastand, liefert eine Zielreihenfolge und schreibt nichts.
// Die MMR-Berechnung verarbeitet das Ergebnis danach wie jedes andere Rennen.
import { gauss } from './random.js';
import { trackForm } from './voting.js';

// Tagesform (gilt ein ganzes Turnier) und Rennzufall bestimmen, wie klar ein Turnier ausgeht. Mit diesen Werten holt der
// Sieger eines Turniers über 12 Rennen im Schnitt 160 von 180 Punkten und 7 Siege, der Letzte 20 Punkte.
// Gemessen über 6 x 3600 Rennen bleibt die Rangfolge stabil und die MMR der COMs etwa zwischen 800 und 3100.
const SATURATION = 1;     // größte wirksame Differenz zum Feld, in Vielfachen von `scale`
const SLOPE = 1.6;        // wie stark ein kleiner MMR-Abstand wirkt; über 1 festigt sich die Rangfolge, SATURATION begrenzt sie
const DAY = 0.45;         // Standardabweichung der Tagesform, in Vielfachen von `scale`
const NOISE = 0.4;        // Standardabweichung des Zufalls je Rennen
const FORM = 0.4;
const TRACK = 0.35;
const PREFERENCE = 0.06;

/** Anteil des Item-Glücks: 0.7 (ohne Items) bis 1 (alle Items). */
export function itemLuck(items, allowed) {
  const total = items.reduce((s, i) => s + i.luck, 0);
  return 0.7 + 0.3 * (items.filter(i => allowed.includes(i.id)).reduce((s, i) => s + i.luck, 0) / total);
}

/** Lost die Tagesform; sie ist im Schnitt 0, bevorzugt also niemanden. */
export const dayForm = rng => gauss(rng) * DAY;

const taste = (prefs, trackId) => (prefs.favorites.includes(trackId) ? 1 : prefs.dislikes.includes(trackId) ? -1 : 0);

/** drivers: [{ id, mmr, trend, prefs, book, day? }] -> [{ id, strength, noise, total }] vom Ersten zum Letzten */
export function simulateRace({ drivers, trackId, pool, scale, luck = 1, cfg }, rng) {
  const avg = drivers.reduce((s, d) => s + d.mmr, 0) / drivers.length;
  return drivers.map(d => {
    const gap = (d.mmr - avg) / scale;
    // Vorlieben sind über den Streckenpool zentriert: Niemand gewinnt dadurch im Schnitt Stärke.
    const bias = pool.reduce((s, id) => s + taste(d.prefs, id), 0) / pool.length;
    const strength = SATURATION * Math.tanh((SLOPE * gap) / SATURATION)
      + cfg.form * (FORM * d.trend + (d.day ?? 0))
      + cfg.track * TRACK * trackForm(d.book)
      + cfg.preference * PREFERENCE * (taste(d.prefs, trackId) - bias);
    const noise = gauss(rng) * NOISE * luck * d.prefs.consistency * cfg.noise;
    return { id: d.id, strength, noise, total: strength + noise };
  }).sort((a, b) => b.total - a.total);
}
