// Anwendungszustand und alle Aktionen, die Daten ändern. Die Oberfläche ruft nur diese Funktionen auf.
import * as db from './db.js';
import { GAMES, gameOf, poolOf } from './data/games.js';
import { currentRanks, DEFAULT_MODES, DEFAULT_SETTINGS, ME, MY_CHARACTER } from './data/defaults.js';
import { THEMES } from './data/themes.js';
import { modeOps } from './core/migrate.js';
import { modsError, RANDOM, rollMods, rollTeams, SPEEDS, speedOf, teamsError, teamsFit } from './core/mods.js';
import { League, raceError } from './core/league.js';
import { assignPreferences, comVote, drawVote, FAVORITES, openPool } from './core/voting.js';
import { dayForm, itemLuck, simulateRace } from './core/simulate.js';
import { dealer, secureRng, shuffle } from './core/random.js';

const rng = secureRng();
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('kart-liga') : null;
const FORMAT = 'kart-liga-v1';
export const { inArtifact } = db;
export const uid = () => crypto.randomUUID();

export const S = { players: [], modes: [], seasons: [], tournaments: [], races: [], open: [], settings: null, league: null };
// `S.races` sind alle gewerteten Rennen. Die Rennen des laufenden Turniers liegen in `S.open`: MMR gibt es erst nach dem Turnier.

const byId = (list, id) => list.find(x => x.id === id);
export const player = id => byId(S.players, id);
export const mode = id => byId(S.modes, id);
export const tournament = id => byId(S.tournaments, id);
export const season = id => byId(S.seasons, id);
export const allRaces = () => [...S.races, ...S.open];
export const race = id => byId(S.races, id) ?? byId(S.open, id);
export const comIds = () => S.players.filter(p => p.id !== ME && !p.former).map(p => p.id);
/** Alle, die aktuell mitfahren: ich und die COMs, ohne ausgeschiedene */
export const activeIds = () => [ME, ...comIds()];
export const playerIds = () => S.players.map(p => p.id);
export const activeModes = () => S.modes.filter(m => !m.archived);
export const racesOf = tournamentId => allRaces().filter(r => r.tournamentId === tournamentId);
export const activeTournament = () => S.tournaments.find(t => t.status === 'active');
export const currentSeason = () => S.seasons.find(s => !s.endedAt);

export class UserError extends Error {}
const fail = msg => { throw new UserError(msg); };

function rebuild() {
  S.league = League.build({ playerIds: playerIds(), ranked: activeIds(), modes: S.modes, seasons: S.seasons, settings: S.settings, races: S.races });
}

const deepDefaults = (base, value) => {
  if (value === undefined) return structuredClone(base);
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return value;
  return Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(value)])].map(k => [k, k in base ? deepDefaults(base[k], value[k]) : value[k]]));
};

async function load() {
  let d = await db.readAll();
  if (!d.players.length) { await db.prepare(seedOps()); d = await db.readAll(); }
  const ops = [...modeOps(d, DEFAULT_MODES), ...rosterOps(d)];
  if (ops.length) { await db.prepare(ops); d = await db.readAll(); }
  S.players = d.players.sort((a, b) => a.order - b.order);
  S.modes = d.modes.sort((a, b) => a.order - b.order);
  S.seasons = d.seasons.sort((a, b) => a.no - b.no);
  S.tournaments = d.tournaments.sort((a, b) => a.createdAt - b.createdAt);
  const running = activeTournament()?.id;
  d.races.sort((a, b) => a.seq - b.seq);
  S.races = running ? d.races.filter(r => r.tournamentId !== running) : d.races;
  S.open = running ? d.races.filter(r => r.tournamentId === running) : [];
  S.settings = deepDefaults(DEFAULT_SETTINGS, d.meta.find(m => m.id === 'settings'));
  S.settings.ranks = currentRanks(S.settings.ranks);
  rebuild();
}

