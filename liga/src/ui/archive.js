// Rennverlauf, Rennansicht, Vergleich, Strecken, Statistiken.
import * as store from '../store.js';
import { S, comIds, mode, player, playerIds, race, tournament } from '../store.js';
import { ME } from '../data/defaults.js';
import { cupOf, gameOf, track } from '../data/games.js';
import { filterRaces, headToHead, playerStats } from '../core/stats.js';
import { formatName, SPEEDS, speedOf, TEAM_SIZES, TEAMS, teamIndex } from '../core/mods.js';
import { tally } from '../core/voting.js';
import { act, confirmDialog, csv, dateTime, dec, dec2, delta, esc, num, pct, shownDelta, signed, toast } from './dom.js';
import { U, go, render, selectedMode } from './state.js';
import { empty, fold, modText, raceTeams, head, avatar, nameOf, option, place, raceList, resultTable, sourceTag, stat, trackName, trackOptions, voteBoard, who } from './parts.js';
import { lineChart, mmrPoints, placesChart, SERIES } from './charts.js';
import { records } from './league.js';
import { clearEntry, entry, entryOrder, tournamentList } from './play.js';

const modTable = (title, map, label) => {
  const rows = [...map.values()].sort((a, b) => a.sum / a.n - b.sum / b.n);
  return `<section class="panel"><h2>${title}</h2>${rows.length ? `<table class="data slim"><tbody>${rows.map(x => `<tr><td>${label(x.key)}</td><td class="n">Ø ${dec(x.sum / x.n)}</td><td class="n">${num(x.n)} Rennen</td><td class="n">${title === 'Teams' && x.key ? `${num(x.teamWins)} Teamsiege` : `${num(x.wins)} Siege`}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Noch kein Rennen mit dieser Angabe.</p>'}</section>`;
};
const hist = () => S.league.history;
const sourceOptions = v => option('', 'Alle', v) + option('manual', 'Eingetragen', v) + option('sim', 'Simuliert', v);

// ---------- Filterleiste ----------
function filterBar(key, fields) {
  const f = (U.filter[key] ??= {});
  const sel = (k, label, opts) => `<label class="field inline"><span>${label}</span><select data-change="filter" data-key="${key}" data-f="${k}">${opts}</select></label>`;
  const parts = {
    modeId: () => sel('modeId', 'Spielmodus', option('', 'Alle', f.modeId) + S.modes.map(m => option(m.id, m.name, f.modeId)).join('')),
    playerId: () => sel('playerId', 'Teilnehmer', option('', 'Alle', f.playerId) + S.players.map(p => option(p.id, p.name, f.playerId)).join('')),
    trackId: () => sel('trackId', 'Strecke', option('', 'Alle', f.trackId) + trackOptions(f.trackId)),
    source: () => sel('source', 'Quelle', sourceOptions(f.source)),
    seasonId: () => (S.seasons.length ? sel('seasonId', 'Saison', option('', 'Alle', f.seasonId) + S.seasons.map(s => option(s.id, s.name, f.seasonId)).join('')) : ''),
    tournamentId: () => (S.tournaments.length ? sel('tournamentId', 'Turnier', option('', 'Alle', f.tournamentId) + [...S.tournaments].reverse().slice(0, 300).map(t => option(t.id, t.name, f.tournamentId)).join('')) : ''),
    team: () => sel('team', 'Teams', option('', 'Alle', f.team) + option('0', 'Ohne Teams', f.team) + TEAM_SIZES.map(n => option(n, formatName(n), f.team)).join('')),
    dates: () => ['from', 'to'].map(k => `<label class="field inline"><span>${k === 'from' ? 'Von' : 'Bis'}</span><input type="date" value="${esc(f[k] ?? '')}" data-change="filter" data-key="${key}" data-f="${k}"></label>`).join(''),
  };
  const active = Object.values(f).filter(Boolean).length;
  return `<div>${fold(`filter-${key}`, active ? `Filter (${active} aktiv)` : 'Filter', `<div class="filters">${fields.map(k => parts[k]()).join('')}${active ? `<button class="link" data-act="filter-clear" data-key="${key}">Filter zurücksetzen</button>` : ''}</div>`)}</div>`;
}
act('filter', el => { U.filter[el.dataset.key][el.dataset.f] = el.value; U.limit = 30; render(); });
act('filter-clear', el => { U.filter[el.dataset.key] = {}; render(); });
act('more', () => { U.limit += 60; render(); });

// ---------- Rennverlauf ----------
export function historyPage(tab = 'rennen') {
  const link = (id, label) => `<a role="tab" aria-selected="${tab === id}" href="#/verlauf/${id}">${label}</a>`;
  const nav = `<div class="tabs" role="tablist">${link('rennen', 'Rennen')}${link('turniere', 'Turniere')}${link('simulationen', 'Simulationen')}${tab === 'vergleich' ? link('vergleich', 'Vergleich') : ''}</div>`;
  const body = tab === 'turniere' ? archive() : tab === 'vergleich' ? compareRaces() : raceHistory(tab === 'simulationen');
  return head('Verlauf', tab === 'rennen' ? '<button class="btn" data-act="csv-races">Als CSV sichern</button>' : '') + nav + body;
}
function raceHistory(sim) {
  const key = sim ? 'sims' : 'races';
  const bar = filterBar(key, sim ? ['modeId', 'team', 'playerId', 'trackId', 'tournamentId', 'dates'] : ['modeId', 'team', 'playerId', 'trackId', 'source', 'seasonId', 'tournamentId', 'dates']);
  const f = U.filter[key];
  const list = filterRaces(S.races, sim ? { ...f, source: 'sim' } : f).reverse();
  if (!list.length) return bar + empty('Keine Rennen gefunden', S.races.length ? 'Ändere die Filter, um andere Rennen zu sehen.' : 'Sobald du ein Turnier beendest oder Rennen simulierst, erscheint es hier.');
  return `${bar}<section class="panel"><p class="muted">${num(list.length)} Rennen</p>${sim ? simTable(list.slice(0, U.limit)) : raceList(list.slice(0, U.limit), f.playerId || ME)}${list.length > U.limit ? '<button class="btn" data-act="more">Mehr zeigen</button>' : ''}</section>`;
}
const simTable = list => `<div class="scroll"><table class="data"><thead><tr><th>Rennen</th><th>Zeitpunkt</th><th>Strecke</th><th class="opt">Modus</th><th>Sieger</th><th class="opt">Teilnehmer</th><th class="n">Größter Gewinn und Verlust</th></tr></thead><tbody>${list.map(r => {
  const h = [...hist().get(r.id).values()].sort((a, b) => b.delta - a.delta);
  return `<tr><td><a href="#/rennen/${r.id}">#${r.seq}</a></td><td>${dateTime(r.ts)}</td><td>${trackName(r.trackId)}</td><td class="opt">${esc(mode(r.modeId).name)}</td><td>${who(r.results[0].p, { size: 24 })}</td><td class="opt helmets">${r.results.map(x => `<span title="${x.pos}. ${esc(nameOf(x.p))}">${avatar(player(x.p), 20)}</span>`).join('')}</td><td class="n">${esc(nameOf(h[0].id))} ${delta(h[0].delta)}<br>${esc(nameOf(h.at(-1).id))} ${delta(h.at(-1).delta)}</td></tr>`;
}).join('')}</tbody></table></div>`;
function archive() {
  const bar = filterBar('tours', ['modeId', 'source', 'seasonId']);
  const f = U.filter.tours;
  const list = S.tournaments.filter(t => (!f.modeId || t.modeId === f.modeId) && (!f.source || t.source === f.source) && (!f.seasonId || t.seasonId === f.seasonId)).reverse();
  return bar + (list.length ? `<section class="panel"><p class="muted">${num(list.length)} Turniere</p>${tournamentList(list.slice(0, U.limit))}${list.length > U.limit ? '<button class="btn" data-act="more">Mehr zeigen</button>' : ''}</section>` : empty('Keine Turniere gefunden', 'Abgeschlossene Turniere werden hier dauerhaft aufbewahrt.'));
}
act('csv-races', () => {
  const list = filterRaces(S.races, U.filter.races);
  csv('Rennen', [['Rennen', 'Datum', 'Quelle', 'Modus', 'Geschwindigkeit', 'Teamformat', 'Turnier', 'Strecke', 'Platz', 'Fahrer', 'Team', 'Punkte', 'Erwarteter Platz', 'MMR vorher', 'MMR-Änderung', 'MMR nachher'],
    ...list.flatMap(r => r.results.map(x => { const h = hist().get(r.id).get(x.p); return [r.seq, dateTime(r.ts), r.source === 'sim' ? 'Simuliert' : 'Eingetragen', mode(r.modeId).name, r.speed ? speedOf(r.speed).name : '', r.teams ? formatName(r.teams[0].length, r.results.length) : '', tournament(r.tournamentId)?.name ?? '', track(r.trackId).full, x.pos, nameOf(x.p), r.teams ? TEAMS[teamIndex(r.teams, x.p)].name : '', x.pts, h.expected, h.before, h.delta, h.after]; }))]);
});

// ---------- Einzelnes Rennen ----------
export function racePage(id) {
  const r = race(id);
  if (!r) return empty('Rennen nicht gefunden', 'Es wurde gelöscht oder gehört zu einer anderen Sicherung.', '<a class="btn" href="#/verlauf">Zum Rennverlauf</a>');
  const t = tournament(r.tournamentId);
  const editing = U.editing === id;
  const tr = track(r.trackId);
  const top = head(tr.full, editing ? '' : `${hist().has(id) ? `<a class="btn" href="#/verlauf/vergleich" data-act="cmp-set" data-seq="${r.seq}">Vergleichen</a>` : ''}<button class="btn" data-act="edit" data-id="${id}">Ergebnis korrigieren</button><button class="btn" data-act="del-race" data-id="${id}">Löschen</button>`,
    `${hist().has(id) ? `Rennen #${r.seq}, ` : ''}${esc(mode(r.modeId).name)}, ${modText(r) ? `${modText(r)}, ` : ''}${t ? `<a href="#/turnier/${t.id}">${esc(t.name)}</a>, Rennen ${r.no}, ` : ''}${dateTime(r.ts)} ${sourceTag(r.source)}${r.editedAt ? ` Korrigiert am ${dateTime(r.editedAt)}` : ''}`);
  if (editing) return `${top}<section class="panel"><h2>Ergebnis korrigieren</h2><p class="muted">Nach dem Speichern werden dieses und alle folgenden Rennen neu bewertet.</p><label class="field"><span>Strecke</span><select id="edit-track">${trackOptions(r.trackId, null, mode(r.modeId))}</select></label>${entry(`edit:${id}`, r.results.map(x => x.p), t?.aliases, r.results.map(x => x.p), r.teams)}<div class="actions"><button class="btn primary" data-act="edit-save" data-id="${id}">Korrektur speichern</button><button class="btn" data-act="edit-cancel">Abbrechen</button></div></section>`;
  if (!hist().has(id)) return `${top}${raceTeams(r)}<section class="panel"><h2>Ergebnis</h2>${resultTable(r, { aliases: t?.aliases })}<p class="muted">MMR gibt es, sobald das Turnier beendet ist.</p></section>`;
  const h = [...hist().get(id).values()];
  const factor = h.reduce((s, x) => s + x.before, 0) / h.length;
  return `${top}${raceTeams(r)}<section class="panel"><h2>Ergebnis</h2>${resultTable(r, { aliases: t?.aliases, full: true })}<details class="explain"><summary>So kommt die MMR zustande</summary><p>Jeder Fahrer wird mit allen ${h.length - (r.teams?.[0].length ?? 1)} Gegnern einzeln verglichen.${r.teams ? ' Teamkollegen zählen nicht als Gegner.' : ''} Aus den MMR-Werten vor dem Rennen (Schnitt ${num(factor)}) folgt der erwartete Platz. Wer davor landet, gewinnt, wer dahinter landet, verliert. Das Gewicht sinkt mit der Zahl gefahrener Rennen und steigt, wenn jemand anhaltend über oder unter der Erwartung liegt.</p><div class="scroll"><table class="data slim"><thead><tr><th>Fahrer</th><th class="n">Erwartet</th><th class="n">Erreicht</th><th class="n">Gegner-Schnitt</th><th class="n">Gewicht</th><th class="n">Änderung</th></tr></thead><tbody>${h.map(x => `<tr><td>${who(x.id, { size: 22 })}</td><td class="n">${dec2(x.expected)}</td><td class="n">${x.pos}</td><td class="n">${num(x.field)}</td><td class="n">${dec(x.k)}</td><td class="n">${dec(x.delta)}</td></tr>`).join('')}</tbody></table></div></details></section>
  ${r.votes.length ? `<section class="panel"><h2>Streckenabstimmung</h2><p class="muted">${r.votes[r.drawn]?.trackId === r.trackId ? `${esc(trackShare(r))}` : 'Die Strecke wurde nachträglich korrigiert.'}</p>${fold('votes', 'Alle Stimmen', voteBoard(r.votes, r.drawn))}</section>` : '<section class="panel"><h2>Strecke</h2><p class="muted">Im ersten Rennen eines Turniers wird die Strecke ohne Abstimmung ausgelost.</p></section>'}`;
}
const trackShare = r => { const x = tally(r.votes).find(v => v.trackId === r.trackId); return `${track(r.trackId).full} hatte ${x.count} von ${r.votes.length} Stimmen, also ${pct(x.chance)} Chance. Gezogen wurde die Stimme von ${nameOf(r.votes[r.drawn].p)}.`; };
act('edit', el => { clearEntry(); U.editing = el.dataset.id; render(); });
act('edit-cancel', () => { U.editing = null; clearEntry(); render(); });
act('edit-save', async el => {
  const id = el.dataset.id;
  await store.editRace(id, { order: entryOrder(`edit:${id}`), trackId: document.getElementById('edit-track').value });
  U.editing = null; clearEntry();
  toast('Korrigiert. Alle folgenden Rennen sind neu bewertet.');
  render();
});
act('del-race', async el => {
  const r = race(el.dataset.id);
  if (!(await confirmDialog('Rennen löschen?', 'Das Rennen verschwindet aus allen Statistiken und die folgenden MMR-Werte werden neu berechnet.', 'Rennen löschen'))) return;
  await store.deleteRace(r.id);
  toast('Rennen gelöscht, MMR neu berechnet.');
  go(tournament(r.tournamentId) ? `#/turnier/${r.tournamentId}` : '#/verlauf');
});

