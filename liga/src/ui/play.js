// Spielen: Turnier starten, Turnierablauf, Simulation.
import * as store from '../store.js';
import { S, activeTournament, comIds, mode, player, racesOf, tournament } from '../store.js';
import { ME } from '../data/defaults.js';
import { cupOf, gameOf, poolOf, track } from '../data/games.js';
import { shuffle } from '../core/random.js';
import { formatName, RANDOM, speedOf, TEAM_SIZES, teamIndex, TEAMS, teamsFit } from '../core/mods.js';
import { tally } from '../core/voting.js';
import { sameTeams, standingsOf, playerStats, teamResult, teamStandings } from '../core/stats.js';
import { $, $$, act, closeDialog, confirmDialog, csv, dateTime, dec, delta, dialog, esc, num, pct, reducedMotion, signed, toast, wait } from './dom.js';
import { U, go, render, selectedMode } from './state.js';
import { badge, empty, fold, head, modText, raceTeams, teamTable, teamTag, avatar, modeSelect, nameOf, option, place, resultTable, sourceTag, speedText, tabs, trackName, voteBoard, who } from './parts.js';

const itemText = m => {
  const items = gameOf(m).items;
  if (!m.items.length) return 'Keine Items';
  if (m.items.length === items.length) return 'Alle Items erlaubt';
  const on = items.filter(i => m.items.includes(i.id)).map(i => i.name);
  const off = items.filter(i => !m.items.includes(i.id)).map(i => i.name);
  return off.length < on.length ? `Verboten: ${off.join(', ')}` : `Erlaubt: ${on.join(', ')}`;
};
export const rulesLine = m => `${speedText(m.speed, m) ? `${speedText(m.speed, m)}. ` : ''}${esc(itemText(m))}. ${m.tracks ? `${m.tracks.length} ausgewählte` : `Alle ${poolOf(m).length}`} Strecken.`;

// ---------- Teilnehmerauswahl ----------
const randomComs = n => { const hit = new Set(shuffle(comIds(), Math.random).slice(0, n)); return comIds().filter(id => hit.has(id)); };
const setup = key => {
  const m = selectedMode();
  U.setup ??= {};
  if (U.setup[key]?.modeId !== m.id) {
    const last = S.tournaments.filter(t => t.source === (key === 'sim' ? 'sim' : 'manual')).at(-1);
    const mods = U.setup[key]?.mods ?? { team: last?.mods?.team ?? RANDOM };
    U.setup[key] = { modeId: m.id, coms: comIds(), size: m.participants, races: m.races, count: 1, unit: 'tournament', tracks: null, mods };
  }
  return U.setup[key];
};

// ---------- Teams ----------
const modPicker = (key, drivers) => {
  const { mods } = setup(key);
  const chips = (kind, list) => `<div class="chips">${list.map(([id, label, off]) => `<button type="button" class="chip" aria-pressed="${mods[kind] === id}" data-act="set-mod" data-key="${key}" data-kind="${kind}" data-id="${id}"${off ? ' disabled' : ''}>${label}</button>`).join('')}</div>`;
  return `<div class="mod-picker"><h3>Teams</h3>${chips('team', [[RANDOM, 'Zufällig'], [0, 'Ohne'], ...TEAM_SIZES.map(n => [n, teamsFit(n, drivers) ? formatName(n, drivers) : `${n}er-Teams`, !teamsFit(n, drivers)])])}
    ${mods.team === RANDOM ? `<p class="muted">${key === 'play' || setup(key).unit === 'tournament' ? 'Die Teams werden einmal je Turnier ausgelost und bleiben dann zusammen.' : 'Die Teams werden für jedes Rennen neu ausgelost.'}</p>` : ''}</div>`;
};
act('set-mod', el => { const { key, kind, id } = el.dataset; setup(key).mods = { ...setup(key).mods, [kind]: kind === 'team' && id !== RANDOM ? Number(id) : id }; render(); });

const comChips = sel => comIds().map(id => `<button type="button" class="chip" aria-pressed="${sel.includes(id)}" data-act="toggle-com" data-id="${id}">${avatar(player(id), 28)}${esc(nameOf(id))}</button>`).join('');
/** key: 'field' (Gegner des ersten Rennens), 'sim' (beliebig viele) oder 'swap' (Dialog im laufenden Turnier) */
const comPicker = (key, sel, max) => `<fieldset class="com-picker" data-key="${key}"><legend>${key === 'sim' ? 'Wer fährt mit?' : 'Deine Gegner'} <small>${sel.length} von ${max}</small></legend><div class="picker-tools"><button type="button" class="link" data-act="random-coms">${key === 'sim' ? randomCount() : max} zufällige</button>${key !== 'sim' || sel.length ? '<button type="button" class="link" data-act="no-coms">Alle abwählen</button>' : ''}${key === 'sim' ? '<button type="button" class="link" data-act="all-coms">Alle auswählen</button>' : ''}</div><div class="chips">${comChips(sel)}</div></fieldset>`;
const randomCount = () => Math.max(2, Math.min(12, setup('sim').size || 12));
const maxOpponents = m => m.participants - 1;