/**
 * Bringt die Fahrer auf den aktuellen Stand; gilt für den ersten Start ebenso wie für ältere Ligen und Sicherungen.
 * COMs, die es nicht mehr gibt, bleiben als `former` erhalten, wenn sie Rennen gefahren sind: Die Historie bleibt so gültig.
 */
function rosterOps({ players, tournaments, races }) {
  const { characters, tracks } = GAMES.mk8dx;
  const trackIds = tracks.map(t => t.id);
  const themed = name => assignPreferences(trackIds, rng, THEMES[name].map(n => tracks.find(t => t.full === n).id));
  const roster = characters.filter(c => c.name !== MY_CHARACTER);
  const current = players.filter(p => p.id !== ME && !p.former);
  const ids = new Set(players.map(p => p.id));
  const ops = [];

  const me = players.find(p => p.id === ME);
  if (me?.name !== MY_CHARACTER) ops.push(['players', 'put', { id: ME, order: 0, name: MY_CHARACTER }]);

  const gone = current.filter(p => !roster.some(c => c.name === p.name));
  if (gone.length) {
    const used = new Set([...races.flatMap(r => r.results.map(x => x.p)), ...tournaments.flatMap(t => t.participants)]);
    for (const p of gone) ops.push(used.has(p.id) ? ['players', 'put', { ...p, former: true, name: `${p.name} (COM)` }] : ['players', 'delete', p.id]);
  }

  let order = players.reduce((n, p) => Math.max(n, p.order), 0);
  for (const c of roster) {
    const p = current.find(x => x.name === c.name);
    if (p?.themed) continue;
    if (p) { // einmalig: geloste Lieblingsstrecken durch passende ersetzen, Charakterwerte behalten
      const { favorites, dislikes } = themed(c.name);
      ops.push(['players', 'put', { ...p, themed: true, prefs: { ...p.prefs, favorites, dislikes } }]);
      continue;
    }
    let id = c.name.toLowerCase().replace(/[^a-zäöüß]+/g, '-').replace(/-$/, '');
    while (ids.has(id)) id += '-2';
    ids.add(id);
    ops.push(['players', 'put', { id, name: c.name, com: true, themed: true, order: ++order, prefs: themed(c.name) }]);
  }
  return ops;
}

function seedOps() {
  return [
    ['meta', 'put', structuredClone(DEFAULT_SETTINGS)],
    ...rosterOps({ players: [], tournaments: [], races: [] }),
    ...DEFAULT_MODES.map(m => ['modes', 'put', structuredClone(m)]),
  ];
}

export async function init(onRemoteChange) {
  const reload = async () => { await load(); onRemoteChange(); };
  await db.openDb(reload);
  await load();
  if (!db.inArtifact) channel?.addEventListener('message', reload);
}

/** Erst speichern, dann den Speicherstand übernehmen: Schlägt das Schreiben fehl, bleibt alles beim Alten. */
async function save(ops) {
  try {
    await db.commit(ops);
  } catch (e) {
    await load();
    if (e.name === 'ConstraintError') fail('Dieses Rennen ist bereits gespeichert. Der aktuelle Stand wurde neu geladen.');
    if (e.name === 'QuotaExceededError') fail('Der Browser hat keinen Speicherplatz mehr. Sichere die Liga in den Einstellungen und gib Platz frei.');
    throw e;
  }
  if (!db.inArtifact) channel?.postMessage('changed');
}

const nextSeq = () => Math.max(S.races.at(-1)?.seq ?? 0, S.open.at(-1)?.seq ?? 0) + 1;
const ctx = m => ({ playerIds: playerIds(), trackIds: gameOf(m).tracks.map(t => t.id) });
const table = (order, points) => order.map((p, i) => ({ p, pos: i + 1, pts: points[i] ?? 0 }));

function assertRace(r) {
  const err = raceError(r, ctx(mode(r.modeId)));
  if (err) fail(err);
}

