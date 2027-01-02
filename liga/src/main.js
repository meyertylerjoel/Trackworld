import { closeDueSeason, inArtifact, init } from './store.js';
import { $, $$, act, clearMounts, esc, num, reducedMotion, runMounts } from './ui/dom.js';
import { U, render, selectMode, setRender } from './ui/state.js';
import { dashboard, profile, rankings, seasonPage, seasonsPage } from './ui/league.js';
import { playPage, simulationPage, tournamentPage } from './ui/play.js';
import { historyPage, racePage, statsPage, trackPage, tracksPage } from './ui/archive.js';
import { modePage, settingsPage } from './ui/settings.js';

const ICONS = {
  '': 'M3 11 12 4l9 7v9h-6v-6H9v6H3z', ranglisten: 'M3 20v-7h5v7zM9.5 20V5h5v15zM16 20v-10h5v10z', spielen: 'M5 21V3h2l12 5-12 5v8z',
  mehr: 'M4 6h16v2H4zM4 11h16v2H4zM4 16h16v2H4z', strecken: 'M7 21a4 4 0 0 1-4-4c0-6 9-3 9-8a5 5 0 0 1 9 0c0 8-8 5-9 9a4 4 0 0 1-5 3z', statistiken: 'M3 17l5-6 4 4 8-10 1.5 1.500L12.2 18 8 14l-3.5 4.500z',
  verlauf: 'M12 3a9 9 0 1 0 9 9h-2.500A6.5 6.5 0 1 1 12 5.500zM11 7h2v5l4 2.5-1 1.7-5-3.200z', saisons: 'M7 3h10v3h4c0 4-2 6-5 6.500A5 5 0 0 1 13 15v3h4v3H7v-3h4v-3a5 5 0 0 1-3-2.500C5 12 3 10 3 6h4z', einstellungen: 'M4 6h9v2H4zM17 6h3v2h-3zM14 4h2v6h-2zM4 16h3v2H4zM11 16h9v2h-9zM8 14h2v6H8z',
};
const NAV = [['', 'Start'], ['spielen', 'Spielen'], ['ranglisten', 'Rangliste'], ['verlauf', 'Verlauf'], ['mehr', 'Mehr']];
const MORE = [['statistiken', 'Statistiken', 'Kurven, Direktvergleiche und Rekorde'], ['strecken', 'Strecken', 'Alle 96 Strecken und wer dort gut fährt'], ['saisons', 'Saisons', 'Zeitabschnitte mit eigener Wertung'], ['einstellungen', 'Einstellungen', 'Spielmodi, Regeln und Datensicherung']];
const PARENT = { turnier: 'spielen', simulation: 'spielen', spieler: 'ranglisten', coms: 'ranglisten', rennen: 'verlauf', statistiken: 'mehr', strecken: 'mehr', strecke: 'mehr', saisons: 'mehr', saison: 'mehr', einstellungen: 'mehr', modus: 'mehr' };
const ROUTES = {
  '': dashboard, ranglisten: rankings, spielen: playPage, turnier: tournamentPage, simulation: simulationPage, coms: rankings, mehr: morePage, spieler: profile, strecken: tracksPage, strecke: trackPage,
  statistiken: statsPage, verlauf: historyPage, rennen: racePage, saisons: seasonsPage, saison: seasonPage, einstellungen: settingsPage, modus: modePage,
};
const parse = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);

