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

// Alle Figuren: [Name, Hauptfarbe, Zweitfarbe, Kürzel]. Farbe und Kürzel bilden das Profilbild.
const characters = [
  ['Mario', '#d8302a', '#2b56b8', 'Ma'], ['Luigi', '#2f9e45', '#27408f', 'Lu'], ['Peach', '#f48fbd', '#f7d25c', 'Pe'], ['Daisy', '#f28a1e', '#fff0c2', 'Da'],
  ['Rosalina', '#7fd3e3', '#f6eaa0', 'Ro'], ['Tanuki-Mario', '#a8642f', '#e23b30', 'TM'], ['Katzen-Peach', '#f7a8c9', '#ffffff', 'KP'],
  ['Yoshi', '#6cc93f', '#ffffff', 'Yo'], ['Toad', '#f4f1ea', '#d8302a', 'To'], ['Koopa', '#e9c45a', '#36913f', 'Ko'], ['Shy Guy', '#c62f35', '#f4f1ea', 'SG'],
  ['Lakitu', '#f3d256', '#f4f1ea', 'La'], ['Toadette', '#f06ea9', '#ffffff', 'Te'], ['König Buu Huu', '#eef0f7', '#8a5ac8', 'KB'],
  ['Baby Mario', '#ec5a50', '#9cc4f2', 'BM'], ['Baby Luigi', '#5fbf6d', '#9cc4f2', 'BL'], ['Baby Peach', '#f9b9d3', '#ffffff', 'BP'], ['Baby Daisy', '#f9b45c', '#ffffff', 'BD'], ['Baby Rosalina', '#a9e4ec', '#ffffff', 'BR'],
  ['Metall-Mario', '#8d99a3', '#dfe6ea', 'MM'], ['Gold-Mario', '#e2b021', '#fff3b0', 'GM'], ['Rosagold-Peach', '#e3a08f', '#ffd9cc', 'RP'],
  ['Wario', '#f2cb2e', '#7a3fa0', 'Wa'], ['Waluigi', '#5b3a96', '#f2cb2e', 'Wl'], ['Donkey Kong', '#83502c', '#e0342c', 'DK'], ['Bowser', '#3f8a3a', '#f08a24', 'Bo'],
  ['Knochentrocken', '#d9d6c6', '#6f7d8c', 'Kt'], ['Bowser Jr.', '#7cbf4b', '#f08a24', 'BJ'], ['Knochen-Bowser', '#8c8674', '#d13a2e', 'KW'],
  ['Lemmy', '#f5c234', '#e8559a', 'Le'], ['Larry', '#3fa7e0', '#ffffff', 'Ly'], ['Wendy', '#ef5f9f', '#f7d25c', 'We'], ['Ludwig', '#2f5fc4', '#8fd0f5', 'Lw'],
  ['Iggy', '#5fcf4a', '#2b2f33', 'Ig'], ['Roy', '#d94a94', '#8d5ac0', 'Ry'], ['Morton', '#4a4a4f', '#f4f1ea', 'Mo'],
  ['Inkling-Mädchen', '#ff7a1a', '#2b2f33', 'IM'], ['Inkling-Junge', '#2d6bff', '#2b2f33', 'IJ'], ['Link', '#3c8d5a', '#e6cf7a', 'Li'],
  ['Bewohner', '#d9553f', '#7a4a2a', 'Bw'], ['Bewohnerin', '#e58aa0', '#7a4a2a', 'Bn'], ['Melinda', '#f0cf57', '#3f9f6a', 'Me'],
  ['Birdo', '#f36fb0', '#e23b30', 'Bi'], ['Kamek', '#3f6fd0', '#ffffff', 'Ka'], ['Mutant-Tyranha', '#d8382f', '#57b34a', 'MT'], ['Wiggler', '#f0b429', '#e2622a', 'Wi'],
  ['Diddy Kong', '#a9683a', '#e0342c', 'DD'], ['Funky Kong', '#9a5f34', '#4fa8e0', 'FK'], ['Pauline', '#c4203c', '#4a2430', 'Pa'], ['Peachette', '#f7b7d6', '#d8302a', 'Pt'], ['Mii', '#46b3e6', '#ffffff', 'Mi'],
].map(([name, color, accent, short]) => ({ name, color, accent, short }));

export const GAMES = { mk8dx: { id: 'mk8dx', name: 'Mario Kart 8 Deluxe', cups, tracks, items, characters } };

const trackIndex = new Map(Object.values(GAMES).flatMap(g => g.tracks.map(t => [t.id, t])));
const cupIndex = new Map(Object.values(GAMES).flatMap(g => g.cups.map(c => [c.id, c])));
export const track = id => trackIndex.get(id);
export const cupOf = trackId => cupIndex.get(trackIndex.get(trackId)?.cupId);
const characterIndex = new Map(Object.values(GAMES).flatMap(g => g.characters.map(c => [c.name, c])));
export const character = name => characterIndex.get(name);
export const gameOf = mode => GAMES[mode?.gameId] ?? GAMES.mk8dx;
export const poolOf = mode => mode.tracks?.length ? mode.tracks : gameOf(mode).tracks.map(t => t.id);