// ---------- Rennen vergleichen ----------
act('cmp-set', el => { const c = (U.cmp ??= {}); if (c.a && !c.b && c.a !== el.dataset.seq) c.b = el.dataset.seq; else { c.a = el.dataset.seq; c.b = ''; } go('#/verlauf/vergleich'); });
act('cmp', el => { (U.cmp ??= {})[el.dataset.f] = el.value; render(); });
function compareRaces() {
  if (S.races.length < 2) return empty('Zu wenige Rennen', 'Für einen Vergleich braucht es zwei gespeicherte Rennen.');
  const c = (U.cmp ??= {});
  const a = S.races.find(r => r.seq === Number(c.a)), b = S.races.find(r => r.seq === Number(c.b));
  const input = (k, label) => `<label class="field inline"><span>${label}</span><input type="number" min="1" placeholder="Rennnummer" value="${esc(c[k] ?? '')}" data-change="cmp" data-f="${k}"></label>`;
  const bar = `<div class="filters">${input('a', 'Erstes Rennen')}${input('b', 'Zweites Rennen')}</div>`;
  if (!a || !b) return `${bar}${empty('Zwei Rennen wählen', `Trage die Nummern aus dem Rennverlauf ein, möglich ist #${S.races[0].seq} bis #${S.races.at(-1).seq}. Oder öffne ein Rennen und tippe auf „Vergleichen“.${(c.a && !a) || (c.b && !b) ? ' Eine der eingetragenen Nummern gibt es nicht.' : ''}`)}`;
  const ids = playerIds().filter(id => [a, b].some(r => r.results.some(x => x.p === id)));
  const cell = (r, id) => { const x = r.results.find(y => y.p === id); if (!x) return '<td colspan="2" class="muted">nicht dabei</td>'; const h = hist().get(r.id).get(id); return `<td>${place(x.pos)}</td><td class="n">${delta(shownDelta(h))}</td>`; };
  const pos = (r, id) => r.results.find(x => x.p === id)?.pos;
  const th = r => `<th colspan="2"><a href="#/rennen/${r.id}">#${r.seq} ${esc(track(r.trackId).full)}</a><small>${esc(mode(r.modeId).name)}, ${dateTime(r.ts)}</small></th>`;
  return `${bar}<section class="panel"><div class="scroll"><table class="data"><thead><tr><th>Fahrer</th>${th(a)}${th(b)}<th class="n">Plätze</th></tr></thead><tbody>${ids.sort((x, y) => (pos(a, x) ?? 99) - (pos(a, y) ?? 99)).map(id => { const d = pos(a, id) && pos(b, id) ? pos(a, id) - pos(b, id) : null; return `<tr class="${id === ME ? 'mine' : ''}"><td>${who(id)}</td>${cell(a, id)}${cell(b, id)}<td class="n">${d === null ? '' : delta(d)}</td></tr>`; }).join('')}</tbody></table></div></section>`;
}