const picked = el => {
  const { key } = el.closest('.com-picker').dataset;
  return key === 'swap'
    ? { get: () => U.swap.coms, set: v => { U.swap.coms = v; drawSwap(); }, max: 11 }
    : key === 'field'
      ? { get: () => U.field.coms, set: v => { U.field.coms = v; render(); }, max: maxOpponents(mode(tournament(U.field.id).modeId)) }
      : { get: () => setup(key).coms, set: v => { setup(key).coms = v; render(); }, random: randomCount(), max: comIds().length };
};
act('toggle-com', el => {
  const p = picked(el), sel = p.get(), { id } = el.dataset;
  if (!sel.includes(id) && sel.length >= p.max) return toast(`Mehr als ${p.max} Gegner passen nicht ins Rennen. Nimm zuerst jemanden heraus.`, true);
  p.set(sel.includes(id) ? sel.filter(x => x !== id) : comIds().filter(x => sel.includes(x) || x === id));
});
act('no-coms', el => picked(el).set([]));
act('all-coms', el => picked(el).set(comIds()));
act('random-coms', el => { const p = picked(el); p.set(randomComs(p.random ?? p.max)); });

export function playPage() {
  const tab = U.tab.play ?? 'turnier';
  return head('Spielen', modeSelect(), rulesLine(selectedMode())) + tabs('play', [['turnier', 'Selbst fahren'], ['simulation', 'COMs simulieren']], tab) + (tab === 'turnier' ? setupPage() : simPage());
}

function setupPage() {
  const running = activeTournament();
  if (running) {
    const done = racesOf(running.id).length;
    return `<section class="panel lead"><h2>${esc(running.name)} läuft noch</h2><p>${esc(mode(running.modeId).name)}, ${done} von ${running.races} Rennen gefahren. Starte danach ein neues.</p><a class="btn primary" href="#/turnier/${running.id}">Turnier fortsetzen</a></section>`;
  }
  return `<section class="panel setup">${modPicker('play', selectedMode().participants)}
    <label class="field narrow"><span>Anzahl Rennen</span><input type="number" min="1" max="96" value="${setup('play').races}" data-change="set-races"></label>
    <button class="btn primary big" data-act="start">Turnier starten</button><p class="muted">Die Strecke des ersten Rennens wird gelost. Deine Gegner wählst du, sobald das Spiel sie dir zeigt.</p></section>`;
}
act('set-races', el => { setup('play').races = Number(el.value); });
act('start', async () => {
  const s = setup('play');
  const t = await store.createTournament({ modeId: s.modeId, races: s.races, mods: s.mods });
  U.setup.play = null;
  go(`#/turnier/${t.id}`);
});

// ---------- Gegner im laufenden Turnier ändern ----------
act('swap', el => {
  const t = tournament(el.dataset.id);
  U.swap = { id: t.id, coms: t.participants.filter(p => comIds().includes(p)) };
  dialog('<h2>Gegner ändern</h2><p>Wähle die Figuren, die du im Spiel siehst. Die Änderung gilt ab dem nächsten Ergebnis, gefahrene Rennen bleiben unverändert.</p><div class="swap"></div><div class="actions"><button class="btn primary" data-act="swap-save"></button><button class="btn" data-act="close">Abbrechen</button></div>', 'large');
  drawSwap();
});
function drawSwap() {
  const { id, coms } = U.swap, t = tournament(id), need = t.pending.drawn !== null ? t.participants.length - 1 : null;
  $('dialog .swap').innerHTML = comPicker('swap', coms, need ?? 11);
  const btn = $('dialog [data-act="swap-save"]');
  btn.disabled = need ? coms.length !== need : !coms.length;
  btn.textContent = need && coms.length !== need ? `Wähle genau ${need} Gegner` : `Mit diesen ${coms.length} Gegnern weiterfahren`;
}
act('swap-save', async () => {
  await store.setOpponents(U.swap.id, U.swap.coms);
  U.entry = null;
  closeDialog();
  render();
});

// ---------- Geschwindigkeit und Teams im laufenden Turnier ----------
function modStrip(t) {
  const { speed, teams } = t.pending;
  if (!speed) return '';
  const random = t.mods?.team === RANDOM, open = !fieldKnown(t), first = !racesOf(t.id).length;
  return `<section class="mods"><div class="mods-top"><p class="mods-title">${speedOf(speed).name}, ${open && t.mods.team ? (random ? 'Teams werden ausgelost' : `${t.mods.team}er-Teams`) : teams ? formatName(teams[0].length, t.participants.length) : 'jeder gegen jeden'}</p>${random && !open && first ? `<button class="link" data-act="reroll" data-id="${t.id}">Neu auslosen</button>` : ''}${teams && first ? `<button class="link" data-act="teams" data-id="${t.id}">Teams ändern</button>` : ''}</div>
    ${teams ? `<ul class="lineup" style="--n:${teams.length === 6 ? 3 : teams.length}">${teams.map((g, i) => `<li style="--team:${TEAMS[i].color}">${teamTag(i)}<span>${g.map(id => (id === ME ? `<b>${esc(nameOf(id))}</b>` : esc(nameOf(id)))).join(', ')}</span></li>`).join('')}</ul>` : ''}
    <p class="muted">Stell im Spiel ${speedOf(speed).name} ein${teams ? ' und fahrt ohne Teamwertung. Die Teampunkte zählt die Liga' : ''}.</p></section>`;
}
act('reroll', async el => { await store.rerollMods(el.dataset.id); render(); });
act('teams', el => {
  U.teamPick = { id: el.dataset.id, first: null };
  dialog('<h2>Teams ändern</h2><p>Tippe zwei Fahrer aus verschiedenen Teams an, um sie zu tauschen.</p><div class="team-edit"></div><div class="actions"><button class="btn primary" data-act="teams-done">Fertig</button></div>', 'large');
  drawTeams();
});
function drawTeams() {
  const { id, first } = U.teamPick;
  $('dialog .team-edit').innerHTML = tournament(id).pending.teams.map((g, i) => `<fieldset style="--team:${TEAMS[i].color}"><legend>${TEAMS[i].name}</legend><div class="chips">${g.map(p => `<button class="chip" aria-pressed="${p === first}" data-act="team-swap" data-id="${p}">${avatar(player(p), 28)}${esc(nameOf(p))}</button>`).join('')}</div></fieldset>`).join('');
}
act('team-swap', async el => {
  const u = U.teamPick, b = el.dataset.id, { teams } = tournament(u.id).pending;
  if (!u.first || u.first === b || teamIndex(teams, u.first) === teamIndex(teams, b)) u.first = u.first === b ? null : b;
  else {
    const a = u.first;
    u.first = null;
    await store.setTeams(u.id, teams.map(g => g.map(p => (p === a ? b : p === b ? a : p))));
  }
  drawTeams();
});
act('teams-done', () => { closeDialog(); render(); });

