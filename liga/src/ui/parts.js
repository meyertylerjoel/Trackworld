// Wiederverwendete Bausteine.
import { S, activeModes, mode, player, tournament } from '../store.js';
import { ME } from '../data/defaults.js';
import { cupOf, gameOf, track } from '../data/games.js';
import { rankProgress } from '../core/ranks.js';
import { dateTime, delta, esc, num, shownDelta } from './dom.js';
import { selectedMode } from './state.js';

const PATTERNS = {
  mitte: s => `<path d="M8 17C11 11 16 8.5 23 8.5" stroke="${s}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  krone: s => `<path d="M9 19l1-8 4 4 4-7 4 6 4-6 1 5" fill="none" stroke="${s}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`,
  punkte: s => `<g fill="${s}"><circle cx="13" cy="14" r="3.6"/><circle cx="22" cy="9.6" r="2.7"/><circle cx="11.5" cy="25" r="3"/><circle cx="29.5" cy="11" r="1.8"/></g>`,
  schild: s => `<path d="M9 20c0-6 5-11 12-11l-4 8 1 7-5 6c-3-2-4-6-4-10Z" fill="${s}"/>`,
  zacken: s => `<path d="M7 21l5-3-1-5 6 1 1-6 6 4 4-5 3 4-7 2-3 3-5 1-2 5-7 1Z" fill="${s}"/>`,
  karo: s => `<g fill="${s}"><path d="M9 15l4-3.5 3 4-4 3.5zM16 15.500l4-3.5-3-4-4 3.500zM20 12l4-3 1.5 3-3 2z"/><path d="M8 24l4-5 3 4-3 5z"/></g>`,
};
export const patternNames = Object.keys(PATTERNS);

export function helmet(p, size = 32) {
  const { base, stripe, pattern } = p.helmet;
  return `<svg class="helmet" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><path fill="${esc(base)}" d="M4 23C4 12 12 4 22 4s15 7 15 15v4H24l-2 6h12l-1 4c-.5 2-2 3-4 3H14C8 36 4 30 4 23Z"/>${(PATTERNS[pattern] ?? PATTERNS.mitte)(esc(stripe))}<path fill="#0d171e" d="M24.5 15H36c.8 2.5 1 5 1 8H24.500c-2.3 0-3.5-1.8-3.5-4s1.2-4 3.5-4Z"/><path d="M26 17.500h6" stroke="#8fd3ff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></svg>`;
}

export const who = (id, { size = 28, link = true, sub = '' } = {}) => {
  const p = player(id);
  const inner = `${helmet(p, size)}<span class="who-name">${esc(p.name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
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
  return `<li><a class="race-row" href="#/rennen/${r.id}"><span class="race-no">#${r.seq}</span><span class="race-main">${trackName(r.trackId, false)}<small>${esc(mode(r.modeId).name)}, ${t ? `${esc(t.name)}, Rennen ${r.no}` : 'Einzelrennen'}, ${dateTime(r.ts)}</small></span>${sourceTag(r.source)}<span class="race-win">${who(r.results[0].p, { size: 24, link: false })}</span><span class="race-me">${mine ? `${place(mine.pos)} ${delta(shownDelta(h))}` : ''}</span></a></li>`;
}
export const raceList = (races, focus) => `<ul class="race-list">${races.map(r => raceRow(r, focus)).join('')}</ul>`;

/** Ergebnistabelle eines Rennens mit MMR vorher, Änderung, nachher. */
export function resultTable(r, { animate = false, aliases = {} } = {}) {
  const hist = S.league.history.get(r.id);
  return `<div class="scroll"><table class="data"><thead><tr><th>Platz</th><th>Fahrer</th><th class="n opt">Punkte</th><th class="n opt">Erwartet</th><th class="n">Vorher</th><th class="n">Änderung</th><th class="n">Nachher</th><th class="opt">Rang</th></tr></thead><tbody>${r.results.map(x => {
    const h = hist.get(x.p);
    const d = shownDelta(h);
    const move = h.rankAfter > h.rankBefore ? '<em class="move up">Aufstieg</em>' : h.rankAfter < h.rankBefore ? '<em class="move down">Abstieg</em>' : '';
    return `<tr class="${x.p === ME ? 'mine' : ''}"><td>${place(x.pos)}</td><td>${who(x.p, { sub: aliases[x.p] ? `als ${aliases[x.p]}` : '' })}</td><td class="n opt">${x.pts}</td><td class="n opt">${h.expected.toFixed(1).replace('.', ',')}</td><td class="n">${num(h.before)}</td><td class="n">${delta(d)}</td><td class="n"><b${animate ? ` data-from="${Math.round(h.before)}" data-to="${Math.round(h.after)}"` : ''}>${num(h.after)}</b></td><td class="opt">${rank(S.league.steps[h.rankAfter], 22)} ${move}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

export function voteBoard(votes, drawn = null) {
  const counts = new Map();
  votes.forEach(v => counts.set(v.trackId, (counts.get(v.trackId) ?? 0) + 1));
  return `<ol class="tickets">${votes.map((v, i) => `<li class="ticket${i === drawn ? ' won' : ''}${v.p === ME ? ' mine' : ''}" data-ticket="${i}">${who(v.p, { size: 30, link: false })}${trackName(v.trackId, false)}${counts.get(v.trackId) > 1 ? `<span class="multi">${counts.get(v.trackId)} Stimmen</span>` : ''}</li>`).join('')}</ol>`;
}