// ---------- Saison ----------

/** Laufende Saison zum Zeitpunkt ts; beendet sie, wenn ihr Umfang erreicht ist. */
function seasonAt(ts, count, ops) {
  const s = currentSeason();
  if (!s) return null;
  const over = s.limit === 'races' ? count.get(s.id) >= s.raceLimit : s.limit === 'date' ? ts > s.endsAt : false;
  if (!over) return s;
  const ended = { ...s, endedAt: s.limit === 'date' ? s.endsAt : ts };
  S.seasons = S.seasons.map(x => (x.id === s.id ? ended : x));
  ops.push(['seasons', 'put', ended]);
  return null;
}
const seasonCounts = () => {
  const m = new Map(S.seasons.map(s => [s.id, 0]));
  for (const r of allRaces()) if (r.seasonId) m.set(r.seasonId, (m.get(r.seasonId) ?? 0) + 1);
  return m;
};

export async function closeDueSeason() {
  const ops = [];
  seasonAt(Date.now(), seasonCounts(), ops);
  if (ops.length) await save(ops);
}

export async function startSeason({ name, limit, raceLimit, endsAt, keep, criterion }) {
  if (currentSeason()) fail('Beende zuerst die laufende Saison.');
  if (S.tournaments.some(t => t.status === 'active')) fail('Beende zuerst das laufende Turnier. Es gehört noch zum bisherigen Abschnitt.');
  if (limit === 'races' && !(raceLimit >= 1)) fail('Gib an, wie viele Rennen die Saison umfasst.');
  if (limit === 'date' && !(endsAt > Date.now())) fail('Das Enddatum muss in der Zukunft liegen.');
  const no = (S.seasons.at(-1)?.no ?? 0) + 1;
  const s = { id: uid(), no, name: name || `Saison ${no}`, limit, raceLimit, endsAt, keep, criterion, startedAt: Date.now(), endedAt: null };
  await save([['seasons', 'add', s]]);
  await load();
  return s;
}

export async function endSeason(id) {
  if (S.tournaments.some(t => t.status === 'active' && t.seasonId === id)) fail('In dieser Saison läuft noch ein Turnier. Beende es zuerst.');
  await save([['seasons', 'put', { ...season(id), endedAt: Date.now() }]]);
  await load();
}

// ---------- Turnier ----------

/** Die Gegner zeigt das Spiel erst im ersten Rennen. Dessen Strecke wird deshalb ohne Abstimmung gelost, das Feld folgt mit `setField`. */
export async function createTournament({ modeId, races, mods }) {
  if (activeTournament()) fail('Es läuft bereits ein Turnier. Beende es zuerst.');
  const m = mode(modeId);
  if (!(Number.isInteger(races) && races >= 1 && races <= 96)) fail('Ein Turnier hat 1 bis 96 Rennen.');
  const wrong = modsError(mods, m.participants);
  if (wrong) fail(wrong);
  const ops = [];
  const s = seasonAt(Date.now(), seasonCounts(), ops);
  const no = S.tournaments.reduce((n, t) => Math.max(n, t.no), 0) + 1;
  const t = {
    id: uid(), no, name: `Turnier ${no}`, modeId, seasonId: s?.id ?? null, participants: [ME], races, mods, points: [...m.points],
    tracks: poolOf(m), status: 'active', source: 'manual', pending: null, createdAt: Date.now(), finishedAt: null,
  };
  t.pending = { trackId: shuffle(t.tracks, rng)[0], votes: [], drawn: null, speed: m.speed, teams: null };
  ops.push(['tournaments', 'add', t]);
  await save(ops);
  S.tournaments.push(t);
  return t;
}