// ---------- Turnierablauf ----------
/** Vor dem ersten Rennen stehen die Gegner noch nicht fest. */
const fieldKnown = t => t.participants.length > 1;

export function tournamentPage(id) {
  const t = tournament(id);
  if (!t) return empty('Turnier nicht gefunden', 'Es wurde gelöscht oder gehört zu einer anderen Sicherung.', '<a class="btn" href="#/verlauf">Zum Rennverlauf</a>');
  const races = racesOf(id);
  const last = U.shown && races.find(r => r.id === U.shown);
  if (last) return resultView(t, races, last);
  if (t.status !== 'active') return summary(t, races);
  const no = races.length + 1;
  const { votes, drawn } = t.pending;
  const voted = votes.some(v => v.p === ME);
  const stage = !fieldKnown(t) ? fieldStage(t) : t.pending.trackId ? entryStage(t, no) : !voted ? voteStage(t, no) : drawn === null || U.spinning ? boardStage(t, no) : entryStage(t, no);
  return header(t, races, `Rennen ${no} von ${t.races}`) + `<div class="cols${races.length ? ' wide-left' : ''}"><div>${modStrip(t)}${stage}</div>${aside(t, races)}</div>`;
}

const header = (t, races, title) => `<header class="page-head race-head"><div><h1>${esc(title)}</h1><p>${esc(t.name)}, ${esc(mode(t.modeId).name)}. ${rulesLine(mode(t.modeId))}</p></div><div class="page-tools">${fieldKnown(t) ? `<button class="btn" data-act="swap" data-id="${t.id}">Gegner ändern</button>` : ''}<button class="btn" data-act="stop" data-id="${t.id}">Turnier beenden</button></div></header>
  <ol class="pips" aria-label="Meine Platzierungen">${Array.from({ length: t.races }, (_, i) => { const p = races[i]?.results.find(r => r.p === ME)?.pos; return `<li class="${p ? 'done' : i === races.length ? 'now' : ''}"${p ? ` title="Rennen ${i + 1}: Platz ${p}"` : ''}>${p ? `<a href="#/rennen/${races[i].id}">${p}</a>` : ''}</li>`; }).join('')}</ol>`;

function aside(t, races) {
  if (!races.length) return '';
  return `<aside class="panel">${races.length > 1 && sameTeams(races) ? `<h2>Teams gesamt</h2>${teamTable(teamStandings(races))}` : ''}<h2>Zwischenstand</h2><table class="data slim"><tbody>${standingsOf(races, S.league.history).map((r, i) => `<tr class="${r.id === ME ? 'mine' : ''}"><td>${i + 1}</td><td>${who(r.id, { size: 24 })}</td><td class="n"><b>${r.points}</b></td></tr>`).join('')}</tbody></table></aside>`;
}

function voteStage(t, no) {
  const pool = store.tournamentPool(t);
  const stats = playerStats(ME, S.races, S.league.history);
  const mine = [...stats.votes].filter(([id]) => pool.includes(id)).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id);
  const q = (U.trackQuery ?? '').toLowerCase();
  const g = gameOf(mode(t.modeId));
  const btn = id => `<button class="track-btn" data-act="vote" data-id="${t.id}" data-track="${id}">${trackName(id, false)}</button>`;
  const groups = g.cups.map(c => ({ c, list: g.tracks.filter(x => x.cupId === c.id && pool.includes(x.id) && (!q || `${x.full} ${c.name}`.toLowerCase().includes(q))) })).filter(x => x.list.length);
  return `<section class="panel"><h2>Welche Strecke schlägst du für Rennen ${no} vor?</h2><p class="muted">Die ${t.participants.length - 1} COMs haben schon gewählt. Ihre Stimmen siehst du, sobald deine abgegeben ist.</p>
    <div class="search"><input id="track-q" type="search" placeholder="Strecke oder Cup suchen" aria-label="Strecke oder Cup suchen" value="${esc(U.trackQuery ?? '')}" data-input="track-q"><button class="btn" data-act="vote-random" data-id="${t.id}">Zufällige Strecke</button></div>
    ${mine.length && !q ? `<h3>Oft von dir gewählt</h3><div class="track-grid">${mine.map(btn).join('')}</div>` : ''}
    ${groups.map(({ c, list }) => `<h3>${esc(c.name)}</h3><div class="track-grid">${list.map(x => btn(x.id)).join('')}</div>`).join('') || '<p class="muted">Keine Strecke passt zu dieser Suche.</p>'}</section>`;
}
act('track-q', el => { U.trackQuery = el.value; render(); });
const castVote = async (id, trackId) => { await store.vote(id, trackId); U.trackQuery = ''; render(); scrollTo(0, 0); };
act('vote', el => castVote(el.dataset.id, el.dataset.track));
act('vote-random', el => { const pool = store.tournamentPool(tournament(el.dataset.id)); return castVote(el.dataset.id, pool[Math.floor(Math.random() * pool.length)]); });

