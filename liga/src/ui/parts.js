// Wiederverwendete Bausteine.
import { S, activeModes, mode, player, tournament } from '../store.js';
import { ME } from '../data/defaults.js';
import { character, cupOf, gameOf, track } from '../data/games.js';
import { rankProgress } from '../core/ranks.js';
import { dateTime, delta, esc, num, shownDelta } from './dom.js';
import { formatName, speedOf, TEAMS, teamIndex } from '../core/mods.js';
import { teamResult } from '../core/stats.js';
import { U, selectedMode } from './state.js';

const readable = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#14222c' : '#ffffff'; };

/** Profilbild: Hauptfarbe der Figur, Ring in der Zweitfarbe und ein Kürzel. */
export function avatar(p, size = 32) {
  const c = character(p.name);
  const [color, accent] = c ? [c.color, c.accent] : p.colors ?? [p.helmet?.base ?? '#8d99a3', p.helmet?.stripe ?? '#ffffff'];
  const short = c ? c.short : p.name.slice(0, 2);
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="${esc(accent)}"/><circle cx="20" cy="20" r="16.5" fill="${esc(color)}"/><text x="20" y="26" text-anchor="middle" fill="${readable(color)}">${esc(short)}</text></svg>`;
}

export const teamTag = i => `<span class="team-tag"><i style="background:${TEAMS[i].color}"></i>${TEAMS[i].name}</span>`;
/** Geschwindigkeit, falls sie nicht schon im Namen des Modus steht */
export const speedText = (speed, m) => (speed && !m.name.includes(speedOf(speed).name) ? speedOf(speed).name : '');
/** Kurztext zu Geschwindigkeit und Teams, z. B. „3v3v3v3“; leer bei Rennen ohne Angabe. */
export const modText = r => [speedText(r.speed, mode(r.modeId)), r.teams && formatName(r.teams[0].length, r.teams.flat().length)].filter(Boolean).join(', ');
/** Auf- und zuklappbarer Bereich, der beim Neuzeichnen offen bleibt. */
export const fold = (key, label, body) => `<button class="link fold" data-act="toggle" data-key="${key}" aria-expanded="${!!U.open?.[key]}">${esc(label)}</button>${U.open?.[key] ? body : ''}`;

export const who = (id, { size = 28, link = true, sub = '', team = -1 } = {}) => {
  const p = player(id);
  const inner = `${avatar(p, size)}<span class="who-name">${esc(p.name)}${sub ? `<small>${esc(sub)}</small>` : ''}${team >= 0 ? teamTag(team) : ''}</span>`;
  const cls = `who${id === ME ? ' me' : ''}`;
  return link ? `<a class="${cls}" href="#/spieler/${esc(id)}">${inner}</a>` : `<span class="${cls}">${inner}</span>`;
};
export const nameOf = id => player(id)?.name ?? '?';

export function badge(step, size = 28) {
  const chev = step.div === null ? 0 : step.div + 1;
  const marks = chev
    ? Array.from({ length: chev }, (_, i) => `<path d="M11 ${25 - i * 6}l9-5 9 5" fill="none" stroke="#10202a" stroke-width="3" stroke-linejoin="round"/>`).join('')
    : '<path d="M20 9l3 6.5 7 .8-5.2 4.8 1.4 7L20 24.6 13.8 28l1.4-7L10 16.300l7-.8z" fill="#10202a"/>';
  return `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1.5 36 7v13c0 9-6.5 15-16 18.500C10.5 35 4 29 4 20V7Z" fill="${esc(step.color)}"/><path d="M20 1.500V38.500C10.5 35 4 29 4 20V7Z" fill="#fff" opacity=".16"/>${marks}</svg>`;
}
export const rank = (step, size = 24) => `<span class="rank">${badge(step, size)}<span>${esc(step.label)}</span></span>`;

export function progress(p) {
  const next = S.league.steps[p.step.index + 1];
  const v = rankProgress(p.mmr, p.step);
  return `<div class="progress"><div class="bar"><i style="width:${(v * 100).toFixed(1)}%;background:${esc(p.step.color)}"></i></div><small>${next ? `Noch ${num(Math.max(1, Math.ceil(next.lo - p.mmr)))} MMR bis ${esc(next.label)}` : 'Höchster Rang erreicht'}</small></div>`;
}

export const trackName = (id, link = true) => {
  const t = track(id), c = cupOf(id);
  const inner = `<i class="cup" style="background:${c.color}" title="${esc(c.name)}"></i><span>${t.origin ? `<small>${esc(t.origin)}</small> ` : ''}${esc(t.name)}</span>`;
  return link ? `<a class="track" href="#/strecke/${t.id}">${inner}</a>` : `<span class="track">${inner}</span>`;
};

export const sourceTag = s => `<span class="tag ${s === 'sim' ? 'sim' : 'man'}">${s === 'sim' ? 'Simuliert' : 'Eingetragen'}</span>`;
export const place = pos => `<b class="place p${pos}">${pos}.</b>`;

