import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../src/data/games.js';
import { currentRanks, DEFAULT_MODES, DEFAULT_SETTINGS, ME, MMR_RULES, POINTS, RANKS } from '../src/data/defaults.js';
import { newRating, rateRace } from '../src/core/mmr.js';
import { rankSteps, stepIndex } from '../src/core/ranks.js';
import { League, raceError } from '../src/core/league.js';
import { modsError, rollMods, RANDOM } from '../src/core/mods.js';
import { THEMES } from '../src/data/themes.js';
import { MY_CHARACTER } from '../src/data/defaults.js';
import { assignPreferences, comVote, drawVote, openPool, tally } from '../src/core/voting.js';
import { dayForm, itemLuck, simulateRace } from '../src/core/simulate.js';
import { dealer, gauss, seededRng } from '../src/core/random.js';
import { sameTeams, headToHead, playerStats, standingsOf, teamResult, teamStandings } from '../src/core/stats.js';

const game = GAMES.mk8dx;
const coms = game.characters.slice(0, 11).map(c => c.name);
const ids = [ME, ...coms];
const pool = game.tracks.map(t => t.id);
const field = mmrs => mmrs.map((mmr, i) => ({ id: `p${i}`, pos: i + 1, rating: { ...newRating(MMR_RULES), mmr } }));
const build = (races, extra = {}) => League.build({ playerIds: ids, modes: DEFAULT_MODES, seasons: [], settings: DEFAULT_SETTINGS, races, ...extra });
const makeRace = (i, order, extra = {}) => ({
  id: `r${i}`, seq: i, ts: i, modeId: 'standard', trackId: pool[i % 96], source: 'manual', seasonId: null, votes: [],
  results: order.map((p, x) => ({ p, pos: x + 1, pts: POINTS[x] })), ...extra,
});

function simulate(count, seed, prefs = null) {
  const rng = seededRng(seed);
  prefs ??= Object.fromEntries(coms.map(id => [id, assignPreferences(pool, rng)]));
  const league = build([]);
  const races = [];
  let day;
  for (let i = 0; i < count; i++) {
    if (i % 12 === 0) day = Object.fromEntries(coms.map(id => [id, dayForm(rng)]));
    const votes = coms.map(p => ({ p, trackId: comVote({ pool, prefs: prefs[p], bookOf: t => league.trackBook.get(`standard|${p}|${t}`), loyalty: 0.45 }, rng) }));
    const trackId = votes[drawVote(votes, rng)].trackId;
    const drivers = coms.map(id => { const r = league.player('standard', id).rating; return { id, day: day[id], mmr: r.mmr, trend: r.trend, prefs: prefs[id], book: league.trackBook.get(`standard|${id}|${trackId}`) }; });
    const order = simulateRace({ drivers, trackId, pool, scale: 1000, cfg: DEFAULT_SETTINGS.sim }, rng).map(d => d.id);
    const race = makeRace(i, order, { trackId, votes, source: 'sim' });
    league.apply(race);
    races.push(race);
  }
  return { league, races, prefs };
}

test('Streckenpool: 24 Cups, 96 Strecken, 50 Figuren mit eigenem Profilbild', () => {
  assert.equal(game.cups.length, 24);
  assert.equal(new Set(pool).size, 96);
  assert.equal(new Set(game.tracks.map(t => t.full)).size, 96);
  for (const key of ['name', 'short', 'color']) assert.equal(new Set(game.characters.map(c => c[key])).size, 50, key);
});

test('MMR: Nullsumme, Sieger verliert nie, starke Gegner bringen mehr', () => {
  const mixed = field([2600, 1500, 2000, 1800, 2100, 1700]);
  mixed[1].rating.sure = 200; mixed[0].rating.sure = 90; mixed[3].rating.trend = 0.3;
  const out = rateRace(mixed, MMR_RULES);
  assert.ok(Math.abs(out.reduce((s, r) => s + r.delta, 0)) < 1e-9);
  assert.ok(out[0].delta > 0);
  const underdog = rateRace(field([1500, ...Array(11).fill(2500)]), MMR_RULES)[0];
  const favorite = rateRace(field([2500, ...Array(11).fill(1500)]), MMR_RULES)[0];
  assert.ok(underdog.delta > 5 * favorite.delta);
  assert.ok(Math.abs(rateRace(field(Array(12).fill(2000)), MMR_RULES)[0].expected - 6.5) < 1e-9);
});