const chances = votes => `<table class="data slim chances"><thead><tr><th>Strecke</th><th class="n">Stimmen</th><th class="n">Chance</th></tr></thead><tbody>${tally(votes).map(x => `<tr><td>${trackName(x.trackId, false)}</td><td class="n">${x.count}</td><td class="n"><span class="chance"><i style="width:${x.chance * 100}%"></i></span>${pct(x.chance)}</td></tr>`).join('')}</tbody></table>`;

function boardStage(t, no) {
  const { votes } = t.pending;
  return `<section class="panel"><div class="split"><h2>${votes.length} Stimmen für Rennen ${no}</h2><button class="btn primary big" data-act="draw" data-id="${t.id}"${U.spinning ? ' disabled' : ''}>Strecke auslosen</button></div>${voteBoard(votes)}${fold('chances', 'Auswahlchancen', chances(votes))}</section>`;
}

act('draw', async (el) => {
  U.spinning = true;
  try {
    const t = await store.draw(el.dataset.id);
    el.disabled = true;
    $('.tickets')?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    await spin($$('.ticket'), t.pending.drawn);
  } finally { U.spinning = false; }
  render();
  scrollTo(0, 0);
});

/** Lauflicht über die abgegebenen Stimmen; das Ziel steht vorher fest. */
async function spin(tickets, target) {
  const steps = tickets.length * (tickets.length > 6 ? 2 : 4) + target;
  if (!reducedMotion()) {
    for (let i = 0; i <= steps; i++) {
      tickets.forEach((x, k) => x.classList.toggle('lit', k === i % tickets.length));
      const left = steps - i;
      await wait(left > 12 ? 55 : 55 + (12 - left) ** 2 * 3.2);
    }
  }
  tickets.forEach((x, k) => { x.classList.remove('lit'); x.classList.toggle('won', k === target); x.classList.toggle('lost', k !== target); });
  await wait(reducedMotion() ? 600 : 1300);
}

/** Erstes Rennen: Die Strecke ist gelost, die Gegner werden aus dem Spiel übernommen. */
function fieldStage(t) {
  if (U.field?.id !== t.id) U.field = { id: t.id, coms: [] };
  const { coms } = U.field, max = maxOpponents(mode(t.modeId));
  return `${chosen(t, 1)}<section class="panel"><h2>Gegen wen fährst du?</h2><p class="muted">Starte das Rennen auf der Switch und tippe die COMs an, die mitfahren.</p>${comPicker('field', coms, max)}
    <div class="actions"><button class="btn primary big" data-act="field-save" data-id="${t.id}"${coms.length ? '' : ' disabled'}>${coms.length ? `Mit ${coms.length === 1 ? 'diesem Gegner' : `diesen ${coms.length} Gegnern`} fahren` : 'Wähle deine Gegner'}</button></div></section>`;
}
act('field-save', async el => { await store.setField(el.dataset.id, U.field.coms); U.field = null; render(); scrollTo(0, 0); });

function chosen(t, no) {
  const v = t.pending.trackId ? null : t.pending.votes[t.pending.drawn], id = v?.trackId ?? t.pending.trackId;
  const c = cupOf(id), tr = track(id);
  return `<section class="chosen" style="--cup:${c.color}"><div><p>Rennen ${no} fahrt ihr auf</p><h2>${tr.origin ? `<small>${tr.origin}</small> ` : ''}${esc(tr.name)}</h2><p>${esc(c.name)}, ${v ? `vorgeschlagen von ${esc(v.p === ME ? 'dir' : nameOf(v.p))}` : 'zufällig ausgelost'}</p></div></section>`;
}

// ---------- Ergebniseingabe ----------
function entryStage(t, no) {
  return `${chosen(t, no)}
    <section class="panel"><h2>Ergebnis eintragen</h2>${entry(t.id, t.participants, t.aliases, null, t.pending.teams)}<div class="actions"><button class="btn primary big" data-act="submit" data-id="${t.id}"${ready(t.id) ? '' : ' disabled'}>Ergebnis speichern</button></div>
    ${t.pending.trackId ? '' : `<details><summary>Alle Stimmen dieses Rennens</summary>${voteBoard(t.pending.votes, t.pending.drawn)}</details>`}</section>`;
}