/** Trägt die Gegner des ersten Rennens ein und lost die Teams. */
export async function setField(id, coms) {
  const t = tournament(id);
  if (t.status !== 'active' || t.participants.length > 1) fail('Die Gegner stehen schon fest.');
  const max = mode(t.modeId).participants - 1;
  if (!coms.length || coms.length > max) fail(`Wähle 1 bis ${max} COMs aus.`);
  const participants = [ME, ...coms];
  const wrong = modsError(t.mods, participants.length);
  if (wrong) fail(wrong);
  return putTournament({ ...t, participants, pending: { ...t.pending, ...rollMods(t.mods, participants, rng) } });
}

function comVotes(t, coms, league, played) {
  const { avoidRepeats, loyalty } = S.settings.voting;
  const pool = openPool(t.tracks, played, avoidRepeats);
  return coms.map(p => ({
    p, trackId: comVote({ pool, prefs: player(p).prefs, loyalty, bookOf: id => league.trackBook.get(`${t.modeId}|${p}|${id}`) }, rng),
  }));
}

export const tournamentPool = t => openPool(t.tracks, racesOf(t.id).map(r => r.trackId), S.settings.voting.avoidRepeats);

async function putTournament(t, extra = []) {
  await save([['tournaments', 'put', t], ...extra]);
  S.tournaments = S.tournaments.map(x => (x.id === t.id ? t : x));
  return t;
}

/** Meine Stimme abgeben. Danach stehen alle Stimmen fest. */
export async function vote(tournamentId, trackId) {
  const t = tournament(tournamentId);
  if (!tournamentPool(t).includes(trackId)) fail('Diese Strecke steht in diesem Rennen nicht zur Wahl.');
  if (t.pending.votes.some(v => v.p === ME)) fail('Deine Stimme ist schon abgegeben.');
  return putTournament({ ...t, pending: { ...t.pending, votes: [...t.pending.votes, { p: ME, trackId }] } });
}

/** Zieht eine der Stimmen. Das Ergebnis wird sofort gespeichert; Neuladen lost nicht neu aus. */
export async function draw(tournamentId) {
  const t = tournament(tournamentId);
  if (t.pending.drawn !== null) return t;
  if (t.pending.votes.length !== t.participants.length) fail('Es fehlen noch Stimmen.');
  return putTournament({ ...t, pending: { ...t.pending, drawn: drawVote(t.pending.votes, rng) } });
}

/**
 * Tauscht COMs ab dem nächsten Rennen aus. Steht die Strecke schon fest, bleibt die Abstimmung
 * bestehen und die Neuen übernehmen die Stimmen der Ausgetauschten.
 */
export async function setOpponents(id, coms) {
  const t = tournament(id);
  if (t.status !== 'active') fail('Dieses Turnier ist schon beendet.');
  if (!coms.length || coms.length > 11) fail('Wähle 1 bis 11 COMs aus.');
  const now = t.participants.slice(1);
  const added = coms.filter(c => !now.includes(c)), removed = now.filter(c => !coms.includes(c));
  let { votes } = t.pending;
  if (t.pending.drawn !== null) {
    if (added.length !== removed.length) fail(`Die Strecke ist schon ausgelost. Wähle wieder genau ${now.length} COMs.`);
    votes = votes.map(v => (removed.includes(v.p) ? { ...v, p: added[removed.indexOf(v.p)] } : v));
  } else if (!t.pending.trackId) {
    votes = [...votes.filter(v => coms.includes(v.p)), ...comVotes(t, added, S.league, racesOf(id).map(r => r.trackId)), ...votes.filter(v => v.p === ME)];
  }
  const participants = [ME, ...coms];
  let { teams } = t.pending;
  if (teams && added.length === removed.length) teams = teams.map(g => g.map(p => (removed.includes(p) ? added[removed.indexOf(p)] : p)));
  else if (teams && teamsFit(teams[0].length, participants.length)) teams = rollTeams(participants, teams[0].length, rng);
  else if (teams && t.mods.team === RANDOM) teams = null;
  else if (teams) fail(modsError(t.mods, participants.length));
  return putTournament({ ...t, participants, pending: { ...t.pending, votes, teams } });
}

