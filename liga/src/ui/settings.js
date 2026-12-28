import * as store from '../store.js';
import { S, mode } from '../store.js';
import { DEFAULT_SETTINGS } from '../data/defaults.js';
import { SPEEDS } from '../core/mods.js';
import { gameOf, GAMES } from '../data/games.js';
import { $$, act, confirmDialog, download, esc, num, toast } from './dom.js';
import { U, go, render } from './state.js';
import { badge, empty, head, option, tabs } from './parts.js';
import { rulesLine, trackPicker } from './play.js';

const TABS = [['modi', 'Spielmodi'], ['regeln', 'Regeln'], ['daten', 'Daten']];
const RULES = [['mmr', 'MMR'], ['raenge', 'Ränge'], ['punkte', 'Punkte'], ['simulation', 'COMs']];
const MMR_FIELDS = [
  ['start', 'Startwert', 'Alle Fahrer beginnen hier.'], ['scale', 'Skala', 'MMR-Abstand, bei dem der Stärkere zehnmal so oft vorn liegt. Größer spreizt die Rangliste.'],
  ['kNew', 'Gewicht zu Beginn', 'Höchste Änderung im ersten Rennen.'], ['rdNew', 'Unsicherheit zu Beginn', 'Sinkt mit jedem Rennen.'], ['rdMin', 'Kleinste Unsicherheit', 'Je kleiner, desto träger wird die MMR erfahrener Fahrer.'],
  ['rdGames', 'Lernphase', 'Größer heißt: Die MMR bleibt länger beweglich.'], ['trendMin', 'Faktor bei Zufall', 'Gewicht, wenn gute und schlechte Rennen sich abwechseln.'], ['trendMax', 'Faktor bei Trend', 'Gewicht, wenn jemand anhaltend besser oder schlechter fährt als erwartet.'],
];
const mmrFields = (v, prefix = '') => `<div class="form-grid">${MMR_FIELDS.map(([k, label, text]) => `<label class="field"><span>${label}</span><input type="number" step="any" min="0" name="${prefix}${k}" value="${v[k] ?? ''}" required><small>${text}</small></label>`).join('')}</div>`;
const pointFields = p => `<div class="points">${p.map((x, i) => `<label class="field"><span>${i + 1}. Platz</span><input type="number" min="0" step="1" name="p${i}" value="${x}" required></label>`).join('')}</div>`;
const readPoints = f => Array.from({ length: 12 }, (_, i) => Number(f.elements[`p${i}`].value));
const readMmr = f => Object.fromEntries(MMR_FIELDS.map(([k]) => [k, Number(f.elements[k].value)]));

export function settingsPage() {
  const tab = U.tab.settings ?? 'modi';
  const body = { modi: modes, regeln: rules, daten: dataTab }[tab]();
  return `${head('Einstellungen')}${tabs('settings', TABS, tab)}${body}`;
}

function rules() {
  const sub = U.tab.rules ?? 'mmr';
  return `<div class="chips">${RULES.map(([id, label]) => `<button class="chip" aria-pressed="${id === sub}" data-act="tab" data-key="rules" data-id="${id}">${label}</button>`).join('')}</div>${{ mmr: mmrTab, raenge: ranksTab, punkte: pointsTab, simulation: simTab }[sub]()}`;
}

function modes() {
  const card = m => `<section class="panel"><div class="split"><h2>${esc(m.name)}</h2><div>${m.archived ? (SPEEDS.every(s => s.id !== m.speed) ? '' : `<button class="btn" data-act="mode-restore" data-id="${m.id}">Wiederherstellen</button>`) : `<a class="btn" href="#/modus/${m.id}">Bearbeiten</a>`}</div></div><p class="muted">${rulesLine(m)}</p></section>`;
  const old = S.modes.filter(m => m.archived);
  return `<div class="actions top"><a class="btn primary" href="#/modus/neu">Eigenen Modus erstellen</a></div><div class="cols even">${store.activeModes().map(card).join('')}</div>${old.length ? `<h2>Archivierte Modi</h2><div class="cols even">${old.map(card).join('')}</div>` : ''}`;
}
act('mode-restore', async el => { await store.restoreMode(el.dataset.id); render(); });