/** Zielreihenfolge: antippen, ziehen oder Platz wählen. Doppelte Plätze sind dadurch unmöglich. */
export function entry(key, ids, aliases = {}, initial = null, teams = null) {
  if (U.entry?.key === key) U.entry.teams = teams;
  else U.entry = { teams, key, ids, aliases, order: initial ? [...initial] : [] };
  return `<div class="entry">${entryInner()}</div>`;
}
const ready = key => U.entry?.key === key && U.entry.order.length === U.entry.ids.length;
export const entryOrder = key => (ready(key) ? U.entry.order : []);
export const clearEntry = () => { U.entry = null; };
function entryInner() {
  const { ids, order, aliases, teams } = U.entry;
  const rest = ids.filter(id => !order.includes(id));
  const sub = id => (aliases[id] ? `als ${aliases[id]}` : '');
  return `${rest.length ? `<p class="hint">Tippe die Fahrer in der Reihenfolge an, in der sie ins Ziel kamen. Nächster Platz: <b>${order.length + 1}</b></p><div class="chips entry-pool">${rest.map(id => `<button class="chip${id === ME ? ' me' : ''}" data-act="entry-add" data-id="${id}">${avatar(player(id), 30)}<span>${esc(nameOf(id))}${sub(id) ? `<small>${esc(sub(id))}</small>` : ''}${teams ? teamTag(teamIndex(teams, id)) : ''}</span></button>`).join('')}</div>` : '<p class="hint">Alle Plätze sind vergeben. Ziehe eine Zeile oder ändere ihren Platz, falls etwas nicht stimmt.</p>'}
    <ol class="entry-list">${order.map((id, i) => `<li data-pid="${id}" class="${id === ME ? 'mine' : ''}"><span class="grip" aria-hidden="true"></span><select aria-label="Platz von ${esc(nameOf(id))}" data-change="entry-move" data-id="${id}">${order.map((_, k) => option(k, `${k + 1}.`, i)).join('')}</select>${who(id, { size: 30, link: false, sub: sub(id), team: teamIndex(teams, id) })}<button class="icon" data-act="entry-remove" data-id="${id}" aria-label="${esc(nameOf(id))} aus der Liste nehmen">×</button></li>`).join('')}</ol>${order.length ? '<button class="link" data-act="entry-clear">Eingabe leeren</button>' : ''}`;
}
function redrawEntry() {
  $('.entry').innerHTML = entryInner();
  const btn = $('[data-act="submit"], [data-act="edit-save"]');
  if (btn) btn.disabled = !ready(U.entry.key);
}
act('entry-add', el => {
  const e = U.entry;
  e.order.push(el.dataset.id);
  const rest = e.ids.filter(id => !e.order.includes(id));
  if (rest.length === 1) e.order.push(rest[0]);
  redrawEntry();
});
act('entry-remove', el => { U.entry.order = U.entry.order.filter(x => x !== el.dataset.id); redrawEntry(); });
act('entry-clear', () => { U.entry.order = []; redrawEntry(); });
const moveTo = (id, index) => { const o = U.entry.order; o.splice(o.indexOf(id), 1); o.splice(index, 0, id); redrawEntry(); };
act('entry-move', el => moveTo(el.dataset.id, Number(el.value)));

let drag = null;
document.addEventListener('pointerdown', ev => {
  const li = ev.target.closest('.entry-list li');
  if (!li || !(ev.target.closest('.grip') || (ev.pointerType === 'mouse' && !ev.target.closest('select,button')))) return;
  ev.preventDefault();
  drag = li.dataset.pid;
  li.classList.add('drag');
});
document.addEventListener('pointermove', ev => {
  if (!drag) return;
  const rows = $$('.entry-list li');
  let to = rows.findIndex(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.bottom; });
  if (to < 0) to = rows.length - 1;
  if (U.entry.order[to] !== drag) moveTo(drag, to);
  $(`.entry-list li[data-pid="${drag}"]`)?.classList.add('drag');
});
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { if (drag) { drag = null; $$('.drag').forEach(x => x.classList.remove('drag')); } });

act('submit', async el => {
  const r = await store.submitResult(el.dataset.id, entryOrder(el.dataset.id));
  U.entry = null;
  U.shown = r.id;
  render();
  scrollTo(0, 0);
});

const teamLine = r => {
  const rows = teamResult(r), at = rows?.findIndex(x => x.ids.includes(ME));
  return rows ? `<p class="team-line">${teamTag(rows[at].index)} wird ${at ? `${at + 1}. von ${rows.length} Teams` : 'Teamsieger'}</p>` : '';
};
function resultView(t, races, r) {
  const mine = r.results.find(x => x.p === ME);
  const rows = standingsOf(races, S.league.history), at = rows.findIndex(x => x.id === ME);
  const done = t.status !== 'active';
  return `${header(t, races, `Rennen ${r.no}: Ergebnis`).replace(/<div class="page-tools">.*?<\/div>/s, '')}
    <section class="podium-line"><div class="big-place p${mine.pos}">${mine.pos}.</div><div><p>${trackName(r.trackId)}</p><p class="mmr-move"><b>${mine.pts}</b> Punkte</p><p class="muted">${races.length > 1 ? `Nach ${races.length} Rennen bist du ${at + 1}. mit ${rows[at].points} Punkten.` : ''}${done ? '' : ' MMR gibt es nach dem Turnier.'}</p>${teamLine(r)}</div><button class="btn primary big" data-act="next">${done ? 'Endstand und MMR ansehen' : `Weiter zu Rennen ${races.length + 1}`}</button></section>
    <div class="cols wide-left"><section class="panel">${resultTable(r, { plain: true, aliases: t.aliases })}</section><div>${raceTeams(r)}${aside(t, races)}</div></div>`;
}
act('next', () => { U.shown = null; U.animate = true; render(); scrollTo(0, 0); });

