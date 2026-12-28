// Renn-Simulation. Liest den Ligastand, liefert eine Zielreihenfolge und schreibt nichts.
// Die MMR-Berechnung verarbeitet das Ergebnis danach wie jedes andere Rennen.
import { gauss } from './random.js';
import { trackForm } from './voting.js';

// Rauschen und Dämpfung bestimmen gemeinsam, ob Abstände bestehen bleiben. Ist das Rauschen größer,
// als das MMR-Modell annimmt, ziehen sich alle Werte zur Mitte zurück; ist es kleiner, laufen sie davon.
// Gemessen über 8 x 5000 Rennen: Spanne im Schnitt 1000 bis 1300 MMR bei stabiler Rangfolge.
const SATURATION = 2;     // größte wirksame Differenz zum Feld, in Vielfachen von `scale`
const DAMPING = 0.99;
const NOISE = 0.53;       // Standardabweichung der Tagesleistung, in Vielfachen von `scale`
const FORM = 0.4;
const TRACK = 0.35;
const PREFERENCE = 0.06;

/** Anteil des Item-Glücks: 0.7 (ohne Items) bis 1 (alle Items). */
export function itemLuck(items, allowed) {
  const total = items.reduce((s, i) => s + i.luck, 0);
  return 0.7 + 0.3 * (items.filter(i => allowed.includes(i.id)).reduce((s, i) => s + i.luck, 0) / total);
}

const taste = (prefs, trackId) => (prefs.favorites.includes(trackId) ? 1 : prefs.dislikes.includes(trackId) ? -1 : 0);

/** drivers: [{ id, mmr, trend, prefs, book }] -> [{ id, strength, noise, total }] vom Ersten zum Letzten */
export function simulateRace({ drivers, trackId, pool, scale, luck = 1, cfg }, rng) {
  const avg = drivers.reduce((s, d) => s + d.mmr, 0) / drivers.length;
  return drivers.map(d => {
    const gap = (d.mmr - avg) / scale;
    // Vorlieben sind über den Streckenpool zentriert: Niemand gewinnt dadurch im Schnitt Stärke.
    const bias = pool.reduce((s, id) => s + taste(d.prefs, id), 0) / pool.length;
    const strength = SATURATION * Math.tanh((DAMPING * gap) / SATURATION)
      + cfg.form * FORM * d.trend
      + cfg.track * TRACK * trackForm(d.book)
      + cfg.preference * PREFERENCE * (taste(d.prefs, trackId) - bias);
    const noise = gauss(rng) * NOISE * luck * d.prefs.consistency * cfg.noise;
    return { id: d.id, strength, noise, total: strength + noise };
  }).sort((a, b) => b.total - a.total);
}