const teamsOpen = t => {
  if (t.status !== 'active') fail('Dieses Turnier ist schon beendet.');
  if (racesOf(t.id).length) fail('Die Teams bleiben das ganze Turnier zusammen.');
};

/** Lost die Teams vor dem ersten Ergebnis neu aus, wenn sie auf Zufall stehen. */
export async function rerollMods(id) {
  const t = tournament(id);
  teamsOpen(t);
  return putTournament({ ...t, pending: { ...t.pending, ...rollMods(t.mods, t.participants, rng) } });
}

export async function setTeams(id, teams) {
  const t = tournament(id);
  teamsOpen(t);
  const wrong = teamsError(teams, t.participants);
  if (wrong) fail(wrong);
  return putTournament({ ...t, pending: { ...t.pending, teams } });
}

export async function submitResult(tournamentId, order) {
  const t = tournament(tournamentId);
  if (t.status !== 'active' || !t.pending || t.participants.length < 2 || (t.pending.drawn === null && !t.pending.trackId)) fail('Für dieses Rennen ist noch keine Strecke ausgelost.');
  if (order.length !== t.participants.length || t.participants.some(p => !order.includes(p))) fail('Es fehlen noch Platzierungen.');
  const done = racesOf(t.id);
  const no = Math.max(0, ...done.map(r => r.no)) + 1;
  const r = {
    id: uid(), seq: nextSeq(), ts: Date.now(), modeId: t.modeId, seasonId: t.seasonId, tournamentId: t.id, no, slot: `${t.id}:${no}`,
    trackId: t.pending.trackId ?? t.pending.votes[t.pending.drawn].trackId, source: 'manual', votes: t.pending.votes, drawn: t.pending.drawn, results: table(order, t.points),
    speed: t.pending.speed ?? null, teams: t.pending.teams ?? null,
  };
  assertRace(r);
  const finished = done.length + 1 >= t.races;
  const next = { ...t, status: finished ? 'done' : 'active', finishedAt: finished ? r.ts : null, pending: null };
  if (!finished) next.pending = { votes: comVotes(t, t.participants.slice(1), S.league, [...done.map(x => x.trackId), r.trackId]), drawn: null, speed: mode(t.modeId).speed, teams: r.teams };
  if (finished) await finish(next, r);
  else {
    await putTournament(next, [['races', 'add', r]]);
    S.open.push(r);
  }
  await closeDueSeason();
  return r;
}

/** Schließt das Turnier ab. Erst jetzt zählen seine Rennen für die MMR, und zwar nach allem, was inzwischen simuliert wurde. */
async function finish(t, added = null) {
  const list = added ? [...S.open, added] : S.open;
  const from = nextSeq();
  const late = S.races.length > 0 && list[0].seq < S.races.at(-1).seq;
  const races = late ? list.map((r, i) => ({ ...r, seq: from + i })) : list;
  const ops = races.flatMap(r => (r.id === added?.id ? [['races', 'add', r]] : late ? [['races', 'put', r]] : []));
  await putTournament(t, ops);
  S.open = [];
  S.races.push(...races);
  for (const r of races) S.league.apply(r);
  return t;
}

/** Bricht ab: gespielte Rennen bleiben erhalten, ein leeres Turnier verschwindet. */
export async function stopTournament(id) {
  const t = tournament(id);
  if (racesOf(id).length) return finish({ ...t, status: 'done', stopped: true, finishedAt: Date.now(), pending: null });
  await save([['tournaments', 'delete', id]]);
  S.tournaments = S.tournaments.filter(x => x.id !== id);
  return null;
}

export async function deleteTournament(id) {
  await save([['tournaments', 'delete', id], ...racesOf(id).map(r => ['races', 'delete', r.id])]);
  await load();
}

export const renameTournament = (id, name) => putTournament({ ...tournament(id), name });

// ---------- Rennen korrigieren ----------

