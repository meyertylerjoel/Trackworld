// Jeder Rang außer dem höchsten hat drei Stufen; I ist der Einstieg, III die beste. Auf- und Abstieg
// gelten sofort an der Grenze.
const ROMAN = ['I', 'II', 'III'];

export function rankSteps(tiers) {
  const steps = [];
  tiers.forEach((t, i) => {
    const next = tiers[i + 1]?.min;
    if (next === undefined) return steps.push({ tier: i, div: null, lo: t.min, name: t.name, label: t.name, color: t.color });
    // Der unterste Rang reicht bis 0; seine Stufen sind so breit wie die des nächsten Rangs.
    const width = i === 0 && tiers[2] ? Math.min(next - t.min, tiers[2].min - next) : next - t.min;
    ROMAN.forEach((r, d) => steps.push({
      tier: i, div: d, name: t.name, label: `${t.name} ${r}`, color: t.color,
      lo: i === 0 && d === 0 ? -Infinity : d ? Math.round((next - width + (width * d) / 3) / 5) * 5 : next - width, // glatte Werte in 5er-Schritten
    }));
  });
  steps.forEach((s, i) => { s.index = i; s.hi = steps[i + 1]?.lo ?? null; });
  return steps;
}

/** Verglichen wird die angezeigte, gerundete MMR: Wer 1.850 sieht, hat auch den Rang ab 1.850. */
export function stepIndex(value, steps) {
  const mmr = Math.round(value);
  let i = steps.length - 1;
  while (i > 0 && mmr < steps[i].lo) i--;
  return i;
}

export function rankProgress(mmr, step) {
  if (step.hi === null) return 1;
  const lo = Number.isFinite(step.lo) ? step.lo : step.hi - 100;
  return Math.min(1, Math.max(0, (mmr - lo) / (step.hi - lo)));
}
