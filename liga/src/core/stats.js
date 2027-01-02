import { teamIndex, teamSize } from './mods.js';

// Auswertungen über eine (gefilterte) Rennliste. Rennen sind aufsteigend nach `seq` sortiert.
export function filterRaces(races, f = {}) {
  const from = f.from ? new Date(`${f.from}T00:00:00`).getTime() : null;
  const to = f.to ? new Date(`${f.to}T23:59:59.999`).getTime() : null;
  return races.filter(r =>
    (!f.modeId || r.modeId === f.modeId) && (!f.source || r.source === f.source) &&
    (!f.seasonId || r.seasonId === f.seasonId) && (!f.trackId || r.trackId === f.trackId) &&
    (!f.team || teamSize(r) === Number(f.team)) &&
    (!f.tournamentId || r.tournamentId === f.tournamentId) &&
    (!f.playerId || r.results.some(x => x.p === f.playerId)) &&
    (from === null || r.ts >= from) && (to === null || r.ts <= to));
}

const teamCache = new WeakMap(); // Rennen werden nie verändert, nur ersetzt
/** Teamwertung eines Rennens: [{ index, ids, points, best }] vom Ersten zum Letzten; bei Gleichstand zählt der beste Platz. */
export function teamResult(race) {
  if (!race.teams) return null;
  if (!teamCache.has(race)) {
    teamCache.set(race, race.teams.map((ids, index) => {
      const own = race.results.filter(r => ids.includes(r.p));
      return { index, ids, points: own.reduce((s, r) => s + r.pts, 0), best: Math.min(...own.map(r => r.pos)) };
    }).sort((a, b) => b.points - a.points || a.best - b.best));
  }
  return teamCache.get(race);
}

/** Turnierwertung fester Teams, zuletzt gefahrene Besetzung. */
export function teamStandings(races) {
  const rows = new Map();
  for (const race of races) for (const [i, t] of (teamResult(race) ?? []).entries()) {
    const row = rows.get(t.index) ?? { index: t.index, points: 0, wins: 0 };
    rows.set(t.index, { ...row, ids: t.ids, points: row.points + t.points, wins: row.wins + (i === 0), last: i });
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.last - b.last);
}

/** Blieben die Teams über alle Rennen zusammen? In älteren Turnieren wurden sie je Rennen neu gelost. */
export const sameTeams = races => races.length > 0 && races.every((r, i) => r.teams && (!i || r.results.every(x => {
  const before = teamIndex(races[i - 1].teams, x.p);
  return before < 0 || before === teamIndex(r.teams, x.p);
})));

const average = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

export function playerStats(id, races, history) {
  const s = {
    id, races: 0, manual: 0, sim: 0, wins: 0, podiums: 0, points: 0, avg: null, best: null, worst: null, last: 0, gain: 0,
    places: Array(12).fill(0), streak: 0, streakNow: 0, podiumStreak: 0, topGain: null, topLoss: null, peak: null, low: null,
    upset: null, mode: null, tournaments: new Set(), tracks: new Map(), votes: new Map(), form: [], teamRaces: 0, teamWins: 0, speeds: new Map(), formats: new Map(),
  };
  let sum = 0, podiumNow = 0;
  for (const race of races) {
    const vote = race.votes.find(v => v.p === id);
    if (vote) s.votes.set(vote.trackId, (s.votes.get(vote.trackId) ?? 0) + 1);
    const r = race.results.find(x => x.p === id);
    if (!r) continue;
    const h = history.get(race.id).get(id);
    s.races++;
    s[race.source === 'sim' ? 'sim' : 'manual']++;
    sum += r.pos;
    s.points += r.pts;
    s.places[r.pos - 1]++;
    if (r.pos === 1) { s.wins++; s.streakNow++; s.streak = Math.max(s.streak, s.streakNow); } else s.streakNow = 0;
    if (r.pos <= 3) { s.podiums++; podiumNow++; s.podiumStreak = Math.max(s.podiumStreak, podiumNow); } else podiumNow = 0;
    s.best = Math.min(s.best ?? 99, r.pos);
    s.worst = Math.max(s.worst ?? 0, r.pos);
    s.last = h.delta;
    s.gain += h.delta;
    if (!s.topGain || h.delta > s.topGain.delta) s.topGain = { delta: h.delta, race };
    if (!s.topLoss || h.delta < s.topLoss.delta) s.topLoss = { delta: h.delta, race };
    if (!s.peak || h.after > s.peak.mmr) s.peak = { mmr: h.after, race };
    if (!s.low || h.after < s.low.mmr) s.low = { mmr: h.after, race };
    if (!s.upset || h.residual > s.upset.residual) s.upset = { residual: h.residual, pos: r.pos, expected: h.expected, race };
    if (race.tournamentId) s.tournaments.add(race.tournamentId);
    if (!s.tracks.has(race.trackId)) s.tracks.set(race.trackId, { trackId: race.trackId, n: 0, sum: 0, wins: 0, podiums: 0, best: 99, delta: 0 });
    const t = s.tracks.get(race.trackId);
    t.n++; t.sum += r.pos; t.delta += h.delta;
    if (r.pos === 1) t.wins++;
    if (r.pos <= 3) t.podiums++;
    t.best = Math.min(t.best, r.pos);
    s.form.push(r.pos);
    const teamWin = teamResult(race)?.[0].ids.includes(id) ?? false;
    if (race.teams) { s.teamRaces++; s.teamWins += teamWin; }
    const tallyMod = (map, key) => {
      const m = map.get(key) ?? { key, n: 0, sum: 0, wins: 0, teamWins: 0 };
      map.set(key, { key, n: m.n + 1, sum: m.sum + r.pos, wins: m.wins + (r.pos === 1), teamWins: m.teamWins + teamWin });
    };
    if (race.speed) { tallyMod(s.speeds, race.speed); tallyMod(s.formats, teamSize(race)); }
  }
  if (s.races) {
    s.avg = sum / s.races;
    s.mode = s.places.indexOf(Math.max(...s.places)) + 1;
  }
  s.form = s.form.slice(-10);
  s.trackList = [...s.tracks.values()].map(t => ({ ...t, avg: t.sum / t.n, avgDelta: t.delta / t.n })).sort((a, b) => a.avg - b.avg || b.n - a.n);
  return s;
}

