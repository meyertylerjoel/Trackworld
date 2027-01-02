// Ältere Ligen: Die Geschwindigkeit wurde je Rennen gelost. Heute gehört sie zum Spielmodus, damit 150 ccm, 200 ccm und
// Spiegel eigene Ranglisten haben. Rennen werden umsortiert, nie gelöscht.
import { OLD_SPEEDS } from './mods.js';

const OLD_MODE = 'langsam';
const DROPPED = ['ohne-chaos', 'nur-muenzen'];

export function modeOps({ modes, tournaments, races }, defaults) {
  if (!modes.length || modes.every(m => m.speed)) return [];
  const std = modes.find(m => m.id === 'standard');
  const fresh = id => defaults.find(m => m.id === id);
  const old = speed => OLD_SPEEDS.some(s => s.id === speed);
  /** Neuer Modus eines Rennens oder Turniers; nur der Standardmodus wird aufgeteilt. */
  const target = (modeId, speed) => (modeId !== 'standard' ? modeId : old(speed) ? OLD_MODE : ['200', 'spiegel'].includes(speed) ? speed : modeId);

  const ops = [];
  const used = new Set();
  for (const r of races) {
    const modeId = target(r.modeId, r.speed);
    used.add(modeId);
    if (modeId !== r.modeId) ops.push(['races', 'put', { ...r, modeId }]);
  }
  for (const t of tournaments) {
    const active = t.status === 'active';
    // Ein laufendes Turnier geht mit einer heutigen Klasse weiter.
    const speed = active && old(t.mods?.speed) ? '150' : t.mods?.speed;
    const modeId = target(t.modeId, speed);
    used.add(modeId);
    const next = { ...t, modeId };
    if (t.mods) next.mods = { team: t.mods.team };
    if (active && t.pending) next.pending = { ...t.pending, speed: ['200', 'spiegel'].includes(modeId) ? modeId : '150' };
    if (modeId !== t.modeId || t.mods || active) ops.push(['tournaments', 'put', next]);
  }

  for (const m of modes) {
    if (DROPPED.includes(m.id) && !used.has(m.id)) { ops.push(['modes', 'delete', m.id]); continue; }
    const now = fresh(m.id);
    const next = { ...m, speed: m.speed ?? '150' };
    if (DROPPED.includes(m.id)) next.archived = true;
    if (now) next.order = now.order;
    if (m.id === 'standard' && m.name === 'Standard') Object.assign(next, { name: now.name, desc: now.desc });
    ops.push(['modes', 'put', next]);
  }
  if (std) {
    for (const id of ['200', 'spiegel']) { const { name, desc, order, speed } = fresh(id); ops.push(['modes', 'put', { ...std, id, name, desc, order, speed }]); }
    if (used.has(OLD_MODE)) ops.push(['modes', 'put', { ...std, id: OLD_MODE, name: '50 und 100 ccm', desc: 'Frühere Rennen. Diese Klassen gibt es nicht mehr.', speed: '100', builtin: false, archived: true, order: 90 }]);
  }
  return ops;
}
