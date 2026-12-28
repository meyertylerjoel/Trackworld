// Spieldaten. Ein weiteres Mario Kart wird ergänzt, indem ein zusätzlicher Eintrag
// in GAMES angelegt wird; Modi verweisen über `gameId` auf ihr Spiel.

const CUPS = [
  ['pilz', 'Pilz-Cup', '#e5533d', ['Mario Kart-Stadion', 'Wasserpark', 'Zuckersüßer Canyon', 'Steinblock-Ruinen']],
  ['blumen', 'Blumen-Cup', '#f08a3c', ['Marios Piste', 'Toads Hafenstadt', 'Gruselwusel-Villa', 'Shy Guys Wasserfälle']],
  ['stern', 'Stern-Cup', '#e8c33a', ['Sonnenflughafen', 'Delfinlagune', 'Discodrom', 'Wario-Abfahrt']],
  ['spezial', 'Spezial-Cup', '#b9c4cc', ['Wolkenstraße', 'Knochentrockene Dünen', 'Bowsers Festung', 'Regenbogen-Boulevard']],
  ['panzer', 'Panzer-Cup', '#5fb85a', ['Wii|Kuhmuh-Weide', 'GBA|Marios Piste', 'DS|Cheep-Cheep-Strand', 'N64|Toads Autobahn']],
  ['bananen', 'Bananen-Cup', '#f0d04a', ['GCN|Staubtrockene Wüste', 'SNES|Donut-Ebene 3', 'N64|Königliche Rennpiste', '3DS|DK Dschungel']],
  ['blatt', 'Blatt-Cup', '#a8b84a', ['DS|Wario-Arena', 'GCN|Sorbet-Land', '3DS|Instrumentalpiste', 'N64|Yoshi-Tal']],
  ['blitz', 'Blitz-Cup', '#f5b731', ['DS|Ticktack-Trauma', '3DS|Röhrenraserei', 'Wii|Vulkangrollen', 'N64|Regenbogen-Boulevard']],
  ['ei', 'Ei-Cup', '#7fcf8a', ['GCN|Yoshis Piste', 'Excitebike-Stadion', 'Große Drachenmauer', 'Mute City']],
  ['triforce', 'Triforce-Cup', '#d9b13b', ['Wii|Warios Goldmine', 'SNES|Regenbogen-Boulevard', 'Polarkreis-Parcours', 'Hyrule-Piste']],
  ['crossing', 'Crossing-Cup', '#6ec1a0', ['GCN|Baby-Park', 'GBA|Käseland', 'Wilder Wipfelweg', 'Animal Crossing']],
  ['glocken', 'Glocken-Cup', '#f2c14e', ['3DS|Koopa-Großstadtfieber', 'GBA|Party-Straße', 'Marios Metro', 'Big Blue']],
  ['turbo', 'Goldener Turbo-Cup', '#e0a526', ['Tour|Paris-Parcours', '3DS|Toads Piste', 'N64|Schoko-Sumpf', 'Wii|Kokos-Promenade']],
  ['katzen', 'Glückskatzen-Cup', '#f3e6d0', ['Tour|Tokio-Tempotour', 'DS|Pilz-Pass', 'GBA|Wolkenpiste', 'Tour|Ninja-Dojo']],
  ['rueben', 'Rüben-Cup', '#c9e0b0', ['Tour|New-York-Speedway', 'SNES|Marios Piste 3', 'N64|Kalimari-Wüste', 'DS|Waluigi-Flipper']],
  ['propeller', 'Propeller-Cup', '#e07a4f', ['Tour|Sydney-Spritztour', 'GBA|Schneeland', 'Wii|Pilz-Schlucht', 'Eiscreme-Eskapade']],
  ['fels', 'Fels-Cup', '#a39a8c', ['Tour|London-Tour', 'GBA|Buu-Huu-Tal', '3DS|Gebirgspfad', 'Wii|Blätterwald']],
  ['mond', 'Mond-Cup', '#c8cfe8', ['Tour|Pflaster von Berlin', 'DS|Peachs Schlossgarten', 'Tour|Bergbescherung', '3DS|Regenbogen-Boulevard']],
  ['frucht', 'Frucht-Cup', '#ef7f6b', ['Tour|Ausfahrt Amsterdam', 'GBA|Flussufer-Park', 'Wii|DK Skikane', 'Yoshis Eiland']],
  ['bumerang', 'Bumerang-Cup', '#4fa3d9', ['Tour|Bangkok-Abendrot', 'DS|Marios Piste', 'GCN|Waluigi-Arena', 'Tour|Überholspur Singapur']],
  ['feder', 'Feder-Cup', '#8fd0e8', ['Tour|Athen auf Abwegen', 'GCN|Daisys Dampfer', 'Wii|Mondblickstraße', 'Bad-Parcours']],
  ['kirschen', 'Doppelkirschen-Cup', '#e2566f', ['Tour|Los-Angeles-Strandpartie', 'GBA|Sonnenuntergangs-Wüste', 'Wii|Koopa-Kap', 'Tour|Vancouver-Wildpfad']],
  ['eichel', 'Eichel-Cup', '#b9824f', ['Tour|Rom-Rambazamba', 'GCN|DK Bergland', 'Wii|Daisys Piste', 'Tour|Piranha-Pflanzen-Bucht']],
  ['stachi', 'Stachi-Cup', '#5b86e5', ['Tour|Stadtrundfahrt Madrid', '3DS|Rosalinas Eisplanet', 'SNES|Bowsers Festung 3', 'Wii|Regenbogen-Boulevard']],
];

