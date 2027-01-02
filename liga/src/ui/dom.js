// Kleine Rendering-Schicht: Seiten liefern HTML-Strings, Ereignisse laufen über data-act/data-change.
import { inArtifact, UserError } from '../store.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const num = v => (v === null || v === undefined ? '–' : nf.format(Math.round(v) + 0));
export const dec = v => (v === null || v === undefined ? '–' : nf1.format(v));
export const dec2 = v => (v === null || v === undefined ? '–' : nf2.format(v));
export const pct = v => `${nf1.format(v * 100)} %`;
export const signed = v => { const r = Math.round(v) + 0; return r > 0 ? `+${nf.format(r)}` : r < 0 ? `−${nf.format(-r)}` : '±0'; };
/** Differenz der gerundeten Werte, damit vorher + Änderung = nachher sichtbar aufgeht. */
export const shownDelta = h => Math.round(h.after) - Math.round(h.before);
export const delta = v => { const r = Math.round(v); return `<span class="delta ${r > 0 ? 'up' : r < 0 ? 'down' : ''}">${signed(v)}</span>`; };
export const dateTime = ts => new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
export const date = ts => new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

// ---------- Ereignisse ----------
const handlers = new Map();
let busy = false;
export const act = (name, fn) => handlers.set(name, fn);

export function toast(text, bad = false) {
  const el = document.createElement('div');
  el.className = `toast${bad ? ' bad' : ''}`;
  el.textContent = text;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), bad ? 6000 : 3000);
}

async function fire(name, el, ev) {
  const fn = handlers.get(name);
  if (!fn || busy) return;
  busy = true; // verhindert Doppelklicks und damit doppelte Rennen
  try {
    await fn(el, ev);
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    toast(e instanceof UserError ? e.message : `Das hat nicht geklappt: ${e.message}`, true);
  } finally { busy = false; }
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.matches('form')) return;
  if (el.tagName !== 'INPUT') ev.preventDefault();
  fire(el.dataset.act, el, ev);
});
document.addEventListener('change', ev => {
  const el = ev.target.closest('[data-change]');
  if (el) fire(el.dataset.change, el, ev);
});
document.addEventListener('input', ev => {
  const el = ev.target.closest('[data-input]');
  if (el) handlers.get(el.dataset.input)?.(el, ev);
});
document.addEventListener('submit', ev => {
  ev.preventDefault();
  if (ev.target.dataset.submit) fire(ev.target.dataset.submit, ev.target, ev);
});

// ---------- Größenabhängige Elemente (Diagramme, MMR-Strecke) ----------
let mounts = new Map();
let mountNo = 0;
export function mount(draw, cls = '', label = '') {
  const id = `m${++mountNo}`;
  mounts.set(id, draw);
  return `<div class="${cls}" data-mount="${id}"${label ? ` role="group" aria-label="${esc(label)}"` : ''}></div>`;
}
export const clearMounts = () => { mounts = new Map(); };
export const runMounts = (root = document) => {
  for (const el of $$('[data-mount]', root)) if (el.clientWidth) mounts.get(el.dataset.mount)?.(el, el.clientWidth);
};
let resizeTimer;
let lastWidth = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(runMounts, 120);
});

// ---------- Dialoge ----------
export function dialog(html, cls = '') {
  $('dialog')?.remove();
  const d = document.createElement('dialog');
  d.className = cls;
  d.innerHTML = html;
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.append(d);
  d.showModal();
  return d;
}
export const closeDialog = () => $('dialog')?.close();
act('close', closeDialog);

export function confirmDialog(title, text, label, danger = true) {
  return new Promise(resolve => {
    const d = dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="btn ${danger ? 'danger' : 'primary'}" value="ok">${esc(label)}</button><button class="btn" value="">Zurück</button></div>`, 'small');
    let ok = false;
    for (const b of $$('button', d)) b.onclick = () => { ok = b.value === 'ok'; d.close(); };
    d.addEventListener('close', () => resolve(ok));
  });
}

export async function download(name, content, type) {
  if (inArtifact) {
    const downloads = await window.claude.use('downloads');
    if (!downloads) throw new UserError('Dateien lassen sich hier nicht speichern. Öffne die Liga auf claude.ai im Browser.');
    await downloads.save({ filename: name, data: new Blob([content], { type }) }).catch(e => {
      if (e.code !== 'declined') throw new UserError('Die Datei konnte nicht gespeichert werden. Versuche es in einem Browser am Computer.');
    });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const csv = (name, rows) => {
  const cell = v => {
    const s = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v ?? '');
    return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return download(`${name}.csv`, `\ufeff${rows.map(r => r.map(cell).join(';')).join('\r\n')}`, 'text/csv;charset=utf-8');
};

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = ms => new Promise(r => setTimeout(r, ms));