export function modePage(id) {
  if (id === 'neu') { if (!U.draft || !U.draft.isNew) U.draft = { ...store.newMode(), isNew: true }; } else if (!U.draft || U.draft.id !== id) { if (!mode(id)) return empty('Spielmodus nicht gefunden', 'Er wurde gelöscht.', '<a class="btn" href="#/einstellungen">Zu den Einstellungen</a>'); U.draft = structuredClone(mode(id)); }
  const m = U.draft, g = gameOf(m);
  return `${head(m.isNew ? 'Neuer Spielmodus' : m.name)}<form data-submit="mode-save" class="mode-form">
  <section class="panel"><div class="form-grid"><label class="field"><span>Name</span><input name="name" maxlength="40" required value="${esc(m.name)}"></label><label class="field"><span>Beschreibung</span><input name="desc" maxlength="140" value="${esc(m.desc)}"></label><label class="field"><span>Geschwindigkeit</span><select name="speed">${SPEEDS.map(x => option(x.id, x.name, m.speed)).join('')}</select></label><label class="field"><span>Rennen pro Turnier</span><input type="number" name="races" min="1" max="96" value="${m.races}" required></label><label class="field"><span>Höchstzahl Teilnehmer</span><input type="number" name="participants" min="2" max="12" value="${m.participants}" required></label>${Object.keys(GAMES).length > 1 ? `<label class="field"><span>Spiel</span><select name="gameId">${Object.values(GAMES).map(x => option(x.id, x.name, m.gameId)).join('')}</select></label>` : ''}</div></section>
  <section class="panel"><div class="split"><h2>Erlaubte Items</h2><div class="row"><button type="button" class="link" data-act="items-all">Alle</button><button type="button" class="link" data-act="items-none">Keine</button></div></div><p class="muted">Nicht angehakte Items sind verboten. Stelle im Spiel unter „Items“ dieselbe Auswahl ein.</p><div class="checks">${g.items.map(i => `<label class="check"><input type="checkbox" name="item" value="${i.id}"${m.items.includes(i.id) ? ' checked' : ''}>${esc(i.name)}</label>`).join('')}</div></section>
  <section class="panel"><h2>Streckenpool</h2><button type="button" class="btn" data-act="mode-tracks">${m.tracks ? `${m.tracks.length} von ${g.tracks.length} Strecken` : `Alle ${g.tracks.length} Strecken`}</button></section>
  <section class="panel"><h2>Turnierpunkte</h2>${pointFields(m.points)}</section>
  <section class="panel"><h2>MMR-Regeln</h2><label class="check"><input type="checkbox" name="own"${m.mmr ? ' checked' : ''} data-change="mode-own">Eigene Regeln für diesen Modus</label><div${m.mmr ? '' : ' hidden'} id="own-rules">${mmrFields({ ...S.settings.mmr, ...m.mmr })}</div><p class="muted">Geänderte Regeln gelten rückwirkend: Die Rangliste dieses Modus wird aus allen Rennen neu berechnet.</p></section>
  <div class="actions"><button class="btn primary big">Spielmodus speichern</button><a class="btn" href="#/einstellungen" data-act="mode-cancel">Abbrechen</a>${m.isNew ? '' : `<button type="button" class="btn danger" data-act="mode-remove" data-id="${m.id}">${m.builtin || S.races.some(r => r.modeId === m.id) ? 'Archivieren' : 'Löschen'}</button>`}</div></form>`;
}
act('items-all', () => $$('[name=item]').forEach(b => { b.checked = true; }));
act('items-none', () => $$('[name=item]').forEach(b => { b.checked = false; }));
act('mode-own', el => { document.getElementById('own-rules').hidden = !el.checked; });
act('mode-tracks', el => trackPicker({ title: 'Streckenpool', mode: U.draft, selected: U.draft.tracks ?? gameOf(U.draft).tracks.map(t => t.id), onSave: list => {
  const total = gameOf(U.draft).tracks.length;
  U.draft.tracks = list.length === total ? null : list;
  el.textContent = list.length === total ? `Alle ${total} Strecken` : `${list.length} von ${total} Strecken`;
} }));
act('mode-cancel', () => { U.draft = null; go('#/einstellungen'); });
act('mode-save', async f => {
  const e = f.elements;
  const { isNew, ...m } = U.draft;
  await store.saveMode({ ...m, name: e.name.value.trim(), desc: e.desc.value.trim(), races: Math.floor(Number(e.races.value)), participants: Math.floor(Number(e.participants.value)), items: $$('[name=item]:checked', f).map(b => b.value), points: readPoints(f), speed: e.speed.value, mmr: e.own.checked ? readMmr(f) : null, gameId: e.gameId?.value ?? m.gameId });
  U.draft = null;
  U.setup = null;
  toast('Spielmodus gespeichert.');
  U.tab.settings = 'modi';
  go('#/einstellungen');
});
act('mode-remove', async el => {
  const m = mode(el.dataset.id), keep = m.builtin || S.races.some(r => r.modeId === m.id);
  if (!(await confirmDialog(keep ? 'Spielmodus archivieren?' : 'Spielmodus löschen?', keep ? 'Rennen und Rangliste bleiben gespeichert. Du kannst den Modus jederzeit wiederherstellen.' : 'Der Modus hat noch keine Rennen und wird entfernt.', keep ? 'Archivieren' : 'Löschen'))) return;
  await store.removeMode(m.id);
  U.draft = null;
  go('#/einstellungen');
});