// ---------- Strecken ----------
export function tracksPage() {
  const g = gameOf(selectedMode());
  const bar = filterBar('tracks', ['modeId', 'source']);
  const races = filterRaces(S.races, U.filter.tracks);
  const count = new Map();
  races.forEach(r => count.set(r.trackId, (count.get(r.trackId) ?? 0) + 1));
  const mine = playerStats(ME, races, hist()).tracks;
  const sort = U.sort.tracks ?? 'cup';
  const row = t => { const m = mine.get(t.id); return `<li><a class="track-row" href="#/strecke/${t.id}">${trackName(t.id, false)}<span class="n">${count.get(t.id) ? `${num(count.get(t.id))} Rennen` : ''}</span><span class="n">${m ? `Du: Ø ${dec(m.sum / m.n)}${m.wins ? `, ${m.wins} ${m.wins === 1 ? 'Sieg' : 'Siege'}` : ''}` : ''}</span></a></li>`; };
  const sorted = [...g.tracks].sort((a, b) => (sort === 'played' ? (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0) : (mine.get(a.id) ? mine.get(a.id).sum / mine.get(a.id).n : 99) - (mine.get(b.id) ? mine.get(b.id).sum / mine.get(b.id).n : 99)));
  return `${head('Strecken', '', `${g.tracks.length} Strecken in ${g.cups.length} Cups, inklusive Booster-Streckenpass.`)}<div class="filters-row">${bar}<label class="field inline"><span>Sortiert nach</span><select data-change="sort-tracks">${option('cup', 'Cup', sort)}${option('played', 'Häufigkeit', sort)}${option('mine', 'Meinem Ø Platz', sort)}</select></label></div>
  ${sort === 'cup' ? `<div class="cups">${g.cups.map(c => `<section class="panel cup-panel" style="--cup:${c.color}"><h2>${esc(c.name)}</h2><ul>${g.tracks.filter(t => t.cupId === c.id).map(row).join('')}</ul></section>`).join('')}</div>` : `<section class="panel cup-panel"><ul>${sorted.map(row).join('')}</ul></section>`}`;
}
act('sort-tracks', el => { U.sort.tracks = el.value; render(); });