act('stop', async el => {
  const n = racesOf(el.dataset.id).length;
  const ok = await confirmDialog('Turnier beenden?', n ? `Die ${n} gefahrenen Rennen bleiben gewertet und das Turnier wird mit diesem Stand abgeschlossen.` : 'Es wurde noch kein Rennen gefahren. Das Turnier wird verworfen.', 'Turnier beenden');
  if (!ok) return;
  const t = await store.stopTournament(el.dataset.id);
  U.entry = null;
  U.animate = !!t;
  if (t) render(); else go('#/spielen');
});

// ---------- Turnierübersicht ----------
export function finalTable(rows) {
  return `<div class="scroll"><table class="data"><thead><tr><th></th><th>Fahrer</th><th class="n">Punkte</th><th class="n">Ø Platz</th><th class="n opt">Siege</th><th class="n opt">Top 3</th><th class="n">MMR</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.id === ME ? 'mine' : ''}"><td>${place(i + 1)}</td><td>${who(r.id)}</td><td class="n"><b>${r.points}</b></td><td class="n">${dec(r.avg)}</td><td class="n opt">${r.wins}</td><td class="n opt">${r.podiums}</td><td class="n">${num(r.after)} ${delta(r.delta)}</td></tr>`).join('')}</tbody></table></div>`;
}
/** Meine MMR aus dem ganzen Turnier. */
function myMmr(rows, races) {
  const at = rows.findIndex(r => r.id === ME);
  if (at < 0) return '';
  const me = rows[at], mine = races.map(r => S.league.history.get(r.id).get(ME)).filter(Boolean);
  const from = S.league.steps[mine[0].rankBefore], to = S.league.steps[mine.at(-1).rankAfter], a = Math.round(me.before), b = Math.round(me.after);
  return `<section class="podium-line"><div class="big-place p${at + 1}">${at + 1}.</div><div><p>${me.points} Punkte aus ${me.races} Rennen</p><p class="mmr-move"><b data-from="${a}" data-to="${b}">${num(b)}</b> MMR ${delta(b - a)}</p><p class="muted">${from === to ? `Du bleibst ${esc(to.label)}.` : `${to.index > from.index ? 'Aufstieg' : 'Abstieg'} von ${esc(from.label)} zu ${esc(to.label)}.`}</p></div>${badge(to, 64)}</section>`;
}
const podium = rows => `<div class="podium">${[1, 0, 2].filter(i => rows[i]).map(i => `<div class="step s${i + 1}">${avatar(player(rows[i].id), i ? 52 : 68)}<strong>${esc(nameOf(rows[i].id))}</strong><span>${rows[i].points} Punkte</span><b>${i + 1}</b></div>`).join('')}</div>`;

function summary(t, races) {
  if (!races.length) return empty('Dieses Turnier hat keine Rennen mehr', 'Alle Rennen wurden gelöscht.', `<button class="btn danger" data-act="del-tournament" data-id="${t.id}">Turnier löschen</button>`);
  const rows = standingsOf(races, S.league.history);
  const byGain = [...rows].sort((a, b) => b.delta - a.delta);
  const perf = races.flatMap(r => [...S.league.history.get(r.id).values()].map(h => ({ ...h, r }))).sort((a, b) => b.residual - a.residual);
  const line = (label, h) => `<li><span>${label}</span>${who(h.id, { size: 26 })}<small>Platz ${h.pos} auf ${esc(track(h.r.trackId).full)}, erwartet ${dec(h.expected)}</small></li>`;
  return `${head(t.name, `<button class="btn" data-act="csv-tournament" data-id="${t.id}">Als CSV sichern</button><button class="btn" data-act="rename-tournament" data-id="${t.id}">Umbenennen</button><button class="btn" data-act="del-tournament" data-id="${t.id}">Löschen</button>`, `${esc(mode(t.modeId).name)}, ${races.length} Rennen${t.stopped ? ' (vorzeitig beendet)' : ''}, ${dateTime(t.finishedAt ?? t.createdAt)} ${sourceTag(t.source)}`)}
    ${myMmr(rows, races)}${podium(rows)}${sameTeams(races) ? `<section class="panel"><h2>Teamwertung</h2>${teamTable(teamStandings(races))}</section>` : ''}<div class="cols wide-left"><section class="panel"><h2>Endstand</h2>${finalTable(rows)}</section><aside class="panel"><h2>Höhepunkte</h2><ul class="facts">
      <li><span>Größter MMR-Gewinn</span>${who(byGain[0].id, { size: 26 })}<small>${signed(byGain[0].delta)} MMR</small></li><li><span>Größter MMR-Verlust</span>${who(byGain.at(-1).id, { size: 26 })}<small>${signed(byGain.at(-1).delta)} MMR</small></li>
      ${line('Beste Einzelleistung', perf[0])}${line('Schwächste Einzelleistung', perf.at(-1))}</ul></aside></div>
    <section class="panel"><h2>Rennen</h2><div class="scroll"><table class="data grid-table"><thead><tr><th>Rennen</th><th>Strecke</th>${rows.map(r => `<th title="${esc(nameOf(r.id))}">${avatar(player(r.id), 24)}</th>`).join('')}</tr></thead><tbody>${races.map((r, i) => `<tr><td><a href="#/rennen/${r.id}">${i + 1}</a></td><td>${trackName(r.trackId)}<small>${modText(r)}</small></td>${rows.map(x => { const p = r.results.find(y => y.p === x.id)?.pos; return `<td class="${p <= 3 ? `pos p${p}` : ''}">${p ?? ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>
    ${t.source === 'manual' && !activeTournament() ? '<div class="actions"><a class="btn primary big" href="#/spielen">Nächstes Turnier starten</a></div>' : ''}`;
}
act('csv-tournament', el => {
  const t = tournament(el.dataset.id);
  csv(t.name, [['Platz', 'Fahrer', 'Punkte', 'Ø Platz', 'Siege', 'Top 3', 'MMR nachher', 'MMR-Änderung'], ...standingsOf(racesOf(t.id), S.league.history).map((r, i) => [i + 1, nameOf(r.id), r.points, r.avg, r.wins, r.podiums, r.after, r.delta])]);
});
act('rename-tournament', el => {
  const t = tournament(el.dataset.id);
  dialog(`<form data-submit="rename-save" data-id="${t.id}"><h2>Turnier umbenennen</h2><label class="field"><span>Name</span><input name="name" maxlength="40" required value="${esc(t.name)}"></label><div class="actions"><button class="btn primary">Namen speichern</button><button type="button" class="btn" data-act="close">Abbrechen</button></div></form>`, 'small');
});
act('rename-save', async f => { await store.renameTournament(f.dataset.id, f.name.value.trim()); closeDialog(); render(); });
act('del-tournament', async el => {
  const id = el.dataset.id;
  if (!(await confirmDialog('Turnier löschen?', `Alle ${racesOf(id).length} Rennen verschwinden und die MMR der ganzen Liga wird ohne sie neu berechnet.`, 'Turnier löschen'))) return;
  await store.deleteTournament(id);
  toast('Turnier gelöscht, MMR neu berechnet.');
  go('#/verlauf');
});

// ---------- Simulation ----------
const COUNTS = [1, 5, 12, 50, 100];
function simPage() {
  const m = selectedMode(), s = setup('sim');
  const pool = poolOf(m), tracks = s.tracks ?? pool;
  const total = s.count * (s.unit === 'tournament' ? m.races : 1);
  const drivers = Math.min(s.size, s.coms.length);
  return `<section class="panel setup"><div class="seg" role="group" aria-label="Art der Simulation"><button aria-pressed="${s.unit === 'tournament'}" data-act="sim-unit" data-id="tournament">Ganze Turniere</button><button aria-pressed="${s.unit === 'race'}" data-act="sim-unit" data-id="race">Einzelrennen</button></div>
    <h3>Anzahl</h3><div class="chips">${COUNTS.map(n => `<button class="chip" aria-pressed="${s.count === n}" data-act="sim-count" data-n="${n}">${n}</button>`).join('')}<label class="own-count"><span>Eigene</span><input type="number" min="1" max="5000" value="${s.count}" data-change="sim-custom"></label></div>
    ${modPicker('sim', drivers)}
    <h3>Fahrer</h3><p class="muted">${s.coms.length > s.size ? `Aus ${s.coms.length} COMs treten je ${s.unit === 'tournament' ? 'Turnier' : 'Rennen'} ${s.size} an, zufällig gelost und gleich oft.${s.unit === 'race' ? ' Für eine gemeinsame Wertung mit festem Feld nimm „Ganze Turniere“.' : ''}` : `Es fahren immer dieselben ${s.coms.length} COMs.`}</p>
    ${fold('sim', 'Fahrer und Strecken anpassen', `<div class="row"><label class="field"><span>Fahrer pro Rennen</span><input type="number" min="2" max="12" value="${s.size}" data-change="sim-size"></label><div class="field"><span>Strecken</span><button class="btn" data-act="sim-tracks">${tracks.length === pool.length ? `Alle ${pool.length} Strecken` : `${tracks.length} von ${pool.length} Strecken`}</button></div></div>${comPicker('sim', s.coms, comIds().length)}`)}
    <button class="btn primary big" data-act="simulate"${s.coms.length > 1 ? '' : ' disabled'}>${num(total)} Rennen simulieren</button><a class="link" href="#/verlauf/simulationen">Bisherige Simulationen ansehen</a></section>`;
}
act('sim-unit', el => { const s = setup('sim'); s.unit = el.dataset.id; if (s.unit === 'tournament' && s.count === 12) s.count = 1; if (s.unit === 'race' && s.count === 1) s.count = 12; render(); });
act('sim-count', el => { setup('sim').count = Number(el.dataset.n); render(); });
act('sim-custom', el => { setup('sim').count = Math.floor(Number(el.value)); render(); });
act('sim-size', el => { setup('sim').size = Math.floor(Number(el.value)); render(); });
act('simulate', async el => {
  const s = setup('sim');
  el.textContent = 'Simulation läuft …';
  await wait(30);
  try {
    const batch = await store.simulate({ modeId: s.modeId, coms: s.coms, size: s.size, count: s.count, unit: s.unit, tracks: s.tracks ?? poolOf(mode(s.modeId)), mods: s.mods });
    go(`#/simulation/${batch}`);
  } catch (e) { render(); throw e; }
});
act('sim-tracks', () => {
  const s = setup('sim');
  trackPicker({ title: 'Strecken für die Simulation', mode: selectedMode(), selected: s.tracks ?? poolOf(selectedMode()), allowed: poolOf(selectedMode()), onSave: list => { s.tracks = list; render(); } });
});