export async function editRace(id, { order, trackId }) {
  const r = race(id);
  if (order.length !== r.results.length || r.results.some(x => !order.includes(x.p))) fail('Es fehlen noch Platzierungen.');
  const points = tournament(r.tournamentId)?.points ?? mode(r.modeId).points;
  const next = { ...r, trackId, results: table(order, points), editedAt: Date.now() };
  assertRace(next);
  await save([['races', 'put', next]]);
  S.races = S.races.map(x => (x.id === id ? next : x));
  S.open = S.open.map(x => (x.id === id ? next : x));
  rebuild();
}

export async function deleteRace(id) {
  const r = race(id);
  const ops = [['races', 'delete', id]];
  const t = tournament(r.tournamentId);
  if (t && t.status === 'done' && racesOf(t.id).length === 1) ops.push(['tournaments', 'delete', t.id]);
  await save(ops);
  await load();
}

// ---------- Simulation ----------

export async function simulate({ modeId, coms, size, count, unit, tracks, mods }) {
  const m = mode(modeId);
  if (coms.length < 2) fail('Wähle mindestens zwei COMs aus.');
  if (!tracks.length) fail('Wähle mindestens eine Strecke aus.');
  if (!(size >= 2 && size <= 12)) fail('Ein Rennen hat 2 bis 12 Fahrer.');
  const wrong = modsError(mods, Math.min(size, coms.length));
  if (wrong) fail(wrong);
  const perUnit = unit === 'tournament' ? m.races : 1;
  const total = count * perUnit;
  if (!(Number.isInteger(count) && count >= 1 && total <= 5000)) fail('Pro Durchlauf sind 1 bis 5.000 Rennen möglich.');
  const batch = uid();
  const deal = dealer(coms, size, rng);
  const luck = itemLuck(gameOf(m).items, m.items);
  const { scale } = S.league.rules(modeId);
  const counts = seasonCounts();
  const ops = [];
  let seq = nextSeq();
  let no = S.tournaments.reduce((n, t) => Math.max(n, t.no), 0);
  const FORM_RACES = 12; // so viele Einzelrennen lang hält eine Tagesform
  let day = new Map();
  try {
    for (let u = 0; u < count; u++) {
      if (unit === 'tournament' || u % FORM_RACES === 0) day = new Map(coms.map(id => [id, dayForm(rng)]));
      const now = Date.now();
      const field = deal();
      const s = seasonAt(now, counts, ops);
      const t = { id: null, modeId, tracks };
      if (unit === 'tournament') {
        no++;
        Object.assign(t, {
          id: uid(), no, name: `Turnier ${no}`, seasonId: s?.id ?? null, participants: field, races: perUnit, mods, points: [...m.points],
          status: 'done', source: 'sim', batch, pending: null, createdAt: now, finishedAt: now,
        });
        ops.push(['tournaments', 'add', t]);
      }
      const played = [];
      const { teams } = rollMods(mods, field, rng); // ein Turnier behält seine Teams
      for (let i = 1; i <= perUnit; i++) {
        const votes = comVotes(t, field, S.league, played);
        const drawn = drawVote(votes, rng);
        const { trackId } = votes[drawn];
        const drivers = field.map(id => {
          const { rating } = S.league.board(modeId).players.get(id);
          return { id, day: day.get(id), mmr: rating.mmr, trend: rating.trend, prefs: player(id).prefs, book: S.league.trackBook.get(`${modeId}|${id}|${trackId}`) };
        });
        const order = simulateRace({ drivers, trackId, pool: tracks, scale, luck: luck * speedOf(m.speed).noise, cfg: S.settings.sim }, rng).map(d => d.id);
        const r = { id: uid(), seq: seq++, ts: now, modeId, seasonId: s?.id ?? null, tournamentId: t.id, trackId, source: 'sim', batch, votes, drawn, results: table(order, m.points), speed: m.speed, teams };
        if (t.id) { r.no = i; r.slot = `${t.id}:${i}`; }
        assertRace(r);
        S.league.apply(r); // die nächste Simulation braucht den neuen Stand
        ops.push(['races', 'add', r]);
        played.push(trackId);
        if (s) counts.set(s.id, counts.get(s.id) + 1);
      }
    }
    await save(ops);
  } finally {
    await load(); // verwirft bei einem Fehler auch den vorläufigen Ligastand
  }
  await closeDueSeason();
  return batch;
}

