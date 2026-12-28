import { activeModes, mode } from '../store.js';

/** Reiner Oberflächenzustand; geht beim Neuladen verloren, bis auf den gewählten Modus. */
export const U = { modeId: null, filter: {}, sort: {}, tab: {}, limit: 30 };
try { U.modeId = localStorage.getItem('kart-liga-modus'); } catch { /* privater Modus */ }

export const selectedMode = () => {
  const m = mode(U.modeId);
  return m && !m.archived ? m : activeModes()[0];
};
export const selectMode = id => {
  U.modeId = id;
  try { localStorage.setItem('kart-liga-modus', id); } catch { /* privater Modus */ }
};

let renderFn = () => {};
export const setRender = fn => { renderFn = fn; };
export const render = () => renderFn();
export const go = hash => { if (location.hash === hash) render(); else location.hash = hash; };