test('MMR: Ein Ausreißer bewegt erfahrene Fahrer wenig, ein Trend deutlich mehr', () => {
  const vet = { mmr: 2000, sure: 200, trend: 0 };
  const one = rateRace(Array.from({ length: 12 }, (_, i) => ({ id: i, pos: i + 1, rating: vet })), MMR_RULES);
  assert.ok(Math.abs(one[0].delta) < 25);
  const trending = rateRace(Array.from({ length: 12 }, (_, i) => ({ id: i, pos: i + 1, rating: i ? vet : { ...vet, trend: 0.25 } })), MMR_RULES);
  assert.ok(trending[0].delta > one[0].delta * 1.2);
});

test('MMR: Echte, verrauschte Leistungsunterschiede pendeln sich nicht ein', () => {
  const rng = seededRng(7);
  const skill = Object.fromEntries(ids.map((id, i) => [id, (i - 5.5) * 60])); // ±330
  const league = build([]);
  const sums = Object.fromEntries(ids.map(id => [id, 0]));
  for (let i = 0; i < 4000; i++) {
    const order = ids.map(id => [id, skill[id] + gauss(rng) * 557]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    league.apply(makeRace(i, order));
    if (i >= 500) ids.forEach(id => { sums[id] += league.player("standard", id).mmr / 3500; });
  }
  for (const id of ids) assert.ok(Math.abs(sums[id] - 2000 - skill[id]) < 60, `${id}: ${sums[id]} statt ${2000 + skill[id]}`);
});

test('Ränge: Grenzen lückenlos, Auf- und Abstieg sofort', () => {
  const steps = rankSteps(RANKS);
  assert.equal(steps.length, 19);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].lo > steps[i - 1].lo);
  assert.ok(steps.slice(1).every(s => s.lo % 5 === 0));
  assert.deepEqual([1850, 1950, 2050].map(m => steps[stepIndex(m, steps)].label), ['Gold I', 'Gold II', 'Gold III']);
  assert.equal(steps[stepIndex(2000, steps)].name, 'Gold');
  assert.deepEqual([1849, 1849.6, 1850].map(m => steps[stepIndex(m, steps)].label), ['Silber III', 'Gold I', 'Gold I']);
  assert.equal(stepIndex(-50, steps), 0);
});

test('Liga: Start gleich, Modi unabhängig, Korrektur rechnet alles Folgende neu', () => {
  const start = build([]);
  assert.ok(ids.every(id => start.player('nur-pilze', id).mmr === 2000));
  const rev = [...ids].reverse();
  const races = [makeRace(0, ids), makeRace(1, rev), makeRace(2, ids)];
  const a = build(races);
  assert.equal(a.player('nur-pilze', ME).mmr, 2000);
  const fixed = [makeRace(0, rev), races[1], races[2]];
  const b = build(fixed);
  assert.notEqual(a.history.get('r2').get(ME).before, b.history.get('r2').get(ME).before);
  const fresh = build([]);
  fixed.forEach(r => fresh.apply(r));
  assert.deepEqual(b.history, fresh.history);
});

test('Saison: voller, teilweiser und kein Reset', () => {
  for (const [keep, expected] of [[0, () => 2000], [0.5, m => 2000 + (m - 2000) / 2], [1, m => m]]) {
    const races = [makeRace(0, ids), makeRace(1, ids)];
    const before = build(races).player('standard', ME).mmr;
    const now = build(races, { seasons: [{ id: 's1', no: 1, keep, endedAt: null }] }).player('standard', ME).mmr;
    assert.ok(Math.abs(now - expected(before)) < 1e-9);
  }
});

test('Prüfung weist ungültige Rennen ab', () => {
  const ctx = { playerIds: ids, trackIds: pool };
  assert.equal(raceError(makeRace(0, ids), ctx), null);
  const dup = makeRace(0, ids); dup.results[1].pos = 1;
  assert.match(raceError(dup, ctx), /genau einmal/);
  assert.match(raceError(makeRace(0, [ME, ME]), ctx), /doppelt/);
  assert.match(raceError({ ...makeRace(0, ids), trackId: 'x' }, ctx), /Strecke/);
});