const save = (label = 'Speichern') => `<div class="actions"><button class="btn primary">${label}</button>`;
function mmrTab() {
  return `<form class="panel" data-submit="mmr-save"><h2>MMR-Regeln für alle Modi</h2><p class="muted">Änderungen gelten rückwirkend. Alle ${num(S.races.length)} Rennen werden mit den neuen Regeln neu bewertet, die Ergebnisse selbst bleiben unverändert.</p>${mmrFields(S.settings.mmr)}${save('Regeln speichern und neu berechnen')}<button type="button" class="btn" data-act="reset-part" data-id="mmr">Standardwerte</button></div></form>`;
}
act('mmr-save', async f => { await store.saveSettings({ mmr: readMmr(f) }); toast('Regeln gespeichert, MMR neu berechnet.'); render(); });
act('reset-part', async el => {
  const k = el.dataset.id;
  await store.saveSettings(k === 'ranks' ? { ranks: structuredClone(DEFAULT_SETTINGS.ranks), demotionBuffer: DEFAULT_SETTINGS.demotionBuffer } : k === 'sim' ? { sim: { ...DEFAULT_SETTINGS.sim }, voting: { ...DEFAULT_SETTINGS.voting } } : { [k]: structuredClone(DEFAULT_SETTINGS[k]) });
  U.ranks = null;
  toast('Standardwerte wiederhergestellt.');
  render();
});

function ranksTab() {
  const list = (U.ranks ??= structuredClone(S.settings.ranks));
  return `<form class="panel" data-submit="ranks-save"><h2>Ränge und Grenzen</h2><p class="muted">Jeder Rang außer dem höchsten hat die Stufen III, II und I. Aufgestiegen wird sofort, abgestiegen erst unterhalb des Schutzpuffers.</p><div class="rank-form">${list.map((r, i) => `<div class="rank-line">${badge({ div: null, color: r.color }, 30)}<input name="n${i}" aria-label="Name von Rang ${i + 1}" value="${esc(r.name)}" maxlength="20" required><input type="number" name="m${i}" aria-label="Ab MMR" value="${r.min}" min="0"${i ? '' : ' readonly'} required><input type="color" name="c${i}" aria-label="Farbe" value="${esc(r.color)}"><button type="button" class="icon" data-act="rank-remove" data-i="${i}"${i ? '' : ' disabled'} aria-label="${esc(r.name)} entfernen">×</button></div>`).join('')}</div><button type="button" class="link" data-act="rank-add">Rang hinzufügen</button><label class="field narrow"><span>Schutzpuffer vor dem Abstieg</span><input type="number" name="buffer" min="0" max="500" value="${S.settings.demotionBuffer}" required></label>${save('Ränge speichern')}<button type="button" class="btn" data-act="reset-part" data-id="ranks">Standardwerte</button></div></form>`;
}
const readRanks = f => { U.ranks = U.ranks.map((_, i) => ({ name: f.elements[`n${i}`].value.trim(), min: Number(f.elements[`m${i}`].value), color: f.elements[`c${i}`].value })); };
act('rank-remove', el => { readRanks(el.form); U.ranks.splice(Number(el.dataset.i), 1); render(); });
act('rank-add', el => { readRanks(el.closest('form')); U.ranks.push({ name: 'Neuer Rang', min: U.ranks.at(-1).min + 400, color: '#ffffff' }); render(); });
act('ranks-save', async f => { readRanks(f); await store.saveSettings({ ranks: U.ranks, demotionBuffer: Number(f.elements.buffer.value) }); U.ranks = null; toast('Ränge gespeichert.'); render(); });

