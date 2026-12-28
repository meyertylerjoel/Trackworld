// Jeder Rang außer dem höchsten hat drei Stufen (III, II, I). Aufstieg sofort beim Erreichen
// der Grenze, Abstieg erst, wenn der Schutzpuffer unterschritten ist.
const ROMAN = ['III', 'II', 'I'];

export function rankSteps(tiers) {
  const steps = [];
  tiers.forEach((t, i) => {
    const next = tiers[i + 1]?.min;
    if (next === undefined) return steps.push({ tier: i, div: null, lo: t.min, name: t.name, label: t.name, color: t.color });
    // Der unterste Rang reicht bis 0; seine Stufen sind so breit wie die des nächsten Rangs.
    const width = i === 0 && tiers[2] ? Math.min(next - t.min, tiers[2].min - next) : next - t.min;
    ROMAN.forEach((r, d) => steps.push({
      tier: i, div: d, name: t.name, label: `${t.name} ${r}`, color: t.color,
      lo: i === 0 && d === 0 ? -Infinity : next - width + (width * d) / 3,
    }));
  });
  steps.forEach((s, i) => { s.index = i; s.hi = steps[i + 1]?.lo ?? null; });
  return steps;
}

export function stepIndex(mmr, steps) {
  let i = steps.length - 1;
  while (i > 0 && mmr < steps[i].lo) i--;
  return i;
}

export function moveRank(prev, mmr, steps, buffer) {
  const now = stepIndex(mmr, steps);
  if (prev === null || now >= prev) return now;
  return mmr < steps[prev].lo - buffer ? now : prev;
}

export function rankProgress(mmr, step) {
  if (step.hi === null) return 1;
  const lo = Number.isFinite(step.lo) ? step.lo : step.hi - 100;
  return Math.min(1, Math.max(0, (mmr - lo) / (step.hi - lo)));
}