test('Abstimmung: Chancen entsprechen den Stimmen, Lieblingsstrecken bevorzugt aber nicht exklusiv', () => {
  const rng = seededRng(3);
  const votes = [...Array(3).fill('pilz-1'), ...pool.slice(10, 19)].map((trackId, i) => ({ p: ids[i], trackId }));
  assert.equal(tally(votes)[0].chance, 0.25);
  let hits = 0;
  for (let i = 0; i < 20000; i++) if (votes[drawVote(votes, rng)].trackId === 'pilz-1') hits++;
  assert.ok(Math.abs(hits / 20000 - 0.25) < 0.012);
  const prefs = { ...assignPreferences(pool, rng), loyalty: 1 };
  let fav = 0;
  for (let i = 0; i < 5000; i++) if (prefs.favorites.includes(comVote({ pool, prefs, bookOf: () => null, loyalty: 0.45 }, rng))) fav++;
  assert.ok(Math.abs(fav / 5000 - 0.45) < 0.03);
  for (const small of [prefs.favorites.slice(0, 2), prefs.dislikes.slice(0, 2)]) assert.ok(small.includes(comVote({ pool: small, prefs, bookOf: () => null, loyalty: 0.45 }, rng)));
  assert.deepEqual(openPool(['a', 'b'], ['a'], true), ['b']);
  assert.deepEqual(openPool(['a'], ['a'], true), ['a']);
});

test('Simulation: Vorlieben und Streuung geben keinem COM einen Startvorteil', () => {
  const rng = seededRng(11);
  const prefs = Object.fromEntries(coms.map(id => [id, assignPreferences(pool, rng)]));
  const sum = Object.fromEntries(coms.map(id => [id, 0]));
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const trackId = pool[i % 96];
    simulateRace({ drivers: coms.map(id => ({ id, mmr: 2000, trend: 0, prefs: prefs[id] })), trackId, pool, scale: 1000, cfg: DEFAULT_SETTINGS.sim }, rng)
      .forEach((d, x) => { sum[d.id] += (x + 1) / N; });
  }
  for (const id of coms) assert.ok(Math.abs(sum[id] - 6) < 0.1, `${id}: ${sum[id]}`);
});

test('Simulation: Unterschiede entstehen, bleiben bestehen und laufen nicht davon', () => {
  let persistence = 0;
  const seeds = [1, 2, 3, 4, 5, 6];
  for (const seed of seeds) {
    const { league, races } = simulate(2000, seed);
    const m = league.standings('standard', coms).map(p => p.mmr);
    const spread = m[0] - m.at(-1);
    if (process.env.SHOW) console.log(seed, m.map(Math.round).join(' '));
    assert.ok(spread > 300 && spread < 2400, `Spanne ${spread}`);
    assert.ok(Math.abs(m.reduce((a, b) => a + b) / 11 - 2000) < 1e-6);
    // Zusammenhang der MMR nach 1500 und nach 2000 Rennen
    const at = i => coms.map(id => league.history.get(races[i].id).get(id).after - 2000);
    const [a, b] = [at(1499), at(1999)];
    const dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0);
    persistence += dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b)) / seeds.length;
  }
  assert.ok(persistence > 0.35, `Zusammenhang ${persistence}`);
});

test('Item-Glück: ohne Items weniger Streuung', () => {
  assert.ok(Math.abs(itemLuck(game.items, game.items.map(i => i.id)) - 1) < 1e-9);
  assert.equal(itemLuck(game.items, []), 0.7);
});

test('Statistiken: Serien, Duelle, Turniertabelle', () => {
  const races = [makeRace(0, ids), makeRace(1, ids), makeRace(2, [...ids].reverse())];
  const { history } = build(races);
  const s = playerStats(ME, races, history);
  assert.deepEqual([s.races, s.wins, s.streak, s.worst, s.points, s.mode], [3, 2, 2, 12, 31, 1]);
  const d = headToHead(ME, 'Mario', races, history);
  assert.deepEqual([d.winsA, d.winsB], [2, 1]);
  assert.equal(standingsOf(races, history)[0].id, ME);
});

test('Leistung: 10.000 Rennen neu berechnen', () => {
  const races = Array.from({ length: 10000 }, (_, i) => makeRace(i, i % 2 ? ids : [...ids].reverse()));
  const t = performance.now();
  build(races);
  const ms = performance.now() - t;
  if (process.env.SHOW) console.log('10k', ms);
  assert.ok(ms < 3000, `${ms} ms`);
});

test('Felder: 12 aus 50, jeder gleich oft, niemand doppelt', () => {
  const all = game.characters.map(c => c.name);
  const deal = dealer(all, 12, seededRng(5)), count = {};
  for (let i = 0; i < 500; i++) {
    const field = deal();
    assert.equal(new Set(field).size, 12);
    field.forEach(id => { count[id] = (count[id] ?? 0) + 1; });
  }
  const n = all.map(id => count[id]);
  assert.ok(Math.max(...n) - Math.min(...n) <= 1);
  assert.deepEqual(dealer(['a', 'b'], 12, seededRng(1))(), ['a', 'b']);
});

