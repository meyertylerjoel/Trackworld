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
  ['Bronze', 0, '#c07a45'], ['Silber', 1550, '#b9c6d0'], ['Gold', 1850, '#e9b93c'], ['Platin', 2150, '#6fd0c5'],
  ['Diamant', 2450, '#4d8df0'], ['Meister', 2750, '#b98cf5'], ['Legende', 3200, '#ff8a4c'],
].map(([name, min, color]) => ({ name, min, color }));
// Frühere Voreinstellung mit elf Rängen; in gespeicherten Einstellungen wird sie durch die heutige ersetzt.
const OLD_RANKS = 'Eisen 0,Bronze 1400,Silber 1650,Gold 1900,Platin 2150,Saphir 2400,Rubin 2700,Diamant 3000,Meister 3400,Großmeister 3800,Legende 4300';
export const currentRanks = ranks => (ranks.map(r => `${r.name} ${r.min}`).join() === OLD_RANKS ? structuredClone(RANKS) : ranks);

export const DEFAULT_SETTINGS = {
  id: 'settings',
  mmr: MMR_RULES,
  ranks: RANKS,
  points: POINTS,
  voting: { avoidRepeats: true, loyalty: 0.45 },
  sim: { noise: 1, form: 1, track: 1, preference: 1 },
};

const all = GAMES.mk8dx.items.map(i => i.id);
export const DEFAULT_MODES = [
  ['standard', '150 ccm', '150', 'Der klassische Wettbewerb mit allen Items.', all],
  ['200', '200 ccm', '200', 'Die schnellste Klasse mit allen Items.', all],
  ['spiegel', 'Spiegel', 'spiegel', 'Gespiegelte Strecken mit allen Items.', all],
  ['nur-pilze', 'Nur Pilze', '150', 'Ausschließlich Turbo-Pilze, 150 ccm.', ['pilz', 'pilz3', 'goldpilz']],
  ['ohne-items', 'Ohne Items', '150', 'Nur Fahrkönnen, 150 ccm.', []],
].map(([id, name, speed, desc, items], i) => ({
  id, name, speed, desc, items, order: i, builtin: true, gameId: 'mk8dx', races: 12, participants: 12, tracks: null, points: [...POINTS], mmr: null,
}));
