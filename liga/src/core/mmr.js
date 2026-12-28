// MMR-Berechnung. Kennt weder Simulation noch Oberfläche.
//
// Ein Rennen mit N Fahrern zählt als N-1 direkte Duelle pro Fahrer:
//   P(i schlägt j)   = 1 / (1 + 10^((MMR_j - MMR_i) / scale))
//   erwarteter Platz = 1 + Summe der Wahrscheinlichkeiten, dass j vor i landet
//   Änderung_i       = Feldfaktor * Summe_j K_ij * (Ergebnis_ij - P_ij) / (N-1)
// In Teamrennen läuft die Summe nur über Gegner: Teamkollegen nehmen sich gegenseitig keine MMR ab.
//
// K_ij ist das geometrische Mittel der Gewichte beider Fahrer. Dadurch ist jedes Rennen
// ein Nullsummenspiel (keine Inflation) und ein Sieg kostet nie MMR.
//
// Das Gewicht K eines Fahrers besteht aus:
//  - Unsicherheit: viele Rennen -> kleine Ausschläge, einzelne Ausreißer verpuffen.
//  - Trend: Liegt jemand anhaltend über oder unter der Erwartung, wächst K, damit echte
//    Unterschiede sichtbar werden. Bei zufälligem Auf und Ab heben sich die Abweichungen
//    auf und K bleibt klein. Es gibt bewusst keine Rückführung zum Mittelwert.

const TREND_MEMORY = 0.9;
const TREND_NOISE = 0.05; // bis hier gilt der Trend als Zufall
const TREND_FULL = 0.2;   // ab hier wirkt das volle Trendgewicht
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export const newRating = rules => ({ mmr: rules.start, sure: 0, trend: 0 });

export const uncertainty = (rating, rules) =>
  Math.max(rules.rdMin, rules.rdNew / Math.sqrt(1 + rating.sure / rules.rdGames));

export const winChance = (a, b, rules) => 1 / (1 + 10 ** ((b - a) / rules.scale));

export function weight(rating, rules) {
  const t = clamp((Math.abs(rating.trend) - TREND_NOISE) / (TREND_FULL - TREND_NOISE), 0, 1);
  return rules.kNew * (uncertainty(rating, rules) / rules.rdNew) * (rules.trendMin + t * (rules.trendMax - rules.trendMin));
}

/** entries: [{ id, pos, rating, team? }], Teams sind gleich groß -> [{ id, pos, before, after, delta, expected, field, k, residual, rating }] */
export function rateRace(entries, rules) {
  const n = entries.length;
  const k = entries.map(e => weight(e.rating, rules));
  const mates = (a, b) => a.team !== undefined && a.team === b.team;
  const rivals = entries.filter(o => !mates(entries[0], o)).length - (entries[0].team === undefined ? 1 : 0);
  const size = Math.sqrt(rivals / 11); // kleine Felder sagen weniger aus
  return entries.map((e, i) => {
    let delta = 0, wins = 0, field = 0;
    entries.forEach((o, j) => {
      if (i === j) return;
      const p = winChance(e.rating.mmr, o.rating.mmr, rules);
      wins += p;
      if (mates(e, o)) return;
      field += o.rating.mmr;
      delta += Math.sqrt(k[i] * k[j]) * ((e.pos < o.pos ? 1 : 0) - p);
    });
    delta *= size / rivals;
    const expected = n - wins;
    const residual = (expected - e.pos) / (n - 1);
    const after = e.rating.mmr + delta;
    return {
      id: e.id, pos: e.pos, before: e.rating.mmr, after, delta, expected, field: field / rivals, k: k[i], residual,
      rating: { mmr: after, sure: e.rating.sure + (n - 1) / 11, trend: TREND_MEMORY * e.rating.trend + (1 - TREND_MEMORY) * residual },
    };
  });
}

/** Saisonwechsel: keep = 1 behält alles, 0 setzt vollständig zurück. */
export const resetRating = (r, keep, rules) => ({
  mmr: rules.start + (r.mmr - rules.start) * keep, sure: r.sure * keep, trend: r.trend * keep,
});