test('Lieblingsstrecken: jeder COM hat sechs echte, verschiedene Strecken', () => {
  const full = new Set(game.tracks.map(t => t.full));
  assert.deepEqual(Object.keys(THEMES).sort(), game.characters.map(c => c.name).filter(n => n !== MY_CHARACTER).sort());
  for (const [name, list] of Object.entries(THEMES)) {
    assert.equal(new Set(list).size, 6, name);
    for (const t of list) assert.ok(full.has(t), `${name}: ${t}`);
  }
});

test('Teams: Kollegen nehmen sich keine MMR ab, Nullsumme bleibt', () => {
  const entries = field(Array(12).fill(2000)).map((e, i) => ({ ...e, team: Math.floor(i / 6) })); // Team 0 belegt Platz 1 bis 6
  const rows = rateRace(entries, MMR_RULES);
  assert.ok(Math.abs(rows.reduce((s, r) => s + r.delta, 0)) < 1e-9);
  assert.ok(Math.abs(rows[0].delta - rows[5].delta) < 1e-9 && rows[5].delta > 0 && rows[6].delta < 0);
  for (const size of [2, 3, 4]) {
    const out = rateRace(field([2600, 1500, 2100, 1900, 2000, 1800, 2300, 1700, 2050, 2200, 1650, 1950]).map((e, i) => ({ ...e, team: i % (12 / size) })), MMR_RULES);
    assert.ok(Math.abs(out.reduce((s, r) => s + r.delta, 0)) < 1e-9, `${size}er-Teams`);
    assert.ok(out[0].delta > 0 && out[11].delta < 0);
  }
});

test('Teams: Wertung, Gleichstand und Prüfung', () => {
  const [a, b, c, d] = ids;
  const race = makeRace(1, [a, b, c, d], { teams: [[b, c], [a, d]], speed: '150' }); // 12+10 gegen 15+9
  assert.deepEqual(teamResult(race).map(t => [t.index, t.points]), [[1, 24], [0, 22]]);
  const tie = { ...race, results: race.results.map((r, i) => ({ ...r, pts: [4, 3, 2, 1][i] })) };
  assert.equal(teamResult(tie)[0].index, 1);
  assert.deepEqual(teamStandings([race, tie]).map(t => [t.index, t.points, t.wins]), [[1, 29, 2], [0, 27, 0]]);
  const ctx = { playerIds: ids, trackIds: pool };
  assert.equal(raceError(race, ctx), null);
  for (const teams of [[[a, b], [c]], [[a, b], [c, c]], [[a, b, c, d]]]) assert.ok(raceError({ ...race, teams }, ctx));
  const league = build([race]);
  assert.equal(playerStats(a, [race], league.history).teamWins, 1);
});

test('Modifikationen: Zufall trifft alle Teamformate', () => {
  const rng = seededRng(3), seen = new Set();
  for (let i = 0; i < 400; i++) { const m = rollMods({ team: RANDOM }, ids, rng); seen.add(m.teams?.length ?? 0); }
  assert.equal(seen.size, 5);
  assert.equal(rollMods({ team: 3 }, ids, rng).teams.length, 4);
  assert.ok(modsError({ team: 6 }, 10));
  assert.equal(modsError({ team: 6 }, 12), null);
  for (let i = 0; i < 50; i++) assert.equal(rollMods({ team: RANDOM }, ids.slice(0, 7), rng).teams, null);
});

test('Übernahme: Geschwindigkeiten bekommen eigene Modi, kein Rennen geht verloren', async () => {
  const { modeOps } = await import('../src/core/migrate.js');
  const old = ['standard', 'ohne-chaos', 'nur-muenzen', 'nur-pilze'].map((id, order) => ({ id, order, name: id === 'standard' ? 'Standard' : id, builtin: true, tracks: null }));
  const races = [null, '50', '100', '150', '200', 'spiegel'].map((speed, i) => ({ id: `r${i}`, modeId: 'standard', speed }));
  races.push({ id: 'r6', modeId: 'ohne-chaos', speed: '200' });
  const tournaments = [{ id: 'a', modeId: 'standard', status: 'active', mods: { speed: '50', team: 3 }, pending: { speed: '50', teams: null } }, { id: 'b', modeId: 'standard', status: 'done', mods: { speed: '200', team: 0 } }];
  const data = { modes: old, races, tournaments };
  const db = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, new Map(v.map(x => [x.id, x]))]));
  for (const [s, op, v] of modeOps(data, DEFAULT_MODES)) op === 'put' ? db[s].set(v.id, v) : db[s].delete(v);
  assert.deepEqual([...db.races.values()].map(r => r.modeId), ['standard', 'langsam', 'langsam', 'standard', '200', 'spiegel', 'ohne-chaos']);
  assert.ok([...db.races.values(), ...db.tournaments.values()].every(x => db.modes.has(x.modeId)));
  assert.equal(db.modes.get('standard').name, '150 ccm');
  assert.ok(db.modes.get('langsam').archived && db.modes.get('ohne-chaos').archived && !db.modes.has('nur-muenzen'));
  assert.deepEqual([db.tournaments.get('a').pending.speed, db.tournaments.get('a').mods, db.tournaments.get('b').modeId], ['150', { team: 3 }, '200']);
  assert.deepEqual(modeOps({ modes: [...db.modes.values()], races: [], tournaments: [] }, DEFAULT_MODES), []);
});