function pointsTab() {
  return `<form class="panel" data-submit="points-save"><h2>Turnierpunkte</h2><p class="muted">Punkte entscheiden nur das Turnier, die MMR bleibt davon unberührt. Laufende und abgeschlossene Turniere behalten ihre Punkte.</p>${pointFields(S.settings.points)}<label class="check"><input type="checkbox" name="all" checked>Für alle bestehenden Spielmodi übernehmen</label>${save('Punktesystem speichern')}<button type="button" class="btn" data-act="reset-part" data-id="points">Standardwerte</button></div></form>`;
}
act('points-save', async f => {
  const points = readPoints(f);
  await store.saveSettings({ points });
  if (f.elements.all.checked) for (const m of [...S.modes]) await store.saveMode({ id: m.id, points });
  toast('Punktesystem gespeichert.');
  render();
});

function simTab() {
  const { voting: v, sim } = S.settings;
  const slider = (name, label, text, val, max = 2) => `<label class="field"><span>${label}: <output>${Math.round(val * 100)} %</output></span><input type="range" name="${name}" min="0" max="${max}" step="0.05" value="${val}" data-input="slider"><small>${text}</small></label>`;
  return `<form class="panel" data-submit="sim-save"><h2>Streckenabstimmung</h2><div class="form-grid">${slider('loyalty', 'Lieblingsstrecken-Quote', 'So oft wählt ein COM im Schnitt eine seiner sechs Lieblingsstrecken.', v.loyalty, 0.75)}<label class="check"><input type="checkbox" name="avoid"${v.avoidRepeats ? ' checked' : ''}>Gefahrene Strecken im selben Turnier nicht erneut zur Wahl stellen</label></div>
  <h2>Simulation</h2><p class="muted">Wirkt nur auf künftige Simulationen. Die MMR-Berechnung bleibt davon getrennt.</p><div class="form-grid">${slider('noise', 'Zufall', 'Mehr Zufall heißt mehr Überraschungssieger.', sim.noise)}${slider('form', 'Form', 'Einfluss der jüngsten Ergebnisse.', sim.form)}${slider('track', 'Streckenkenntnis', 'Einfluss früherer Ergebnisse auf derselben Strecke.', sim.track)}${slider('preference', 'Vorlieben', 'Einfluss von Lieblings- und ungeliebten Strecken.', sim.preference)}</div>${save()}<button type="button" class="btn" data-act="reset-part" data-id="sim">Standardwerte</button></div></form>`;
}
act('slider', el => { el.closest('label').querySelector('output').textContent = `${Math.round(el.value * 100)} %`; });
act('sim-save', async f => {
  const n = k => Number(f.elements[k].value);
  await store.saveSettings({ voting: { loyalty: n('loyalty'), avoidRepeats: f.elements.avoid.checked }, sim: { noise: n('noise'), form: n('form'), track: n('track'), preference: n('preference') } });
  toast('Gespeichert.');
  render();
});

const dataTab = () => `<section class="panel"><h2>Sicherung</h2><p>${store.inArtifact ? 'Dein Spielstand liegt in deinem Claude-Konto und ist auf jedem Gerät gleich' : 'Alle Daten liegen in diesem Browser auf diesem Gerät'}: ${num(S.races.length)} Rennen, ${num(S.tournaments.length)} Turniere. ${store.inArtifact ? 'Eine Liga aus der Datei-Version übernimmst du, indem du dort eine Sicherung herunterlädst und sie hier einspielst.' : 'Sichere sie regelmäßig und nutze die Datei, um auf ein anderes Gerät umzuziehen.'}</p><div class="actions"><button class="btn primary" data-act="backup">Sicherung herunterladen</button><label class="btn">Sicherung einspielen<input type="file" accept="application/json,.json" data-change="restore" hidden></label></div></section>
<section class="panel"><h2>Liga zurücksetzen</h2><p>Löscht alle Rennen, Turniere, Saisons und Einstellungen. Die COMs bekommen neue Lieblingsstrecken.</p><button class="btn danger" data-act="reset">Alles löschen und neu beginnen</button></section>`;
act('backup', () => download(`kart-liga-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(store.backup()), 'application/json'));
act('restore', async el => {
  const file = el.files[0];
  el.value = '';
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('Die Datei ist keine gültige Sicherung.', true); return; }
  if (!(await confirmDialog('Sicherung einspielen?', 'Der jetzige Spielstand wird vollständig ersetzt.', 'Ersetzen'))) return;
  await store.restore(data);
  toast('Sicherung eingespielt.');
  render();
});
act('reset', async () => {
  if (!(await confirmDialog('Wirklich alles löschen?', `${num(S.races.length)} Rennen gehen unwiderruflich verloren. Lade vorher eine Sicherung herunter, wenn du sie behalten willst.`, 'Alles löschen'))) return;
  await store.resetAll();
  toast('Die Liga beginnt von vorn.');
  go('#/');
});