export function headToHead(a, b, races, history) {
  const d = { races: 0, winsA: 0, winsB: 0, avgA: null, avgB: null, deltaA: 0, deltaB: 0, tournaments: new Set(), tracks: new Map() };
  const placesA = [], placesB = [];
  for (const race of races) {
    const ra = race.results.find(r => r.p === a), rb = race.results.find(r => r.p === b);
    if (!ra || !rb) continue;
    d.races++;
    placesA.push(ra.pos); placesB.push(rb.pos);
    const aWon = ra.pos < rb.pos;
    d[aWon ? 'winsA' : 'winsB']++;
    d.deltaA += history.get(race.id).get(a).delta;
    d.deltaB += history.get(race.id).get(b).delta;
    if (race.tournamentId) d.tournaments.add(race.tournamentId);
    if (!d.tracks.has(race.trackId)) d.tracks.set(race.trackId, { trackId: race.trackId, n: 0, winsA: 0, winsB: 0, sumA: 0, sumB: 0 });
    const t = d.tracks.get(race.trackId);
    t.n++; t[aWon ? 'winsA' : 'winsB']++; t.sumA += ra.pos; t.sumB += rb.pos;
  }
  d.avgA = average(placesA); d.avgB = average(placesB);
  return d;
}

/** Tabelle über mehrere Rennen (Turnier, Simulation, Saison). */
export function standingsOf(races, history) {
  const rows = new Map();
  for (const race of races) for (const r of race.results) {
    const h = history.get(race.id)?.get(r.p); // im laufenden Turnier gibt es noch keine Wertung
    if (!rows.has(r.p)) rows.set(r.p, { id: r.p, points: 0, places: [], wins: 0, podiums: 0, before: h?.before, delta: 0, bestGain: null, worstLoss: null });
    const row = rows.get(r.p);
    row.points += r.pts;
    row.places.push(r.pos);
    if (r.pos === 1) row.wins++;
    if (r.pos <= 3) row.podiums++;
    row.delta += h?.delta ?? 0;
    row.after = h?.after;
    if (!row.best || r.pos < row.best.pos) row.best = { pos: r.pos, race };
    if (!row.worst || r.pos > row.worst.pos) row.worst = { pos: r.pos, race };
  }
  const list = [...rows.values()].map(r => ({ ...r, races: r.places.length, avg: average(r.places) }));
  // Gleichstand: mehr Siege, dann der bessere Einzelplatz-Vergleich, dann das letzte Rennen.
  const countback = (a, b) => {
    for (let p = 1; p <= 12; p++) {
      const diff = b.places.filter(x => x === p).length - a.places.filter(x => x === p).length;
      if (diff) return diff;
    }
    return a.places.at(-1) - b.places.at(-1);
  };
  return list.sort((a, b) => b.points - a.points || countback(a, b));
}

export const SEASON_CRITERIA = {
  perRace: 'Punkte pro Rennen', points: 'Gesamtpunkte', mmr: 'MMR-Zuwachs',
};

/** Wer weniger als ein Viertel der Rennen des aktivsten Fahrers hat, wird hinten einsortiert. */
export function seasonTable(races, history, criterion) {
  const rows = standingsOf(races, history);
  const most = Math.max(0, ...rows.map(r => r.races));
  const value = r => (criterion === 'mmr' ? r.delta : criterion === 'points' ? r.points : r.points / r.races);
  return rows.map(r => ({ ...r, value: value(r), qualified: r.races >= most / 4 }))
    .sort((a, b) => b.qualified - a.qualified || b.value - a.value);
}