test('Abstieg: Der Rang folgt nach jedem Rennen der MMR, auch mit altem Puffer im Spielstand', () => {
  const league = build([ids, [...ids].reverse(), ids, [...ids].reverse()].map((o, i) => makeRace(i, o)), { settings: { ...DEFAULT_SETTINGS, demotionBuffer: 500 } });
  for (const entry of league.history.values()) for (const h of entry.values()) assert.equal(h.rankAfter, stepIndex(h.after, league.steps));
});

test('Ränge: Die alte Voreinstellung wird ersetzt, eigene Ränge bleiben', () => {
  const old = [['Eisen', 0], ['Bronze', 1400], ['Silber', 1650], ['Gold', 1900], ['Platin', 2150], ['Saphir', 2400], ['Rubin', 2700], ['Diamant', 3000], ['Meister', 3400], ['Großmeister', 3800], ['Legende', 4300]].map(([name, min]) => ({ name, min }));
  assert.deepEqual(currentRanks(old), RANKS);
  const own = old.slice(0, 9);
  assert.equal(currentRanks(own), own);
});

test('Laufendes Turnier: Zwischenstand ohne MMR, Teams gelten als gleich, solange niemand wechselt', () => {
  const [a, b, c, d] = ids;
  const one = makeRace(1, [a, b, c, d], { teams: [[a, b], [c, d]] });
  const rows = standingsOf([one], new Map());
  assert.deepEqual([rows[0].id, rows[0].points, rows[0].after], [a, 15, undefined]);
  assert.ok(sameTeams([one, { ...one, id: 'x' }]));
  assert.ok(!sameTeams([one, { ...one, id: 'x', teams: [[a, c], [b, d]] }]));
  assert.ok(!sameTeams([{ ...one, teams: null }]));
});

test('Letzte Änderung zählt ein Turnier als Ganzes', () => {
  const league = build([makeRace(0, ids, { tournamentId: 't' }), makeRace(1, ids, { tournamentId: 't' })]);
  const p = league.player('standard', ids[0]);
  assert.ok(Math.abs(p.last - (p.mmr - 2000)) < 1e-9);
});

test('Simulierte Turniere gehen klar aus, ohne jemanden zu bevorzugen', () => {
  const rng = seededRng(5), prefs = Object.fromEntries(ids.map(id => [id, assignPreferences(pool, rng)]));
  const T = 300, sum = [0, 0, 0], total = Object.fromEntries(ids.map(id => [id, 0]));
  for (let t = 0; t < T; t++) {
    const drivers = ids.map(id => ({ id, mmr: 2000, trend: 0, prefs: prefs[id], day: dayForm(rng) }));
    const pts = Object.fromEntries(ids.map(id => [id, 0])), wins = { ...pts };
    for (let r = 0; r < 12; r++) simulateRace({ drivers, trackId: pool[(t * 12 + r) % 96], pool, scale: 1000, cfg: DEFAULT_SETTINGS.sim }, rng).forEach((d, i) => { pts[d.id] += POINTS[i]; wins[d.id] += i === 0; total[d.id] += POINTS[i] / T; });
    const p = Object.values(pts).sort((a, b) => b - a);
    [p[0], p[11], Math.max(...Object.values(wins))].forEach((v, i) => { sum[i] += v / T; });
  }
  assert.ok(sum[0] > 145 && sum[0] < 172, `Sieger ${sum[0]}`);
  assert.ok(sum[1] < 35, `Letzter ${sum[1]}`);
  assert.ok(sum[2] > 5.5 && sum[2] < 9.5, `Siege ${sum[2]}`);
  for (const id of ids) assert.ok(Math.abs(total[id] - POINTS.reduce((a, b) => a + b)) < 14, `${id} ${total[id]}`);
});