/** Nimmt eine Simulation samt ihren Turnieren vollständig zurück. */
export async function deleteSimulation(batch) {
  await save([...S.tournaments.filter(t => t.batch === batch).map(t => ['tournaments', 'delete', t.id]), ...S.races.filter(r => r.batch === batch).map(r => ['races', 'delete', r.id])]);
  await load();
}

// ---------- Einstellungen ----------

export async function saveSettings(patch) {
  const next = { ...S.settings, ...patch };
  const { mmr, ranks } = next;
  if (Object.values(mmr).some(v => !Number.isFinite(v) || v < 0) || mmr.scale < 50 || mmr.kNew <= 0) fail('Bitte nur positive Zahlen eintragen (Skala mindestens 50).');
  if (mmr.rdMin > mmr.rdNew || mmr.rdNew <= 0 || mmr.rdGames <= 0) fail('Die kleinste Unsicherheit darf nicht über der Startunsicherheit liegen.');
  if (mmr.trendMin > mmr.trendMax) fail('Das Trendgewicht „Zufall“ darf nicht über „Trend“ liegen.');
  if (ranks.length < 3) fail('Es müssen mindestens drei Ränge bleiben.');
  if (ranks[0].min !== 0) fail('Der unterste Rang beginnt immer bei 0.');
  if (ranks.some((r, i) => !r.name.trim() || (i && !(r.min >= ranks[i - 1].min + 30)))) fail('Jeder Rang braucht einen Namen und muss mindestens 30 MMR über dem vorherigen liegen.');
  assertPoints(next.points);
  await save([['meta', 'put', next]]);
  S.settings = next;
  rebuild();
}

const assertPoints = p => {
  if (p.length !== 12 || p.some(x => !Number.isInteger(x) || x < 0)) fail('Das Punktesystem braucht zwölf ganze Zahlen ab 0.');
  if (p.some((x, i) => i && x > p[i - 1])) fail('Ein schlechterer Platz darf nicht mehr Punkte bringen als ein besserer.');
};

export async function saveMode(data) {
  const old = mode(data.id);
  const m = { ...old, ...data };
  if (!m.name.trim()) fail('Der Spielmodus braucht einen Namen.');
  if (S.modes.some(x => x.id !== m.id && x.name.toLowerCase() === m.name.trim().toLowerCase())) fail('Es gibt schon einen Spielmodus mit diesem Namen.');
  if (m.speed !== old?.speed && !SPEEDS.some(s => s.id === m.speed)) fail('Wähle 150 ccm, 200 ccm oder Spiegel.');
  if (old && m.speed !== old.speed && (allRaces().some(r => r.modeId === m.id) || S.tournaments.some(t => t.modeId === m.id))) fail('In diesem Modus gibt es schon Rennen. Lege für eine andere Geschwindigkeit einen eigenen Modus an.');
  if (!(m.races >= 1 && m.races <= 96)) fail('Ein Turnier hat 1 bis 96 Rennen.');
  if (!(m.participants >= 2 && m.participants <= 12)) fail('Es sind 2 bis 12 Teilnehmer möglich.');
  if (m.tracks && !m.tracks.length) fail('Wähle mindestens eine Strecke aus.');
  if (m.mmr && (Object.values(m.mmr).some(v => !(v > 0)) || (m.mmr.scale ?? 1000) < 50)) fail('Die MMR-Regeln brauchen positive Zahlen (Skala mindestens 50).');
  assertPoints(m.points);
  await save([['modes', 'put', m]]);
  await load();
}