/** Dialog zur Streckenauswahl; `exact` erzwingt eine feste Anzahl. */
export function trackPicker({ title, text = '', mode: m, selected, allowed, exact = null, onSave }) {
  const g = gameOf(m), ok = new Set(allowed ?? g.tracks.map(t => t.id)), sel = new Set(selected);
  const d = dialog(`<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class="picker">${g.cups.map(c => { const list = g.tracks.filter(t => t.cupId === c.id && ok.has(t.id)); return list.length ? `<fieldset><legend><button type="button" class="link" data-cup="${c.id}">${esc(c.name)}</button></legend>${list.map(t => `<label class="check"><input type="checkbox" value="${t.id}"${sel.has(t.id) ? ' checked' : ''}>${esc(t.full)}</label>`).join('')}</fieldset>` : ''; }).join('')}</div><div class="actions"><button class="btn primary" data-ok></button>${exact ? '' : '<button class="btn" data-all></button>'}<button class="btn" data-act="close">Abbrechen</button></div>`, 'large');
  const boxes = () => $$('input', d);
  const chosen = () => boxes().filter(b => b.checked);
  const draw = () => {
    const n = chosen().length;
    $('[data-ok]', d).textContent = exact ? `${n} von ${exact} gewählt, speichern` : `${n} Strecken übernehmen`;
    $('[data-ok]', d).disabled = exact ? n !== exact : !n;
    if (!exact) $('[data-all]', d).textContent = n === boxes().length ? 'Alle abwählen' : 'Alle auswählen';
  };
  d.addEventListener('change', draw);
  d.addEventListener('click', e => {
    const cup = e.target.dataset.cup;
    if (cup && !exact) { const list = boxes().filter(b => b.value.startsWith(`${cup}-`)); const on = list.some(b => !b.checked); list.forEach(b => { b.checked = on; }); draw(); }
    if (e.target.matches('[data-all]')) { const on = chosen().length !== boxes().length; boxes().forEach(b => { b.checked = on; }); draw(); }
    if (e.target.matches('[data-ok]')) Promise.resolve(onSave(chosen().map(b => b.value))).then(closeDialog, err => toast(err.message, true));
  });
  draw();
}