const icon = id => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="${ICONS[id]}"/></svg>`;
function morePage() {
  return `<header class="page-head"><h1>Mehr</h1></header><nav class="more-list">${MORE.map(([id, label, text]) => `<a href="#/${id}">${icon(id)}<span><strong>${label}</strong><small>${text}</small></span></a>`).join('')}</nav>`;
}
const link = ([id, label]) => `<a href="#/${id}" data-nav="${id}">${icon(id)}<span>${label}</span></a>`;
const shell = () => `<a class="skip" href="#main" data-act="skip">Zum Inhalt</a><nav class="side" aria-label="Hauptnavigation"><a class="logo" href="#/">Kart-Liga</a><div class="links">${NAV.map(link).join('')}</div></nav><main id="main" tabindex="-1"></main>`;
act('toggle', el => { (U.open ??= {})[el.dataset.key] = !U.open?.[el.dataset.key]; render(); });
act('skip', () => $('#main').focus());
act('tab', el => { U.tab[el.dataset.key] = el.dataset.id; U.limit = 30; render(); });
act('mode', el => { selectMode(el.value); render(); });
act('pick-mode', el => { selectMode(el.dataset.id); render(); scrollTo(0, 0); });

let last = '';
function draw() {
  const [page, ...args] = parse();
  const name = Object.hasOwn(ROUTES, page) ? page : '';
  if (location.hash !== last) { // Seitenwechsel: flüchtigen Zustand verwerfen
    U.limit = 30;
    U.shown = null;
    U.editing = null;
    if (name !== 'modus') U.draft = null;
    if (name !== 'einstellungen') U.ranks = null;
    if (U.entry?.key.startsWith('edit:')) U.entry = null;
  }
  const focus = document.activeElement?.id && { id: document.activeElement.id, at: document.activeElement.selectionStart };
  clearMounts();
  const main = $('#main');
  try {
    main.innerHTML = ROUTES[name](...args);
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="empty"><h3>Diese Seite konnte nicht aufgebaut werden</h3><p>${esc(e.message)}</p><a class="btn" href="#/">Zur Startseite</a></div>`;
  }
  runMounts(main);
  const active = PARENT[name] ?? name;
  for (const a of $$('[data-nav]')) if (a.dataset.nav === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  document.title = `${$('h1', main)?.textContent.trim() || 'Start'} | Kart-Liga`;
  if (focus && focus.id !== 'main') { const el = document.getElementById(focus.id); if (el) { el.focus(); try { el.setSelectionRange(focus.at, focus.at); } catch { /* kein Textfeld */ } } }
  if (location.hash !== last) { scrollTo(0, 0); }
  last = location.hash;
  if (U.animate) { U.animate = false; countUp(main); }
}

function countUp(root) {
  const els = $$('[data-from]', root);
  if (reducedMotion() || !els.length) return;
  const start = performance.now(), D = 1100;
  const frame = now => {
    const t = Math.min(1, (now - start) / D), e = 1 - (1 - t) ** 3;
    for (const el of els) el.textContent = num(+el.dataset.from + (el.dataset.to - el.dataset.from) * e);
    if (t < 1 && els[0].isConnected) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Eine neue Version lädt das offene Artefakt neu. Angefangene Eingaben überstehen das. */
function keepAcrossUpdates() {
  const hot = window.claude?.hot;
  const { hash, ...ui } = hot?.data ?? {};
  Object.assign(U, ui);
  if (hash && !location.hash) location.hash = hash;
  hot?.snapshot?.(() => JSON.parse(JSON.stringify({ hash: location.hash, entry: U.entry, setup: U.setup, field: U.field, draft: U.draft, ranks: U.ranks, tab: U.tab })));
}

async function start() {
  const slow = inArtifact && setTimeout(() => { const p = $('.boot'); if (p) p.textContent = 'Dein Claude-Konto antwortet noch nicht. Die Liga lädt weiter …'; }, 10000);
  try {
    await init(render);
    await closeDueSeason();
    keepAcrossUpdates();
    $('#app').innerHTML = shell();
    setRender(draw);
    addEventListener('hashchange', draw);
    draw();
    if (!inArtifact) navigator.storage?.persist?.(); // bittet den Browser, die Daten nicht automatisch zu löschen
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = `<div class="empty"><h3>Die Liga konnte nicht geladen werden</h3><p>${esc(e.message)}</p>${inArtifact ? '' : '<p>Im privaten Modus oder bei blockiertem Speicher kann der Browser keine Daten sichern.</p>'}</div>`;
  } finally { clearTimeout(slow); }
}
start();
