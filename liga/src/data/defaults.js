import { GAMES } from './games.js';

export const ME = 'ich';
export const MY_CHARACTER = 'Yoshi'; // meine Figur; sie fährt deshalb nicht als COM mit
export const POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

export const MMR_RULES = {
  start: 2000,      // gemeinsamer Startwert
  scale: 1000,      // MMR-Abstand, der 10:1-Chancen im direkten Duell entspricht
  kNew: 160,        // Gewicht eines Rennens für neue Teilnehmer
  rdNew: 300,       // Unsicherheit zu Beginn (±)
  rdMin: 90,        // kleinste Unsicherheit (±)
  rdGames: 8,       // je größer, desto langsamer wächst die Sicherheit
  trendMin: 0.85,   // Gewicht bei zufälligem Auf und Ab
  trendMax: 1.5,    // Gewicht bei anhaltend besserer/schlechterer Leistung
};

export const RANKS = [
  ['Eisen', 0, '#7d8790'], ['Bronze', 1400, '#c07a45'], ['Silber', 1650, '#b9c6d0'], ['Gold', 1900, '#e9b93c'],
  ['Platin', 2150, '#6fd0c5'], ['Saphir', 2400, '#4d8df0'], ['Rubin', 2700, '#e2476b'], ['Diamant', 3000, '#9fe3ff'],
  ['Meister', 3400, '#b98cf5'], ['Großmeister', 3800, '#ff8a4c'], ['Legende', 4300, '#fff0b8'],
].map(([name, min, color]) => ({ name, min, color }));

export const DEFAULT_SETTINGS = {
  id: 'settings',
  mmr: MMR_RULES,
  ranks: RANKS,
  demotionBuffer: 30,
  points: POINTS,
  voting: { avoidRepeats: true, loyalty: 0.45 },
  sim: { noise: 1, form: 1, track: 1, preference: 1 },
};

const all = GAMES.mk8dx.items.map(i => i.id);
const without = list => all.filter(id => !list.includes(id));
export const DEFAULT_MODES = [
  ['standard', 'Standard', 'Alle normalen Items, gesamter Streckenpool.', all],
  ['ohne-chaos', 'Ohne bestimmte Items', 'Stachi-Panzer, Blitz, Kugelwilli und Goldener Turbo-Pilz sind ausgeschlossen.', without(['stachi', 'blitz', 'kugel', 'goldpilz'])],
  ['nur-pilze', 'Nur Pilze', 'Ausschließlich Turbo-Pilze.', ['pilz', 'pilz3', 'goldpilz']],
  ['nur-muenzen', 'Nur Münzen', 'Münzen sind die einzigen Items.', ['muenze']],
  ['ohne-items', 'Ohne Items', 'Nur Fahrkönnen, keine Items.', []],
].map(([id, name, desc, items], i) => ({
  id, name, desc, items, order: i, builtin: true, gameId: 'mk8dx', races: 12, participants: 12, tracks: null, points: [...POINTS], mmr: null,
}));