const cups = CUPS.map(([id, name, color], i) => ({ id, name, color, dlc: i >= 12 }));
const tracks = CUPS.flatMap(([cupId, , , list], c) => list.map((entry, i) => {
  const [origin, name] = entry.includes('|') ? entry.split('|') : ['', entry];
  return { id: `${cupId}-${i + 1}`, cupId, origin, name, full: origin ? `${origin} ${name}` : name, dlc: c >= 12 };
}));

// luck: Wie stark ein Item das Feld durcheinanderwirbelt (nur für die Simulation).
const items = [
  ['banane', 'Banane', 1], ['banane3', 'Bananen-Trio', 1], ['gruen', 'Grüner Panzer', 1], ['gruen3', 'Grünes Panzer-Trio', 2],
  ['rot', 'Roter Panzer', 3], ['rot3', 'Rotes Panzer-Trio', 4], ['stachi', 'Stachi-Panzer', 5], ['bombe', 'Bob-omb', 2],
  ['pilz', 'Turbo-Pilz', 1], ['pilz3', 'Turbo-Pilz-Trio', 2], ['goldpilz', 'Goldener Turbo-Pilz', 3], ['kugel', 'Kugelwilli', 5],
  ['blooper', 'Blooper', 1], ['blitz', 'Blitz', 5], ['stern', 'Stern', 4], ['feuer', 'Feuerblume', 2],
  ['bumerang', 'Bumerang', 2], ['piranha', 'Piranha-Pflanze', 2], ['hupe', 'Superhupe', 1], ['acht', 'Verrückte Acht', 3],
  ['muenze', 'Münze', 0], ['buuhuu', 'Buu Huu', 2],
].map(([id, name, luck]) => ({ id, name, luck }));

const roster = ['Mario', 'Luigi', 'Peach', 'Daisy', 'Rosalina', 'Tanuki-Mario', 'Katzen-Peach', 'Yoshi', 'Toad', 'Koopa',
  'Shy Guy', 'Lakitu', 'Toadette', 'König Buu Huu', 'Baby Mario', 'Baby Luigi', 'Baby Peach', 'Baby Daisy', 'Baby Rosalina',
  'Metall-Mario', 'Goldener Mario', 'Rosagold-Peach', 'Wario', 'Waluigi', 'Donkey Kong', 'Bowser', 'Knochentrocken', 'Bowser Jr.',
  'Knochen-Bowser', 'Lemmy', 'Larry', 'Wendy', 'Ludwig', 'Iggy', 'Roy', 'Morton', 'Inkling-Mädchen', 'Inkling-Junge', 'Link',
  'Bewohner', 'Bewohnerin', 'Melinda', 'Birdo', 'Kamek', 'Mutant-Tyranha', 'Wiggler', 'Diddy Kong', 'Funky Kong', 'Pauline', 'Peachette', 'Mii'];

// Helm: [Grundfarbe, Streifen, Muster]
const league = [
  ['mario', 'Mario', '#d8392f', '#f4f1ea', 'mitte'], ['luigi', 'Luigi', '#2f9e4b', '#f4f1ea', 'mitte'],
  ['peach', 'Peach', '#f08fb8', '#f7d25c', 'krone'], ['daisy', 'Daisy', '#f0922f', '#fbe3a1', 'krone'],
  ['yoshi', 'Yoshi', '#7ccf4d', '#ffffff', 'punkte'], ['toad', 'Toad', '#f4f1ea', '#d8392f', 'punkte'],
  ['koopa', 'Koopa', '#e9c25a', '#3b8f4a', 'schild'], ['bowser', 'Bowser', '#d07a24', '#3f7d3b', 'zacken'],
  ['dk', 'Donkey Kong', '#8a5631', '#e6bf8a', 'schild'], ['wario', 'Wario', '#f2cf35', '#7a3fa0', 'zacken'],
  ['waluigi', 'Waluigi', '#5a3b93', '#f2cf35', 'zacken'],
].map(([id, name, base, stripe, pattern]) => ({ id, name, helmet: { base, stripe, pattern } }));

export const GAMES = { mk8dx: { id: 'mk8dx', name: 'Mario Kart 8 Deluxe', cups, tracks, items, roster, league } };

const trackIndex = new Map(Object.values(GAMES).flatMap(g => g.tracks.map(t => [t.id, t])));
const cupIndex = new Map(Object.values(GAMES).flatMap(g => g.cups.map(c => [c.id, c])));
export const track = id => trackIndex.get(id);
export const cupOf = trackId => cupIndex.get(trackIndex.get(trackId)?.cupId);
export const gameOf = mode => GAMES[mode?.gameId] ?? GAMES.mk8dx;
export const poolOf = mode => mode.tracks?.length ? mode.tracks : gameOf(mode).tracks.map(t => t.id);
