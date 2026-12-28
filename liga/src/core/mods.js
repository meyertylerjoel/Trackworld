// Modifikationen eines Rennens: Geschwindigkeit und Teams. Beide gelten zusätzlich zum Spielmodus
// und werden je Rennen gespeichert (`race.speed`, `race.teams`); ältere Rennen haben keine.
import { shuffle } from './random.js';

export const RANDOM = 'zufall';
/** noise: Streuung in der Simulation. Über alle Geschwindigkeiten im Schnitt 1. */
export const SPEEDS = [
  { id: '50', name: '50 cc', noise: 0.9 }, { id: '100', name: '100 cc', noise: 0.95 }, { id: '150', name: '150 cc', noise: 1 },
  { id: '200', name: '200 cc', noise: 1.1 }, { id: 'spiegel', name: 'Spiegel', noise: 1.05 },
];
export const speedOf = id => SPEEDS.find(s => s.id === id);
export const TEAM_SIZES = [2, 3, 4, 6];
export const TEAMS = [['Rot', '#e0493e'], ['Blau', '#338ced'], ['Gelb', '#ffc83d'], ['Grün', '#3fae5a'], ['Lila', '#a678e2'], ['Orange', '#f0842c']]
  .map(([name, color]) => ({ name: `Team ${name}`, color }));

export const formatName = (size, drivers = 12) => Array(drivers / size).fill(size).join('v');
export const teamsFit = (size, drivers) => drivers % size === 0 && drivers / size >= 2;
export const teamIndex = (teams, id) => (teams ? teams.findIndex(t => t.includes(id)) : -1);
export const teamSize = race => race.teams?.[0].length ?? 0;

export const rollTeams = (ids, size, rng) => {
  const mixed = shuffle(ids, rng);
  return Array.from({ length: ids.length / size }, (_, i) => mixed.slice(i * size, (i + 1) * size));
};

/** mods: { speed, team }, jeweils fest oder RANDOM; team 0 = ohne. Feste Teams bleiben über `keep` ein Turnier lang zusammen. */
export function rollMods(mods, ids, rng, keep = null) {
  if (!mods) return { speed: null, teams: null };
  const pick = list => list[Math.floor(rng() * list.length)];
  const speed = mods.speed === RANDOM ? pick(SPEEDS).id : mods.speed;
  const size = mods.team === RANDOM ? pick([0, ...TEAM_SIZES.filter(s => teamsFit(s, ids.length))]) : mods.team;
  return { speed, teams: size ? (mods.team !== RANDOM && keep) || rollTeams(ids, size, rng) : null };
}

export function modsError(mods, drivers) {
  if (mods.speed !== RANDOM && !speedOf(mods.speed)) return 'Unbekannte Geschwindigkeit.';
  if (mods.team === RANDOM || mods.team === 0) return null;
  if (!TEAM_SIZES.includes(mods.team)) return 'Unbekanntes Teamformat.';
  return teamsFit(mods.team, drivers) ? null : `${drivers} Fahrer lassen sich nicht in ${mods.team}er-Teams aufteilen. Ändere die Fahrerzahl oder das Teamformat.`;
}

export function teamsError(teams, ids) {
  if (!Array.isArray(teams) || teams.length < 2 || teams.length > 6) return 'Es braucht 2 bis 6 Teams.';
  if (teams.some(t => !Array.isArray(t) || t.length !== teams[0].length)) return 'Alle Teams müssen gleich groß sein.';
  const all = teams.flat();
  return all.length === ids.length && new Set(all).size === all.length && all.every(id => ids.includes(id)) ? null : 'Jeder Fahrer muss in genau einem Team sein.';
}
