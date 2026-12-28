import { S } from '../store.js';
import { ME } from '../data/defaults.js';
import { dateTime, esc, mount, num } from './dom.js';
import { badge, avatar, nameOf } from './parts.js';
import { player } from '../store.js';

export const SERIES = ['#338ced', '#e76624', '#00a888'];

function niceTicks(lo, hi, count = 4) {
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
}

/** series: [{ name, color, points: [{ x, y, race }] }] */
export function lineChart(series, { height = 230, xLabel = 'Rennen' } = {}) {
  series = series.filter(s => s.points.length);
  if (!series.length) return '<p class="muted">Noch keine Rennen in dieser Auswahl.</p>';
  const legend = series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  return legend + mount((el, w) => {
    const xs = series.flatMap(s => s.points.map(p => p.x)), ys = series.flatMap(s => s.points.map(p => p.y));
    const x0 = Math.min(...minMax(xs)), x1 = Math.max(x0 + 1, ...minMax(xs));
    let [y0, y1] = minMax(ys);
    const pad = Math.max(20, (y1 - y0) * 0.08);
    y0 -= pad; y1 += pad;
    const m = { l: 46, r: 14, t: 10, b: 26 };
    const X = v => m.l + ((v - x0) / (x1 - x0)) * (w - m.l - m.r);
    const Y = v => m.t + (1 - (v - y0) / (y1 - y0)) * (height - m.t - m.b);
    const thin = pts => { const step = Math.ceil(pts.length / 600); return step < 2 ? pts : pts.filter((_, i) => i % step === 0 || i === pts.length - 1); };
    const xTicks = niceTicks(x0, x1, Math.max(2, Math.floor(w / 130))).filter(Number.isInteger);
    el.innerHTML = `<svg width="${w}" height="${height}" role="img" aria-label="${esc(series.map(s => `${s.name}: zuletzt ${num(s.points.at(-1).y)}`).join('; '))}">
      ${niceTicks(y0, y1).map(t => `<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text class="tick" x="${m.l - 8}" y="${Y(t) + 4}" text-anchor="end">${num(t)}</text>`).join('')}
      ${xTicks.map(t => `<text class="tick" x="${X(t)}" y="${height - 6}" text-anchor="middle">${t}</text>`).join('')}
      ${series.map(s => `<path d="${thin(s.points).map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle class="dot" cx="${X(s.points.at(-1).x)}" cy="${Y(s.points.at(-1).y)}" r="4.5" fill="${s.color}"/>`).join('')}
      <line class="cross" y1="${m.t}" y2="${height - m.b}" hidden/>${series.map(s => `<circle class="dot hover" r="5" fill="${s.color}" hidden/>`).join('')}</svg><div class="tip" hidden></div>`;
    const cross = el.querySelector('.cross'), dots = [...el.querySelectorAll('.hover')], tip = el.querySelector('.tip');
    const hide = () => [cross, tip, ...dots].forEach(n => n.setAttribute('hidden', ''));
    el.onpointermove = ev => {
      const vx = x0 + ((ev.clientX - el.getBoundingClientRect().left - m.l) / (w - m.l - m.r)) * (x1 - x0);
      const at = series.map(s => nearest(s.points, vx));
      const x = at.reduce((a, p) => (Math.abs(p.x - vx) < Math.abs(a.x - vx) ? p : a)).x;
      cross.setAttribute('x1', X(x)); cross.setAttribute('x2', X(x)); cross.removeAttribute('hidden');
      const rows = at.map((p, i) => {
        const show = series.length === 1 || Math.abs(p.x - x) <= (x1 - x0) / 20 + 1;
        dots[i].toggleAttribute('hidden', !show);
        dots[i].setAttribute('cx', X(p.x)); dots[i].setAttribute('cy', Y(p.y));
        return show ? `<div><i style="background:${series[i].color}"></i>${esc(series[i].name)} <b>${num(p.y)}</b></div>` : '';
      });
      tip.innerHTML = `<small>${at.find(p => p.x === x).race ? `${esc(xLabel)} ${x}, ${dateTime(at.find(p => p.x === x).race.ts)}` : 'Nach Saisonwechsel'}</small>${rows.join('')}`;
      tip.removeAttribute('hidden');
      tip.style.left = `${Math.min(w - tip.offsetWidth - 4, Math.max(4, X(x) + 12))}px`;
    };
    el.onpointerleave = hide;
  }, 'chart');
}
const minMax = list => { let lo = Infinity, hi = -Infinity; for (const v of list) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
const nearest = (pts, x) => {
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid].x < x) lo = mid; else hi = mid; }
  return Math.abs(pts[lo].x - x) <= Math.abs(pts[hi].x - x) ? pts[lo] : pts[hi];
};

/** MMR-Punkte eines Fahrers in einem Modus; x ist die laufende Rennnummer des Modus. */
export function mmrPoints(id, modeId, filter = () => true) {
  const out = [];
  let x = 0;
  for (const r of S.races) {
    if (r.modeId !== modeId) continue;
    x++;
    const h = S.league.history.get(r.id).get(id);
    if (h && filter(r)) out.push({ x, y: h.after, race: r });
  }
  return out;
}

export function placesChart(places) {
  const max = Math.max(1, ...places);
  const total = places.reduce((a, b) => a + b, 0);
  return `<ol class="places" aria-label="Verteilung der Platzierungen">${places.map((n, i) => `<li title="Platz ${i + 1}: ${n} von ${total} Rennen"><span>${n || ''}</span><i style="height:${(n / max) * 100}%"></i><small>${i + 1}</small></li>`).join('')}</ol>`;
}

/** Alle Fahrer eines Modus als Positionen auf einer Strecke, eingeteilt durch die Ranggrenzen. */
export function road(modeId) {
  const all = S.league.standings(modeId);
  const list = all.filter(p => p.games || p.id === ME).sort((a, b) => b.mmr - a.mmr);
  if (!list.some(p => p.games)) {
    return `<div class="road grid-start"><div class="lanes">${all.map(p => `<a class="car${p.id === ME ? ' me' : ''}" href="#/spieler/${p.id}" title="${esc(nameOf(p.id))}">${avatar(player(p.id), 34)}</a>`).join('')}</div><p>Startaufstellung: Alle ${all.length} beginnen bei ${num(S.league.rules(modeId).start)} MMR.</p></div>`;
  }
  return mount((el, w) => {
    const dense = list.length > 14; // viele Fahrer: nur Profilbilder, Namen per Tooltip
    const size = dense ? (w < 560 ? 24 : 30) : w < 560 ? 30 : 40;
    const slot = size + (dense ? 4 : w < 560 ? 12 : 26);
    let lo = list.at(-1).mmr, hi = list[0].mmr;
    const extra = Math.max(0, 300 - (hi - lo)) / 2;
    lo -= extra; hi += extra;
    const edge = slot / 2 + 6;
    const X = v => edge + ((v - lo) / (hi - lo)) * (w - 2 * edge);
    const lanes = [];
    const cars = [...list].reverse().map(p => {
      const x = X(p.mmr);
      let lane = lanes.findIndex(last => x - last >= slot);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = x;
      return { p, x, lane };
    });
    const laneH = size + (dense ? 5 : 26);
    const h = lanes.length * laneH + (dense ? 30 : 16); // Platz für mein Namensschild in der letzten Reihe
    const marks = S.league.steps.filter(s => s.lo > lo && s.lo < hi).map(s => ({ s, x: X(s.lo) }));
    let lastLabel = -99;
    const signs = marks.filter(k => k.s.div === 0 || k.s.div === null || marks.length < 7).filter(k => { const ok = k.x - lastLabel > 74 && k.x < w - 40; if (ok) lastLabel = k.x; return ok; });
    const label = p => (!dense || p.id === ME ? `<span>${esc(w < 560 ? nameOf(p.id).split(' ')[0] : nameOf(p.id))}</span>` : '');
    el.innerHTML = `<div class="signs">${signs.map(k => `<span style="left:${k.x}px">${badge(k.s, 18)}${num(k.s.lo)}</span>`).join('')}</div><div class="lanes" style="height:${h}px">${marks.map(k => `<i class="mark${k.s.div ? '' : ' big'}" style="left:${k.x}px"></i>`).join('')}${cars.map(({ p, x, lane }) => `<a class="car${p.id === ME ? ' me' : ''}" href="#/spieler/${p.id}" style="left:${x}px;top:${8 + lane * laneH}px;width:${slot}px" aria-label="${esc(nameOf(p.id))}" title="${esc(nameOf(p.id))}: ${num(p.mmr)} MMR, ${esc(p.step.label)}">${avatar(player(p.id), size)}${label(p)}</a>`).join('')}</div>`;
  }, 'road', 'MMR aller Fahrer, rechts führt');
}