export const option = (value, label, sel) => `<option value="${esc(value)}"${String(value) === String(sel ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
export const modeSelect = (change = 'mode', { all = false, value } = {}) =>
  `<label class="field inline"><span>Spielmodus</span><select data-change="${change}">${all ? option('', 'Alle Modi', value) : ''}${activeModes().map(m => option(m.id, m.name, value ?? selectedMode().id)).join('')}</select></label>`;
export const tabs = (key, list, sel) => `<div class="tabs" role="tablist">${list.map(([id, label]) => `<button role="tab" aria-selected="${id === sel}" data-act="tab" data-key="${key}" data-id="${id}">${esc(label)}</button>`).join('')}</div>`;
export const trackOptions = (sel, ids, m) => {
  const g = gameOf(m);
  const allowed = new Set(ids ?? g.tracks.map(t => t.id));
  return g.cups.map(c => {
    const list = g.tracks.filter(t => t.cupId === c.id && allowed.has(t.id));
    return list.length ? `<optgroup label="${esc(c.name)}">${list.map(t => option(t.id, t.full, sel)).join('')}</optgroup>` : '';
  }).join('');
};
export const empty = (title, text, btn = '') => `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn}</div>`;
export const stat = (label, value, sub = '') => `<div class="stat"><span>${esc(label)}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
export const head = (title, right = '', sub = '') => `<header class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right ? `<div class="page-tools">${right}</div>` : ''}</header>`;

/** Kompakte Rennzeile für Listen. */
export function raceRow(r, focus = ME) {
  const mine = r.results.find(x => x.p === focus);
  const h = mine && S.league.history.get(r.id).get(focus);
  const t = tournament(r.tournamentId);
  return `<li><a class="race-row" href="#/rennen/${r.id}"><span class="race-no">#${r.seq}</span><span class="race-main">${trackName(r.trackId, false)}<small>${esc(mode(r.modeId).name)}, ${modText(r) ? `${modText(r)}, ` : ''}${t ? `${esc(t.name)}, Rennen ${r.no}` : 'Einzelrennen'}, ${dateTime(r.ts)}</small></span>${sourceTag(r.source)}<span class="race-win">${who(r.results[0].p, { size: 24, link: false })}</span><span class="race-me">${mine ? `${place(mine.pos)} ${delta(shownDelta(h))}` : ''}</span></a></li>`;
}
export const raceList = (races, focus) => `<ul class="race-list">${races.map(r => raceRow(r, focus)).join('')}</ul>`;

/** Ergebnistabelle eines Rennens mit MMR vorher, Änderung, nachher; `plain` und Rennen im laufenden Turnier nur mit Punkten. */
export function resultTable(r, { aliases = {}, full = false, plain = false } = {}) {
  const hist = S.league.history.get(r.id);
  if (!hist || plain) return `<div class="scroll"><table class="data"><thead><tr><th>Platz</th><th>Fahrer</th><th class="n">Punkte</th></tr></thead><tbody>${r.results.map(x => `<tr class="${x.p === ME ? 'mine' : ''}"><td>${place(x.pos)}</td><td>${who(x.p, { sub: aliases[x.p] ? `als ${aliases[x.p]}` : '', team: teamIndex(r.teams, x.p) })}</td><td class="n">${x.pts}</td></tr>`).join('')}</tbody></table></div>`;
  return `<div class="scroll"><table class="data"><thead><tr><th>Platz</th><th>Fahrer</th><th class="n opt">Punkte</th>${full ? '<th class="n opt">Erwartet</th><th class="n opt">Vorher</th>' : ''}<th class="n">Änderung</th><th class="n">MMR</th>${full ? '<th class="opt">Rang</th>' : ''}</tr></thead><tbody>${r.results.map(x => {
    const h = hist.get(x.p);
    const d = shownDelta(h);
    const move = h.rankAfter > h.rankBefore ? '<em class="move up">Aufstieg</em>' : h.rankAfter < h.rankBefore ? '<em class="move down">Abstieg</em>' : '';
    return `<tr class="${x.p === ME ? 'mine' : ''}"><td>${place(x.pos)}</td><td>${who(x.p, { sub: aliases[x.p] ? `als ${aliases[x.p]}` : '', team: teamIndex(r.teams, x.p) })}</td><td class="n opt">${x.pts}</td>${full ? `<td class="n opt">${h.expected.toFixed(1).replace('.', ',')}</td><td class="n opt">${num(h.before)}</td>` : ''}<td class="n">${delta(d)}</td><td class="n"><b>${num(h.after)}</b></td>${full ? `<td class="opt">${rank(S.league.steps[h.rankAfter], 22)} ${move}</td>` : ''}</tr>`;
  }).join('')}</tbody></table></div>`;
}

export function voteBoard(votes, drawn = null) {
  const counts = new Map();
  votes.forEach(v => counts.set(v.trackId, (counts.get(v.trackId) ?? 0) + 1));
  return `<ol class="tickets">${votes.map((v, i) => `<li class="ticket${i === drawn ? ' won' : ''}${v.p === ME ? ' mine' : ''}" data-ticket="${i}">${who(v.p, { size: 30, link: false })}${trackName(v.trackId, false)}${counts.get(v.trackId) > 1 ? `<span class="multi">${counts.get(v.trackId)} Stimmen</span>` : ''}</li>`).join('')}</ol>`;
}

/** Teamwertung als Liste; rows aus teamResult oder teamStandings. */
export const teamTable = rows => `<ol class="teams">${rows.map((t, i) => `<li class="${t.ids.includes(ME) ? 'mine' : ''}" style="--team:${TEAMS[t.index].color}">${place(i + 1)}<strong>${TEAMS[t.index].name}</strong><span class="team-faces">${t.ids.map(id => `<span title="${esc(nameOf(id))}">${avatar(player(id), 26)}</span>`).join('')}</span><b>${num(t.points)}</b></li>`).join('')}</ol>`;
export const raceTeams = r => (r.teams ? `<section class="panel"><h2>Teamwertung</h2>${teamTable(teamResult(r))}</section>` : '');