export function simulationPage(batch) {
  const races = S.races.filter(r => r.batch === batch);
  if (!races.length) return empty('Simulation nicht gefunden', 'Ihre Rennen wurden gelöscht.', '<a class="btn" href="#/spielen">Neue Simulation</a>');
  const rows = standingsOf(races, S.league.history);
  const tours = S.tournaments.filter(t => t.batch === batch);
  const limit = U.limit;
  return `${head(`${num(races.length)} Rennen simuliert`, `<button class="btn primary" data-act="sim-again">Weitere Simulation</button><button class="btn" data-act="del-sim" data-id="${batch}">Zurücksetzen</button>`, `${esc(mode(races[0].modeId).name)}, ${dateTime(races[0].ts)} ${sourceTag('sim')}`)}
    ${podium(rows)}<section class="panel"><h2>Gesamtwertung nach Punkten</h2>${finalTable(rows)}</section>
    ${tours.length ? `<section class="panel"><h2>${tours.length === 1 ? 'Turnier' : `${tours.length} Turniere`}</h2>${tournamentList(tours.slice(0, 50))}${tours.length > 50 ? '<p class="muted">Die übrigen stehen im Turnierarchiv.</p>' : ''}</section>` : ''}
    <section class="panel"><h2>Rennen</h2>${races.slice(0, limit).map((r, i) => `<details class="race-detail"${races.length === 1 ? ' open' : ''}><summary><span class="race-no">${i + 1}</span><span>${trackName(r.trackId, false)}<small> ${modText(r)}</small></span><span class="race-win">${who(r.results[0].p, { size: 24, link: false })}</span></summary>${r.teams ? teamTable(teamResult(r)) : ''}${resultTable(r)}<a class="link" href="#/rennen/${r.id}">Rennen mit Abstimmung öffnen</a></details>`).join('')}${races.length > limit ? '<button class="btn" data-act="more">Mehr Rennen zeigen</button>' : ''}</section>`;
}
act('del-sim', async el => {
  const n = S.races.filter(r => r.batch === el.dataset.id).length;
  if (!(await confirmDialog('Simulation zurücksetzen?', `${n === 1 ? 'Das simulierte Rennen verschwindet' : `Alle ${num(n)} simulierten Rennen verschwinden`} und die MMR wird ohne sie neu berechnet.`, 'Zurücksetzen'))) return;
  await store.deleteSimulation(el.dataset.id);
  toast('Simulation zurückgesetzt, MMR neu berechnet.');
  go('#/spielen');
});
act('sim-again', () => { U.tab.play = 'simulation'; go('#/spielen'); });

export const tournamentList = list => `<ul class="race-list">${list.map(t => {
  const races = racesOf(t.id);
  if (!races.length) return '';
  const rows = standingsOf(races, S.league.history);
  const mine = rows.findIndex(r => r.id === ME) + 1;
  return `<li><a class="race-row" href="#/turnier/${t.id}"><span class="race-main"><strong>${esc(t.name)}</strong><small>${esc(mode(t.modeId).name)}, ${races.length} Rennen, ${dateTime(t.finishedAt ?? t.createdAt)}</small></span>${sourceTag(t.source)}<span class="race-win">${t.status === 'active' ? 'Läuft noch' : `${who(rows[0].id, { size: 24, link: false })} <small>${rows[0].points} P.</small>`}</span><span class="race-me">${mine ? `${place(mine)} ${t.status === 'active' ? '' : delta(rows[mine - 1].delta)}` : ''}</span></a></li>`;
}).join('')}</ul>`;
