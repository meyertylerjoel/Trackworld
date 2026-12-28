// Dashboard, Ranglisten, Profile, Saisons.
import * as store from '../store.js';
import { S, activeModes, activeTournament, comIds, currentSeason, mode, player, season } from '../store.js';
import { ME } from '../data/defaults.js';
import { track } from '../data/games.js';
import { headToHead, filterRaces, playerStats, seasonTable, SEASON_CRITERIA } from '../core/stats.js';
import { trackForm } from '../core/voting.js';
import { act, closeDialog, confirmDialog, csv, date, dec, delta, dialog, esc, num, pct, signed, toast } from './dom.js';
import { U, go, render, selectedMode } from './state.js';
import { badge, empty, head, avatar, modeSelect, nameOf, option, place, progress, raceList, rank, stat, tabs, trackName, who } from './parts.js';
import { lineChart, mmrPoints, placesChart, road, SERIES } from './charts.js';
import { tournamentList, trackPicker } from './play.js';

const hist = () => S.league.history;

// ---------- Dashboard ----------
export function dashboard() {
  const m = selectedMode();
  const p = S.league.player(m.id, ME);
  const table = S.league.standings(m.id);
  const pos = table.findIndex(x => x.id === ME) + 1;
  const running = activeTournament();
  const all = playerStats(ME, S.races, hist());
  const mine = S.races.filter(r => r.source === 'manual');
  const lastT = S.tournaments.filter(t => t.source === 'manual' && t.status === 'done').at(-1);
  const sims = S.races.filter(r => r.source === 'sim');
  const s = currentSeason();
  const rivals = comIds().map(id => ({ id, d: headToHead(ME, id, S.races.filter(r => r.modeId === m.id), hist()), mmr: S.league.player(m.id, id).mmr }))
    .sort((a, b) => (b.d.races ? b.d.winsB / b.d.races : -1) - (a.d.races ? a.d.winsB / a.d.races : -1) || b.mmr - a.mmr).slice(0, 4);
  return `<section class="hero"><div class="hero-top"><div class="hero-me">${badge(p.step, 76)}<div><p class="hero-pos">${p.games ? `Platz ${pos} <small>von ${table.filter(x => x.games).length}</small>` : 'Noch ohne Platzierung'}</p><h1><b>${num(p.mmr)}</b> MMR ${p.games ? delta(p.last) : ''}</h1><p>${esc(p.step.label)}${p.games ? `, Unsicherheit ±${num(p.rd)}` : ', noch keine Rennen'}</p></div></div><div class="hero-cta">${modeSelect()}${running ? `<a class="btn primary big" href="#/turnier/${running.id}">${esc(running.name)} fortsetzen</a>` : '<a class="btn primary big" href="#/spielen">Turnier starten</a>'}<button class="btn" data-act="sim-again">COMs simulieren</button></div></div>${progress(p)}${road(m.id)}</section>
  ${s ? `<a class="season-line" href="#/saison/${s.id}"><strong>${esc(s.name)}</strong> ${seasonProgress(s)}</a>` : ''}
  <div class="stats">${stat('Rennen insgesamt', num(S.races.length), `${num(mine.length)} eingetragen, ${num(sims.length)} simuliert`)}${stat('Meine Siege', num(all.wins), all.races ? `${pct(all.wins / all.races)} meiner Rennen` : '')}${stat('Mein Ø Platz', dec(all.avg), all.races ? `aus ${num(all.races)} Rennen` : '')}${stat('Höchste MMR', num(p.peak), `${esc(p.peakStep.label)} im Modus ${esc(m.name)}`)}${stat('Längste Siegesserie', num(all.streak), all.topGain ? `Bester Zuwachs ${signed(all.topGain.delta)}` : '')}</div>
  <div class="cols wide-left"><section class="panel"><h2>Meine MMR im Modus ${esc(m.name)}</h2>${lineChart([{ name: 'Ich', color: SERIES[0], points: withNow(ME, m.id) }], { height: 290 })}</section>
  <section class="panel"><h2>Meine Spielmodi</h2><table class="data slim"><tbody>${activeModes().map(x => { const q = S.league.player(x.id, ME); const at = S.league.standings(x.id).findIndex(y => y.id === ME) + 1; return `<tr><td>${badge(q.step, 24)}</td><td><button class="link plain" data-act="pick-mode" data-id="${esc(x.id)}">${esc(x.name)}</button><small>${q.games ? `Platz ${at}, ${num(q.games)} Rennen` : 'Noch nicht gefahren'}</small></td><td class="n"><b>${num(q.mmr)}</b></td></tr>`; }).join('')}</tbody></table></section></div>
  <div class="cols"><div><section class="panel"><h2>Meine letzten Rennen</h2>${mine.length ? raceList(mine.slice(-5).reverse()) : empty('Noch kein Rennen gefahren', 'Starte ein Turnier, spiele das erste Rennen auf der Switch und trage das Ergebnis ein.')}</section>
  <section class="panel"><h2>Stärkste Gegner</h2><table class="data slim"><tbody>${rivals.map(r => `<tr><td>${who(r.id)}</td><td class="n">${num(r.mmr)}</td><td class="n">${r.d.races ? `schlägt dich in ${pct(r.d.winsB / r.d.races)}` : 'noch kein Duell'}</td></tr>`).join('')}</tbody></table></section>
  <section class="panel"><h2>Neueste Simulationen</h2>${sims.length ? raceList(sims.slice(-4).reverse()) : empty('Noch nichts simuliert', 'Lass die COMs gegeneinander fahren, dann entwickelt sich die Liga auch ohne dich.')}</section></div>
  <section class="panel"><h2>COM-Rangliste</h2>${ladder(S.league.standings(m.id, comIds()).slice(0, 12))}<a class="link" href="#/ranglisten">Ganze Rangliste ansehen</a></section></div>
  ${lastT ? `<section class="panel"><h2>Letztes Turnier</h2>${tournamentList([lastT])}</section>` : ''}`;
}
/** Verlauf bis heute; ein Saisonreset nach dem letzten Rennen erscheint als letzter Punkt. */
const withNow = (id, modeId) => {
  const pts = mmrPoints(id, modeId), { mmr } = S.league.player(modeId, id);
  if (pts.length && Math.abs(pts.at(-1).y - mmr) > 0.5) pts.push({ x: pts.at(-1).x + 1, y: mmr, race: null });
  return pts;
};
const ladder = list => `<table class="data slim"><tbody>${list.map((p, i) => `<tr><td>${i + 1}</td><td>${who(p.id)}</td><td class="opt">${rank(p.step, 20)}</td><td class="n">${p.games ? delta(p.last) : ''}</td><td class="n"><b>${num(p.mmr)}</b></td></tr>`).join('')}</tbody></table>`;

