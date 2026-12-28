// Der Ligastand wird ausschließlich aus der Rennfolge abgeleitet. Eine Korrektur ändert ein
// Rennen und spielt die Folge neu ab, so sind alle späteren Werte zwangsläufig konsistent.
import { newRating, rateRace, resetRating, uncertainty } from './mmr.js';
import { speedOf, teamIndex, teamsError } from './mods.js';
import { rankSteps, stepIndex } from './ranks.js';

export class League {
  constructor({ playerIds, ranked = playerIds, modes, seasons, settings }) {
    this.playerIds = playerIds;
    this.ranked = ranked; // ohne ausgeschiedene Fahrer
    this.settings = settings;
    this.modes = new Map(modes.map(m => [m.id, m]));
    this.seasons = new Map(seasons.map(s => [s.id, s]));
    this.steps = rankSteps(settings.ranks);
    this.boards = new Map();   // modeId -> { players: Map, seasonNo }
    this.history = new Map();  // raceId -> Map(playerId -> Bewertung)
    this.trackBook = new Map(); // "modus|spieler|strecke" -> { n, residual, votes }
  }

  static build(data) {
    const league = new League(data);
    for (const race of data.races) league.apply(race);
    const current = data.seasons.find(s => !s.endedAt);
    if (current) for (const mode of data.modes) league.enterSeason(mode.id, current);
    return league;
  }

  rules(modeId) { return { ...this.settings.mmr, ...(this.modes.get(modeId)?.mmr ?? {}) }; }

  board(modeId) {
    if (!this.boards.has(modeId)) {
      const rules = this.rules(modeId);
      const players = new Map(this.playerIds.map(id => [id, {
        rating: newRating(rules), games: 0, rank: stepIndex(rules.start, this.steps),
        peak: rules.start, peakRank: stepIndex(rules.start, this.steps), last: 0,
      }]));
      this.boards.set(modeId, { players, seasonNo: 0 });
    }
    return this.boards.get(modeId);
  }

  enterSeason(modeId, season) {
    const board = this.board(modeId);
    if (!season || season.no <= board.seasonNo) return;
    board.seasonNo = season.no;
    if (season.keep === 1) return;
    const rules = this.rules(modeId);
    for (const p of board.players.values()) {
      p.rating = resetRating(p.rating, season.keep, rules);
      p.rank = stepIndex(p.rating.mmr, this.steps);
      p.last = 0;
    }
  }

  apply(race) {
    this.enterSeason(race.modeId, this.seasons.get(race.seasonId));
    const { players } = this.board(race.modeId);
    const rules = this.rules(race.modeId);
    const rated = rateRace(race.results.map(r => ({ id: r.p, pos: r.pos, rating: players.get(r.p).rating, team: race.teams ? teamIndex(race.teams, r.p) : undefined })), rules);
    const entry = new Map();
    for (const r of rated) {
      const p = players.get(r.id);
      const rankBefore = p.rank;
      p.rating = r.rating;
      p.games++;
      // Letzte Änderung: ein Turnier zählt als Ganzes
      p.last = race.tournamentId && race.tournamentId === p.lastTournament ? p.last + r.delta : r.delta;
      p.lastTournament = race.tournamentId;
      p.rank = stepIndex(r.after, this.steps);
      p.peak = Math.max(p.peak, r.after);
      p.peakRank = Math.max(p.peakRank, p.rank);
      const { rating, ...row } = r;
      entry.set(r.id, { ...row, rankBefore, rankAfter: p.rank });
      const book = this.book(race.modeId, r.id, race.trackId);
      book.n++;
      book.residual += r.residual;
    }
    for (const v of race.votes) this.book(race.modeId, v.p, v.trackId).votes++;
    this.history.set(race.id, entry);
    return entry;
  }

  book(modeId, playerId, trackId) {
    const key = `${modeId}|${playerId}|${trackId}`;
    if (!this.trackBook.has(key)) this.trackBook.set(key, { n: 0, residual: 0, votes: 0 });
    return this.trackBook.get(key);
  }

  player(modeId, id) {
    const p = this.board(modeId).players.get(id);
    return { ...p, id, mmr: p.rating.mmr, step: this.steps[p.rank], peakStep: this.steps[p.peakRank], rd: uncertainty(p.rating, this.rules(modeId)) };
  }

  /** Gesamtwert: nach Rennen gewichteter Schnitt der Modus-MMR. Beeinflusst selbst keine Bewertung. */
  overall(id) {
    let games = 0, sum = 0, peak = -Infinity, peakRank = 0, last = 0;
    for (const { players } of this.boards.values()) {
      const p = players.get(id);
      if (!p.games) continue;
      games += p.games;
      sum += p.games * p.rating.mmr;
      peak = Math.max(peak, p.peak);
      peakRank = Math.max(peakRank, p.peakRank);
      last = p.last;
    }
    const mmr = games ? sum / games : this.settings.mmr.start;
    const rank = stepIndex(mmr, this.steps);
    return { id, mmr, games, last, step: this.steps[rank], peak: games ? peak : mmr, peakStep: this.steps[games ? peakRank : rank], rd: null };
  }

  standings(modeId, ids = this.ranked) {
    return ids.map(id => (modeId ? this.player(modeId, id) : this.overall(id)))
      .sort((a, b) => (b.games > 0) - (a.games > 0) || b.mmr - a.mmr); // wer noch nicht gefahren ist, steht hinten
  }
}

/** Prüft ein Rennen vor dem Speichern. Gibt null oder eine Fehlermeldung zurück. */
export function raceError(race, { playerIds, trackIds }) {
  const n = race.results.length;
  if (n < 2 || n > 12) return 'Ein Rennen braucht 2 bis 12 Teilnehmer.';
  if (new Set(race.results.map(r => r.p)).size !== n) return 'Ein Teilnehmer ist doppelt eingetragen.';
  if (race.results.some(r => !playerIds.includes(r.p))) return 'Unbekannter Teilnehmer.';
  const places = race.results.map(r => r.pos).sort((a, b) => a - b);
  if (places.some((p, i) => p !== i + 1)) return `Die Plätze 1 bis ${n} müssen genau einmal vergeben sein.`;
  if (!trackIds.includes(race.trackId)) return 'Unbekannte Strecke.';
  if (race.speed && !speedOf(race.speed)) return 'Unbekannte Geschwindigkeit.';
  return race.teams ? teamsError(race.teams, race.results.map(r => r.p)) : null;
}