export function trackPage(id) {
  const t = track(id);
  if (!t) return empty('Strecke nicht gefunden', 'Diese Strecke gibt es nicht.', '<a class="btn" href="#/strecken">Zu den Strecken</a>');
  const bar = filterBar('track', ['modeId', 'source', 'seasonId']);
  const races = filterRaces(S.races, { ...U.filter.track, trackId: id });
  const fans = comIds().filter(c => player(c).prefs.favorites.includes(id));
  const rows = playerIds().map(p => ({ id: p, s: playerStats(p, races, hist()) })).filter(r => r.s.races).sort((a, b) => a.s.avg - b.s.avg);
  const me = rows.find(r => r.id === ME)?.s;
  const top = head(t.full, '', `${esc(cupOf(id).name)}${fans.length ? `. Lieblingsstrecke von ${fans.map(f => esc(nameOf(f))).join(', ')}` : ''}`) + bar;
  if (!races.length) return top + empty('Hier wurde noch nicht gefahren', 'Schlage die Strecke in der nächsten Abstimmung vor.');
  return `${top}<div class="stats">${stat('Rennen', num(races.length))}${stat('Mein Ø Platz', dec(me?.avg))}${stat('Meine Siege', num(me?.wins ?? 0))}${stat('Meine Podien', num(me?.podiums ?? 0))}${stat('Mein bester Platz', me ? `${me.best}.` : '–')}${stat('Meine Ø MMR-Änderung', me ? signed(me.gain / me.races) : '–')}</div>
  <div class="cols wide-left"><section class="panel"><h2>Wer hier gut fährt</h2><div class="scroll"><table class="data"><thead><tr><th></th><th>Fahrer</th><th class="n">Ø Platz</th><th class="n">Rennen</th><th class="n opt">Siege</th><th class="n opt">Podien</th><th class="n opt">Bester</th><th class="n">Ø MMR</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.id === ME ? 'mine' : ''}"><td>${i + 1}</td><td>${who(r.id)}</td><td class="n"><b>${dec(r.s.avg)}</b></td><td class="n">${r.s.races}</td><td class="n opt">${r.s.wins}</td><td class="n opt">${r.s.podiums}</td><td class="n opt">${r.s.best}.</td><td class="n">${delta(r.s.gain / r.s.races)}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="panel"><h2>${esc(nameOf(ME))} gegen einzelne COMs</h2>${me ? `<table class="data slim"><tbody>${comIds().map(c => ({ c, d: headToHead(ME, c, races, hist()) })).filter(x => x.d.races).map(({ c, d }) => `<tr><td>${who(c, { size: 24 })}</td><td class="n">${d.winsA}:${d.winsB}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Du bist hier noch nicht gefahren.</p>'}</section></div>
  <section class="panel"><h2>Rennen auf dieser Strecke</h2>${raceList(races.slice(-U.limit).reverse())}${races.length > U.limit ? '<button class="btn" data-act="more">Mehr zeigen</button>' : ''}</section>`;
}

// ---------- Statistiken ----------
export function statsPage(tab = 'uebersicht', a) {
  if (a && player(a)) { U.duel = { a, b: a === ME ? S.league.standings(selectedMode().id, comIds())[0].id : ME }; }
  const link = (id, label) => `<a role="tab" aria-selected="${tab === id}" href="#/statistiken/${id}">${label}</a>`;
  const nav = `<div class="tabs" role="tablist">${link('uebersicht', 'Übersicht')}${link('verlauf', 'MMR-Verlauf')}${link('strecken', 'COMs auf Strecken')}${link('vergleich', 'Direktvergleich')}${link('rekorde', 'Rekorde')}</div>`;
  const bar = filterBar('stats', ['modeId', 'team', 'source', 'seasonId', 'dates']);
  const races = filterRaces(S.races, U.filter.stats);
  const body = ({ verlauf: courses, strecken: comTracks, vergleich: duel, rekorde: leagueRecords }[tab] ?? overview);
  return `${head('Statistiken', '<button class="btn" data-act="csv-stats">Als CSV sichern</button>')}${nav}${bar}${races.length ? body(races) : empty('Keine Rennen in dieser Auswahl', S.races.length ? 'Ändere die Filter, um andere Rennen auszuwerten.' : 'Trage ein Rennen ein oder simuliere welche, dann füllt sich dieser Bereich.')}`;
}
const playerSelect = (k, label, v) => `<label class="field inline"><span>${label}</span><select data-change="stat-player" data-k="${k}">${S.players.map(p => option(p.id, p.name, v)).join('')}</select></label>`;
act('stat-player', el => { if (el.dataset.k === 'one') U.statPlayer = el.value; else U.duel[el.dataset.k] = el.value; render(); });

function overview(races) {
  const id = U.statPlayer ?? ME;
  const s = playerStats(id, races, hist());
  const manual = races.filter(r => r.source === 'manual').length;
  return `<div class="filters">${playerSelect('one', 'Auswertung für', id)}</div>
  ${s.races ? `<div class="stats">${stat('Rennen', num(s.races))}${stat('Siege', num(s.wins), pct(s.wins / s.races))}${stat('Podiumsplätze', num(s.podiums), pct(s.podiums / s.races))}${stat('Ø Platz', dec(s.avg))}${stat('Höchste MMR', num(s.peak.mmr))}${stat('Größter Zuwachs', signed(s.topGain.delta))}${stat('Längste Siegesserie', num(s.streak))}${stat('Häufigster Platz', `${s.mode}.`)}</div>
  <div class="cols">${modTable('Geschwindigkeit', s.speeds, k => speedOf(k).name)}${modTable('Teams', s.formats, k => (k ? `${k}er-Teams` : 'Ohne Teams'))}</div>
  <div class="cols"><section class="panel"><h2>Platzierungen</h2>${placesChart(s.places)}</section><section class="panel"><h2>Beste und schlechteste Strecken</h2><table class="data slim"><tbody>${[...s.trackList.slice(0, 4), ...s.trackList.slice(4).slice(-4)].map(t => `<tr><td>${trackName(t.trackId)}</td><td class="n">Ø ${dec(t.avg)}</td><td class="n">${t.n} Rennen</td><td class="n">${delta(t.avgDelta)}</td></tr>`).join('')}</tbody></table></section></div>` : empty(`${nameOf(id)} ist hier noch nicht gefahren`, 'Wähle einen anderen Fahrer oder ändere die Filter.')}
  <section class="panel"><h2>Alle Fahrer</h2><p class="muted">${num(races.length)} Rennen, davon ${num(manual)} eingetragen</p><div class="scroll"><table class="data"><thead><tr><th>Fahrer</th><th class="n">Rennen</th><th class="n">Siege</th><th class="n">Siegquote</th><th class="n opt">Top 3</th><th class="n">Ø Platz</th><th class="n opt">Punkte je Rennen</th><th class="n">MMR</th></tr></thead><tbody>${playerIds().map(p => playerStats(p, races, hist())).filter(x => x.races).sort((x, y) => x.avg - y.avg).map(x => `<tr class="${x.id === ME ? 'mine' : ''}"><td>${who(x.id)}</td><td class="n">${num(x.races)}</td><td class="n">${x.wins}</td><td class="n">${pct(x.wins / x.races)}</td><td class="n opt">${x.podiums}</td><td class="n"><b>${dec2(x.avg)}</b></td><td class="n opt">${dec(x.points / x.races)}</td><td class="n">${delta(x.gain)}</td></tr>`).join('')}</tbody></table></div></section>`;
}
function chartMode() { return U.filter.stats.modeId || selectedMode().id; }
function courses(races) {
  const ids = (U.chartIds ??= [ME, ...S.league.standings(selectedMode().id, comIds()).slice(0, 2).map(p => p.id)]);
  const inSet = new Set(races.map(r => r.id)), modeId = chartMode();
  return `<section class="panel"><h2>MMR-Verlauf im Modus ${esc(mode(modeId).name)}</h2><p class="muted">Bis zu drei Fahrer gleichzeitig. Den Zeitraum bestimmst du mit „Von“ und „Bis“.</p><div class="filters">${[0, 1, 2].map(i => `<label class="field inline"><span>Fahrer ${i + 1}</span><select data-change="chart-id" data-i="${i}">${option('', 'Niemand', ids[i])}${S.players.filter(p => p.id === ids[i] || !ids.includes(p.id)).map(p => option(p.id, p.name, ids[i])).join('')}</select></label>`).join('')}</div>${lineChart(ids.map((id, i) => id && { name: nameOf(id), color: SERIES[i], points: mmrPoints(id, modeId, r => inSet.has(r.id)) }).filter(Boolean), { height: 340 })}</section>`;
}
act('chart-id', el => { U.chartIds[el.dataset.i] = el.value; render(); });
function comTracks(races) {
  return `<div class="cards wide">${comIds().map(id => ({ id, list: playerStats(id, races, hist()).trackList })).filter(x => x.list.length).map(({ id, list }) => {
    const often = list.filter(t => t.n >= 2);
    const use = often.length >= 3 ? often : list;
    return `<section class="card"><div class="card-top">${avatar(player(id), 40)}<h2>${esc(nameOf(id))}</h2></div><table class="data slim"><tbody>${use.slice(0, 4).map(t => `<tr><td>${trackName(t.trackId)}</td><td class="n">Ø ${dec(t.avg)}</td><td class="n">${t.wins ? `${t.wins} ${t.wins === 1 ? 'Sieg' : 'Siege'}` : ''}</td><td class="n">${t.n}×</td></tr>`).join('')}</tbody></table></section>`;
  }).join('')}</div><p class="muted">Gezeigt werden die vier Strecken mit dem besten Ø Platz, bevorzugt solche mit mindestens zwei Rennen.</p>`;
}
function duel(races) {
  const { a, b } = (U.duel ??= { a: ME, b: comIds()[0] });
  const pickers = `<div class="filters">${playerSelect('a', 'Fahrer 1', a)}${playerSelect('b', 'Fahrer 2', b)}</div>`;
  if (a === b) return pickers + empty('Zwei verschiedene Fahrer wählen', 'Ein Fahrer kann nicht gegen sich selbst antreten.');
  const d = headToHead(a, b, races, hist());
  if (!d.races) return pickers + empty('Noch kein gemeinsames Rennen', 'In dieser Auswahl sind die beiden nie gegeneinander gefahren.');
  const modeId = chartMode(), inSet = new Set(races.map(r => r.id));
  const row = (label, x, y) => `<tr><td class="n">${x}</td><th>${label}</th><td>${y}</td></tr>`;
  const tracks = [...d.tracks.values()].sort((x, y) => y.n - x.n);
  return `${pickers}<section class="panel duel"><div class="duel-top"><div>${avatar(player(a), 64)}<strong>${esc(nameOf(a))}</strong></div><b>${d.winsA}<span>:</span>${d.winsB}</b><div>${avatar(player(b), 64)}<strong>${esc(nameOf(b))}</strong></div></div><div class="duel-bar"><i style="width:${(d.winsA / d.races) * 100}%;background:${SERIES[0]}"></i><i style="flex:1;background:${SERIES[1]}"></i></div>
  <table class="data duel-table"><tbody>${row('Vor dem anderen im Ziel', pct(d.winsA / d.races), pct(d.winsB / d.races))}${row('Ø Platz in gemeinsamen Rennen', dec(d.avgA), dec(d.avgB))}${row('MMR aus gemeinsamen Rennen', delta(d.deltaA), delta(d.deltaB))}${row(`MMR im Modus ${esc(mode(modeId).name)}`, num(S.league.player(modeId, a).mmr), num(S.league.player(modeId, b).mmr))}</tbody></table><p class="muted">Gemeinsame Rennen: ${num(d.races)}, gemeinsame Turniere: ${num(d.tournaments.size)}</p></section>
  <section class="panel"><h2>MMR-Entwicklung im Modus ${esc(mode(modeId).name)}</h2>${lineChart([a, b].map((id, i) => ({ name: nameOf(id), color: SERIES[i], points: mmrPoints(id, modeId, r => inSet.has(r.id)) })))}</section>
  <section class="panel"><h2>Duelle nach Strecke</h2><div class="scroll"><table class="data"><thead><tr><th>Strecke</th><th class="n">Duelle</th><th class="n">Ø ${esc(nameOf(a))}</th><th class="n">Ø ${esc(nameOf(b))}</th></tr></thead><tbody>${tracks.slice(0, U.limit).map(t => `<tr><td>${trackName(t.trackId)}</td><td class="n">${t.winsA}:${t.winsB}</td><td class="n">${dec(t.sumA / t.n)}</td><td class="n">${dec(t.sumB / t.n)}</td></tr>`).join('')}</tbody></table></div>${tracks.length > U.limit ? '<button class="btn" data-act="more">Mehr zeigen</button>' : ''}</section>`;
}
function leagueRecords(races) {
  const all = playerIds().map(id => playerStats(id, races, hist())).filter(s => s.races);
  const top = (label, fn, fmt, get = null, dir = 1) => { const s = [...all].sort((a, b) => dir * (fn(b) - fn(a)))[0]; const r = get?.(s); return `<li><span>${label}</span>${who(s.id, { size: 28 })}<b>${fmt(fn(s))}</b>${r ? `<a href="#/rennen/${r.id}">Rennen #${r.seq}</a>` : ''}</li>`; };
  return `<section class="panel"><h2>Ligarekorde</h2><ul class="facts records">${top('Höchste MMR', s => s.peak.mmr, num, s => s.peak.race)}${top('Größter Zuwachs in einem Rennen', s => s.topGain.delta, signed, s => s.topGain.race)}${top('Größter Verlust in einem Rennen', s => s.topLoss.delta, signed, s => s.topLoss.race, -1)}${top('Meiste Siege', s => s.wins, num)}${top('Meiste Podiumsplätze', s => s.podiums, num)}${top('Längste Siegesserie', s => s.streak, num)}${top('Bester Ø Platz', s => s.avg, dec2, null, -1)}${top('Meiste Punkte', s => s.points, num)}</ul></section><section class="panel"><h2>Meine Rekorde</h2>${records(playerStats(ME, races, hist()))}</section>`;
}
act('csv-stats', () => csv('Statistik', [['Fahrer', 'Rennen', 'Eingetragen', 'Simuliert', 'Siege', 'Podien', 'Ø Platz', 'Punkte', 'MMR-Zuwachs', 'Höchste MMR', 'Längste Siegesserie'], ...playerIds().map(id => playerStats(id, filterRaces(S.races, U.filter.stats), hist())).map(s => [nameOf(s.id), s.races, s.manual, s.sim, s.wins, s.podiums, s.avg ?? '', s.points, s.gain, s.peak?.mmr ?? '', s.streak])]));