export const newMode = () => ({
  id: uid(), name: '', desc: '', items: GAMES.mk8dx.items.map(i => i.id), order: S.modes.length, builtin: false, gameId: 'mk8dx', speed: '150',
  races: 12, participants: 12, tracks: null, points: [...S.settings.points], mmr: null,
});

export async function removeMode(id) {
  if (S.tournaments.some(t => t.modeId === id && t.status === 'active')) fail('In diesem Modus läuft noch ein Turnier.');
  if (activeModes().length === 1 && !mode(id).archived) fail('Ein Spielmodus muss übrig bleiben.');
  const used = allRaces().some(r => r.modeId === id) || S.tournaments.some(t => t.modeId === id);
  await save([used || mode(id).builtin ? ['modes', 'put', { ...mode(id), archived: true }] : ['modes', 'delete', id]]);
  await load();
}
export async function restoreMode(id) {
  if (!SPEEDS.some(s => s.id === mode(id).speed)) fail('Diese Geschwindigkeit gibt es nicht mehr.');
  await save([['modes', 'put', { ...mode(id), archived: false }]]);
  await load();
}

export async function savePlayer(id, patch) {
  const next = { ...player(id), ...patch };
  next.name = next.name.trim().slice(0, 24);
  if (!next.name) fail('Gib einen Namen ein.');
  if (next.name !== player(id).name && S.players.some(p => p.id !== id && p.name === next.name)) fail(`${next.name} fährt schon in der Liga mit.`);
  if (next.prefs && next.prefs.favorites.length !== FAVORITES) fail(`Jeder COM hat genau ${FAVORITES} Lieblingsstrecken, damit niemand im Vorteil ist.`);
  if (next.prefs) {
    // Abneigungen dürfen sich nicht mit Lieblingsstrecken überschneiden; frei gewordene Plätze füllen.
    const free = GAMES.mk8dx.tracks.map(t => t.id).filter(t => !next.prefs.favorites.includes(t) && !next.prefs.dislikes.includes(t));
    next.prefs = { ...next.prefs, dislikes: next.prefs.dislikes.map(t => (next.prefs.favorites.includes(t) ? free.splice(Math.floor(rng() * free.length), 1)[0] : t)) };
  }
  await save([['players', 'put', next]]);
  S.players = S.players.map(p => (p.id === id ? next : p));
}

// ---------- Sicherung ----------

export const backup = () => ({
  format: FORMAT, exportedAt: new Date().toISOString(), meta: [S.settings], players: S.players, modes: S.modes, seasons: S.seasons, tournaments: S.tournaments, races: allRaces(),
});

export async function restore(data) {
  if (data?.format !== FORMAT || db.STORES.some(s => !Array.isArray(data[s]))) fail('Das ist keine Sicherung dieser Liga.');
  const pids = data.players.map(p => p.id);
  const modeIds = new Set(data.modes.map(m => m.id));
  const trackIds = GAMES.mk8dx.tracks.map(t => t.id);
  if (!pids.includes(ME) || pids.length < 12 || !data.meta.some(m => m.id === 'settings')) fail('Die Sicherung ist unvollständig.');
  for (const r of data.races) {
    const err = !modeIds.has(r.modeId) ? 'Unbekannter Spielmodus.' : !Array.isArray(r.votes) || !Array.isArray(r.results) ? 'Daten fehlen.' : raceError(r, { playerIds: pids, trackIds });
    if (err) fail(`Die Sicherung ist beschädigt (Rennen ${r.seq}): ${err}`);
  }
  await save(db.STORES.flatMap(s => [[s, 'clear'], ...data[s].map(x => [s, 'add', x])]));
  await load();
}

export async function resetAll() {
  await save([...db.STORES.map(s => [s, 'clear']), ...seedOps()]);
  await load();
}