// ---------- Ranglisten ----------
const COLS = [
  ['mmr', 'MMR', r => r.mmr, num, -1], ['last', 'Letzte Änd.', r => r.last, delta, -1], ['gain', 'MMR-Zuwachs', r => r.s.gain, delta, -1], ['wins', 'Siege', r => r.s.wins, num, -1],
  ['podiums', 'Top 3', r => r.s.podiums, num, -1], ['avg', 'Ø Platz', r => r.s.avg ?? 99, v => dec(v === 99 ? null : v), 1], ['points', 'Punkte', r => r.s.points, num, -1], ['races', 'Rennen', r => r.s.races, num, -1],
];
function rankingRows() {
  const f = (U.rank ??= { scope: selectedMode().id, group: 'alle', source: '', seasonId: '', key: 'mmr', dir: 1 });
  if (f.scope && !mode(f.scope)) f.scope = '';
  const ids = f.group === 'coms' ? comIds() : store.playerIds();
  const races = filterRaces(S.races, { modeId: f.scope, source: f.source, seasonId: f.seasonId });
  const old = f.seasonId && season(f.seasonId);
  const rows = S.league.standings(f.scope, ids).map(p => {
    const s = playerStats(p.id, races, hist());
    const row = { ...p, last: p.games ? p.last : 0, s };
    if (old && f.scope && s.races) { // Stand am Ende der gewählten Saison
      const h = hist().get(races.findLast(r => r.results.some(x => x.p === p.id)).id).get(p.id);
      Object.assign(row, { mmr: h.after, last: h.delta, step: S.league.steps[h.rankAfter] });
    }
    return row;
  });
  const [, , get, , base] = COLS.find(c => c[0] === f.key);
  rows.sort((a, b) => (b.games > 0) - (a.games > 0) || (get(a) - get(b)) * base * f.dir || b.mmr - a.mmr);
  return { f, rows };
}
export function rankings() {
  const { f, rows } = rankingRows();
  const sel = (key, label, opts) => `<label class="field inline"><span>${label}</span><select data-change="rank-filter" data-key="${key}">${opts}</select></label>`;
  return `${head('Ranglisten', '<button class="btn" data-act="csv-ranking">Als CSV sichern</button>', f.scope ? '' : 'Die Gesamt-MMR ist der nach Rennen gewichtete Schnitt aller Spielmodi.')}
  <div class="filters">${sel('scope', 'Wertung', option('', 'Gesamt', f.scope) + activeModes().map(m => option(m.id, m.name, f.scope)).join(''))}${sel('group', 'Fahrer', option('alle', 'Alle', f.group) + option('coms', 'Nur COMs', f.group))}${sel('key', 'Sortiert nach', COLS.map(c => option(c[0], c[1], f.key)).join(''))}${sel('source', 'Rennen', option('', 'Alle', f.source) + option('manual', 'Eingetragen', f.source) + option('sim', 'Simuliert', f.source))}${S.seasons.length ? sel('seasonId', 'Saison', option('', 'Alle', f.seasonId) + S.seasons.map(s => option(s.id, s.name, f.seasonId)).join('')) : ''}</div>
  <section class="panel flush"><div class="scroll"><table class="data ranking"><thead><tr><th>Platz</th><th>Fahrer</th><th class="opt">Rang</th>${COLS.map(c => `<th class="n" aria-sort="${f.key === c[0] ? (c[4] * f.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button data-act="rank-sort" data-key="${c[0]}">${c[1]}</button></th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.id === ME ? 'mine' : ''}${r.games ? '' : ' dim'}"><td>${r.games ? place(i + 1) : '–'}</td><td>${who(r.id, { size: 32 })}</td><td class="opt">${rank(r.step)}</td>${COLS.map(c => `<td class="n${f.key === c[0] ? ' sorted' : ''}">${c[3](c[2](r))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
  ${f.source ? '<p class="muted">Siege, Plätze, Punkte und Zuwachs zählen nur die gewählten Rennen. Die MMR selbst entsteht immer aus allen.</p>' : ''}`;
}
act('rank-filter', el => { U.rank[el.dataset.key] = el.value; if (el.dataset.key === 'key') U.rank.dir = 1; render(); });
act('rank-sort', el => { const f = U.rank; f.dir = f.key === el.dataset.key ? -f.dir : 1; f.key = el.dataset.key; render(); });
act('csv-ranking', () => {
  const { f, rows } = rankingRows();
  csv(`Rangliste ${f.scope ? mode(f.scope).name : 'Gesamt'}`, [['Platz', 'Fahrer', 'Rang', ...COLS.map(c => c[1])], ...rows.map((r, i) => [i + 1, nameOf(r.id), r.step.label, ...COLS.map(c => { const v = c[2](r); return v === 99 && c[0] === 'avg' ? '' : v; })])]);
});

// ---------- COMs ----------
export function comsPage() {
  const m = selectedMode(), q = (U.comQuery ?? '').toLowerCase();
  const races = S.races.filter(r => r.modeId === m.id);
  const list = S.league.standings(m.id, comIds()).map((p, i) => ({ p, i })).filter(({ p }) => nameOf(p.id).toLowerCase().includes(q));
  return `${head('COMs', modeSelect(), `Alle ${comIds().length} Figuren aus Mario Kart 8 Deluxe. Jede startet mit derselben MMR, Unterschiede entstehen nur durch Ergebnisse.`)}<div class="search"><input id="com-q" type="search" placeholder="Figur suchen" aria-label="Figur suchen" value="${esc(U.comQuery ?? '')}" data-input="com-q"></div>${list.length ? `<div class="cards">${list.map(({ p, i }) => {
    const s = playerStats(p.id, races, hist());
    return `<a class="card" href="#/spieler/${p.id}"><div class="card-top">${avatar(player(p.id), 56)}<div><h2>${esc(nameOf(p.id))}</h2>${rank(p.step)}</div><span class="card-pos">${p.games ? i + 1 : ''}</span></div><dl><div><dt>MMR</dt><dd>${num(p.mmr)}</dd></div><div><dt>Siege</dt><dd>${s.wins}</dd></div><div><dt>Ø Platz</dt><dd>${dec(s.avg)}</dd></div><div><dt>Rennen</dt><dd>${num(s.races)}</dd></div></dl><p>Fährt gern ${player(p.id).prefs.favorites.slice(0, 2).map(t => esc(track(t).name)).join(' und ')}</p></a>`;
  }).join('')}</div>` : empty('Keine Figur gefunden', 'Prüfe die Schreibweise oder leere die Suche.')}`;
}
act('com-q', el => { U.comQuery = el.value; render(); });

// ---------- Profil ----------
const spread = places => {
  const n = places.reduce((a, b) => a + b, 0);
  if (n < 5) return null;
  const avg = places.reduce((s, c, i) => s + c * (i + 1), 0) / n;
  return Math.sqrt(places.reduce((s, c, i) => s + c * (i + 1 - avg) ** 2, 0) / n);
};
export function profile(id) {
  const p = player(id);
  if (!p) return empty('Fahrer nicht gefunden', 'Diesen Fahrer gibt es in der Liga nicht.', '<a class="btn" href="#/coms">Zu den COMs</a>');
  const m = selectedMode();
  const races = S.races.filter(r => r.modeId === m.id);
  const s = playerStats(id, races, hist()), all = playerStats(id, S.races, hist());
  const now = S.league.player(m.id, id);
  const pos = S.league.standings(m.id).findIndex(x => x.id === id) + 1;
  const mine = races.filter(r => r.results.some(x => x.p === id));
  const known = s.trackList.map(t => ({ ...t, form: trackForm(S.league.trackBook.get(`${m.id}|${id}|${t.trackId}`)) })).filter(t => t.n >= 2).sort((a, b) => b.form - a.form);
  const good = known.filter(t => t.form > 0).slice(0, 5), bad = known.filter(t => t.form < 0).reverse().slice(0, 5);
  const votes = [...s.votes].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const half = Math.floor(mine.length / 2);
  const early = playerStats(id, mine.slice(0, half), hist()).avg, late = playerStats(id, mine.slice(half), hist()).avg;
  const sd = spread(s.places);
  const facts = [];
  if (sd !== null) facts.push(sd < 2.6 ? 'Fährt sehr gleichmäßig.' : sd > 3.6 ? 'Schwankt stark zwischen vorderen und hinteren Plätzen.' : 'Die Platzierungen schwanken normal.');
  if (mine.length >= 20) facts.push(Math.abs(early - late) < 0.3 ? 'Der Ø Platz ist in beiden Hälften der Karriere etwa gleich.' : late < early ? `Verbessert: Ø Platz ${dec(early)} in der ersten, ${dec(late)} in der zweiten Hälfte.` : `Verschlechtert: Ø Platz ${dec(early)} in der ersten, ${dec(late)} in der zweiten Hälfte.`);
  if (all.upset) facts.push(`Beste Leistung: Platz ${all.upset.pos} statt erwartet ${dec(all.upset.expected)} auf ${track(all.upset.race.trackId).full}.`);
  const tl = (list, none) => (list.length ? `<table class="data slim"><tbody>${list.map(t => `<tr><td>${trackName(t.trackId)}</td><td class="n">Ø ${dec(t.avg)}</td><td class="n">${t.n} Rennen</td></tr>`).join('')}</tbody></table>` : `<p class="muted">${none}</p>`);
  return `<header class="page-head profile-head">${avatar(p, 92)}<div><h1>${esc(p.name)}</h1><p>${now.games ? `Platz ${pos}` : 'Noch nicht gefahren'} im Modus ${esc(m.name)}</p></div><div class="page-tools">${modeSelect()}${p.com ? '' : '<button class="btn" data-act="edit-me">Profil bearbeiten</button>'}<a class="btn" href="#/statistiken/vergleich/${id}">Vergleichen</a></div></header>
  <section class="hero slim"><div class="hero-me">${badge(now.step, 64)}<div><h2><b>${num(now.mmr)}</b> MMR ${now.games ? delta(now.last) : ''}</h2><p>${esc(now.step.label)}, Unsicherheit ±${num(now.rd)}</p></div></div>${progress(now)}</section>
  <div class="stats">${stat('Rennen', num(s.races), `${num(s.manual)} eingetragen, ${num(s.sim)} simuliert`)}${stat('Turniere', num(s.tournaments.size))}${stat('Siege', num(s.wins), s.races ? pct(s.wins / s.races) : '')}${stat('Podiumsplätze', num(s.podiums), s.races ? pct(s.podiums / s.races) : '')}${stat('Ø Platz', dec(s.avg))}${stat('MMR-Rekord', num(now.peak), esc(now.peakStep.label))}</div>
  <section class="panel"><h2>MMR-Verlauf</h2>${lineChart([{ name: p.name, color: SERIES[0], points: withNow(id, m.id) }])}</section>
  <div class="cols"><section class="panel"><h2>Platzierungen</h2>${placesChart(s.places)}</section><section class="panel"><h2>Alle Spielmodi</h2><table class="data slim"><tbody>${activeModes().map(x => { const q = S.league.player(x.id, id); return `<tr><td>${rank(q.step, 22)}</td><td>${esc(x.name)}</td><td class="n">${num(q.games)} Rennen</td><td class="n"><b>${num(q.mmr)}</b></td></tr>`; }).join('')}</tbody></table></section></div>
  <div class="cols"><section class="panel"><h2>Starke Strecken</h2>${tl(good, 'Ab zwei Rennen auf derselben Strecke zeigt sich hier, wo es besser läuft als erwartet.')}</section><section class="panel"><h2>Schwache Strecken</h2>${tl(bad, 'Noch keine Strecke mit wiederholt schwächeren Ergebnissen.')}</section></div>
  <div class="cols">${p.com ? `<section class="panel"><div class="split"><h2>Lieblingsstrecken</h2><button class="btn" data-act="edit-favs" data-id="${id}">Ändern</button></div><ul class="plain-list">${p.prefs.favorites.map(t => `<li>${trackName(t)}<small>${s.votes.get(t) ?? 0}-mal gewählt</small></li>`).join('')}</ul></section>` : ''}<section class="panel"><h2>Am häufigsten gewählt</h2>${votes.length ? `<ul class="plain-list">${votes.map(([t, n]) => `<li>${trackName(t)}<small>${n}-mal</small></li>`).join('')}</ul>` : '<p class="muted">Noch keine Abstimmung in diesem Modus.</p>'}</section>
  <section class="panel"><h2>Einschätzung</h2>${facts.length ? `<ul class="notes">${facts.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted">Nach den ersten Rennen steht hier, was die Ergebnisse verraten.</p>'}</section></div>
  <section class="panel"><h2>Rekorde über alle Modi</h2>${records(all)}</section>
  ${mine.length ? `<section class="panel"><h2>Letzte Rennen</h2>${raceList(mine.slice(-8).reverse(), id)}</section>` : ''}`;
}
export const records = s => {
  const item = (label, value, race) => `<li><span>${label}</span><b>${value}</b>${race ? `<a href="#/rennen/${race.id}">${esc(track(race.trackId).full)}, ${date(race.ts)}</a>` : ''}</li>`;
  if (!s.races) return '<p class="muted">Rekorde entstehen mit dem ersten Rennen.</p>';
  return `<ul class="facts records">${item('Höchste MMR', num(s.peak.mmr), s.peak.race)}${item('Niedrigste MMR', num(s.low.mmr), s.low.race)}${item('Größter Zuwachs', signed(s.topGain.delta), s.topGain.race)}${item('Größter Verlust', signed(s.topLoss.delta), s.topLoss.race)}${item('Längste Siegesserie', num(s.streak))}${item('Längste Podiumsserie', num(s.podiumStreak))}${item('Bester Platz', `${s.best}.`)}${item('Häufigster Platz', `${s.mode}.`)}</ul>`;
};
act('edit-me', () => {
  const p = player(ME), [color, accent] = p.colors ?? [p.helmet.base, p.helmet.stripe];
  dialog(`<form data-submit="save-me"><h2>Profil bearbeiten</h2><label class="field"><span>Name</span><input name="name" maxlength="24" required value="${esc(p.name)}"></label><div class="row"><label class="field"><span>Profilfarbe</span><input type="color" name="color" value="${esc(color)}"></label><label class="field"><span>Ringfarbe</span><input type="color" name="accent" value="${esc(accent)}"></label></div><div class="actions"><button class="btn primary">Profil speichern</button><button type="button" class="btn" data-act="close">Abbrechen</button></div></form>`, 'small');
});
act('save-me', async f => {
  const e = f.elements;
  await store.savePlayer(ME, { name: e.name.value, colors: [e.color.value, e.accent.value] });
  closeDialog(); render();
});
act('edit-favs', el => {
  const p = player(el.dataset.id);
  trackPicker({ title: `Lieblingsstrecken von ${p.name}`, text: 'Genau sechs, wie bei allen COMs. So bekommt niemand einen Vorteil.', mode: selectedMode(), selected: p.prefs.favorites, exact: 6, onSave: async list => { await store.savePlayer(p.id, { prefs: { ...p.prefs, favorites: list } }); render(); } });
});

// ---------- Saisons ----------
const RESET = { 1: 'MMR läuft weiter', 0: 'MMR beginnt neu' };
const resetText = k => RESET[k] ?? `${Math.round(k * 100)} % des MMR-Abstands bleiben`;
function seasonProgress(s) {
  const n = S.races.filter(r => r.seasonId === s.id).length;
  if (s.endedAt) return `Beendet am ${date(s.endedAt)}, ${num(n)} Rennen`;
  if (s.limit === 'races') return `${num(n)} von ${num(s.raceLimit)} Rennen`;
  if (s.limit === 'date') return `Läuft bis ${date(s.endsAt)}, ${num(n)} Rennen`;
  return `Läuft ohne festes Ende, ${num(n)} Rennen`;
}
export function seasonsPage() {
  const now = currentSeason();
  const list = [...S.seasons].reverse();
  return `${head('Saisons', now ? '' : '<button class="btn primary" data-act="new-season">Saison starten</button>', 'Eine Saison fasst alle Rennen eines Abschnitts zusammen. Frühere Ergebnisse bleiben immer erhalten.')}
  ${list.length ? `<div class="cards">${list.map(s => {
    const rows = seasonTable(S.races.filter(r => r.seasonId === s.id), hist(), s.criterion);
    return `<a class="card" href="#/saison/${s.id}"><h2>${esc(s.name)}</h2><p>${seasonProgress(s)}</p>${rows.length ? `<p class="card-win">${who(rows[0].id, { size: 36, link: false, sub: s.endedAt ? 'Gesamtsieger' : 'führt' })}</p>` : '<p class="muted">Noch keine Rennen</p>'}<small>${resetText(s.keep)}</small></a>`;
  }).join('')}</div>` : empty('Noch keine Saison', 'Ohne Saison läuft die Liga einfach weiter. Starte eine, wenn du einen Abschnitt mit eigenem Gesamtsieger willst.')}`;
}
act('new-season', () => dialog(`<form data-submit="start-season"><h2>Saison starten</h2><label class="field"><span>Name</span><input name="name" maxlength="40" value="Saison ${(S.seasons.at(-1)?.no ?? 0) + 1}"></label>
  <label class="field"><span>Ende</span><select name="limit">${option('races', 'Nach einer Anzahl Rennen')}${option('date', 'An einem Datum')}${option('none', 'Ich beende sie selbst')}</select></label><div class="row"><label class="field"><span>Anzahl Rennen</span><input type="number" name="raceLimit" min="1" max="100000" value="240"></label><label class="field"><span>Enddatum</span><input type="date" name="endsAt"></label></div>
  <label class="field"><span>MMR zum Saisonstart</span><select name="keep">${option('1', 'Weiterlaufen lassen')}${option('0.75', '75 % des Abstands zum Startwert behalten')}${option('0.5', '50 % behalten')}${option('0.25', '25 % behalten')}${option('0', 'Alle wieder auf den Startwert')}</select></label>
  <label class="field"><span>Gesamtsieger nach</span><select name="criterion">${Object.entries(SEASON_CRITERIA).map(([k, v]) => option(k, v)).join('')}</select></label>
  <div class="actions"><button class="btn primary">Saison starten</button><button type="button" class="btn" data-act="close">Abbrechen</button></div></form>`, 'small'));
act('start-season', async f => {
  const e = f.elements;
  const s = await store.startSeason({ name: e.name.value.trim(), limit: e.limit.value, raceLimit: Math.floor(Number(e.raceLimit.value)), endsAt: e.endsAt.value ? new Date(`${e.endsAt.value}T23:59:59`).getTime() : null, keep: Number(e.keep.value), criterion: e.criterion.value });
  closeDialog();
  go(`#/saison/${s.id}`);
});
export function seasonPage(id) {
  const s = season(id);
  if (!s) return empty('Saison nicht gefunden', 'Diese Saison gibt es nicht.', '<a class="btn" href="#/saisons">Zu den Saisons</a>');
  const all = S.races.filter(r => r.seasonId === id);
  const modeId = U.seasonMode ?? '';
  const races = modeId ? all.filter(r => r.modeId === modeId) : all;
  const rows = seasonTable(races, hist(), s.criterion);
  const tours = S.tournaments.filter(t => t.seasonId === id && (!modeId || t.modeId === modeId)).reverse();
  const tab = U.tab.season ?? 'tabelle';
  const tools = `${modeSelect('season-mode', { all: true, value: modeId })}${s.endedAt ? '' : `<button class="btn" data-act="end-season" data-id="${id}">Saison beenden</button>`}`;
  let body = empty('Noch keine Rennen', 'Neue Turniere und Simulationen zählen automatisch zu dieser Saison.', '<a class="btn primary" href="#/spielen">Spielen</a>');
  if (races.length) {
    const best = (fn, cmp) => rows.map(r => ({ id: r.id, s: playerStats(r.id, races, hist()) })).sort((a, b) => cmp * (fn(b.s) - fn(a.s)))[0];
    const recs = [['Meiste Siege', x => x.wins, 1, num], ['Bester Ø Platz', x => x.avg, -1, dec], ['Höchste MMR', x => x.peak.mmr, 1, num], ['Größter Zuwachs in einem Rennen', x => x.topGain.delta, 1, signed], ['Längste Siegesserie', x => x.streak, 1, num], ['Meiste Punkte', x => x.points, 1, num]];
    body = tabs('season', [['tabelle', 'Tabelle'], ['rekorde', 'Rekorde'], ['turniere', 'Turniere'], ['rennen', 'Rennen']], tab) + (tab === 'tabelle'
      ? `<section class="panel"><p class="muted">Gewertet nach: ${esc(SEASON_CRITERIA[s.criterion])}. Wer weniger als ein Viertel der Rennen des aktivsten Fahrers hat, steht hinter allen anderen.</p><div class="scroll"><table class="data"><thead><tr><th></th><th>Fahrer</th><th class="n">Wertung</th><th class="n">Punkte</th><th class="n opt">Rennen</th><th class="n opt">Siege</th><th class="n opt">Ø Platz</th><th class="n">MMR</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.id === ME ? 'mine' : ''}${r.qualified ? '' : ' dim'}"><td>${place(i + 1)}</td><td>${who(r.id)}</td><td class="n"><b>${s.criterion === 'perRace' ? dec(r.value) : num(r.value)}</b></td><td class="n">${num(r.points)}</td><td class="n opt">${num(r.races)}</td><td class="n opt">${r.wins}</td><td class="n opt">${dec(r.avg)}</td><td class="n">${delta(r.delta)}</td></tr>`).join('')}</tbody></table></div></section>`
      : tab === 'rekorde' ? `<section class="panel"><ul class="facts">${recs.map(([label, fn, cmp, fmt]) => { const b = best(fn, cmp); return `<li><span>${label}</span>${who(b.id, { size: 26 })}<small>${fmt(fn(b.s))}</small></li>`; }).join('')}</ul></section>`
        : tab === 'turniere' ? `<section class="panel">${tours.length ? tournamentList(tours.slice(0, U.limit)) : '<p class="muted">In dieser Saison gab es nur Einzelrennen.</p>'}${tours.length > U.limit ? '<button class="btn" data-act="more">Mehr zeigen</button>' : ''}</section>`
          : `<section class="panel">${raceList(races.slice(-U.limit).reverse())}${races.length > U.limit ? '<button class="btn" data-act="more">Mehr zeigen</button>' : ''}</section>`);
  }
  return `${head(s.name, tools, `${seasonProgress(s)}. ${resetText(s.keep)}.`)}${rows.length ? `<section class="podium-line"><div>${avatar(player(rows[0].id), 72)}</div><div><p>${s.endedAt ? 'Gesamtsieger' : 'Führt die Saison an'}</p><h2>${esc(nameOf(rows[0].id))}</h2></div></section>` : ''}${body}`;
}
act('season-mode', el => { U.seasonMode = el.value; render(); });
act('end-season', async el => {
  if (!(await confirmDialog('Saison beenden?', 'Der Gesamtsieger steht dann fest. Weitere Rennen zählen nicht mehr zu dieser Saison.', 'Saison beenden', false))) return;
  await store.endSeason(el.dataset.id);
  toast('Saison beendet.');
  render();
});
