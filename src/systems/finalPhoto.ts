// A small, optional souvenir of the people at the final. The competition and
// its receipts remain the authority for the result, award and progression.
import type { Fixture, GameState, SeasonRecord } from '../core/state';
import { isChampionsSeries } from '../data/championsSeries';
import { completedCompetition, isOpenCupDefinitionId, type CompetitionFixture, type CompetitionInstance } from '../data/competition';
import { competitionRewardOutcomes } from '../data/competitionRewards';
import { completedLeagueFinal } from '../data/leagueCareer';
import { validShirt } from '../data/shirts';
import { matchKits } from '../match/club/kits';
import type { MatchResult, TeamSheet } from '../sim/events';
import { matchActors } from '../sim/matchActors';
import { clubLoopOn } from './clubLoopRules';
import { fixtureBridge, sameFixtureIdentity } from './competitionCalendar';

export interface FinalPlayer { id: string; name: string; shirt: number; appearanceKey?: string; heightCm?: number }
export interface FinalKit { jersey: number; trim: number; shorts: number }
export interface FinalPhoto {
  season: number;
  instanceId: string;
  fixtureId: string;
  kind: 'league' | 'cup' | 'series';
  rivalId: string;
  kit: FinalKit;
  players: FinalPlayer[];
  captainId?: string;
  award?: 'cup' | 'lid' | 'series';
  opponent?: { kit: FinalKit; player: FinalPlayer };
}

export function premiershipArtwork(state: GameState, leagueId: string | undefined): 'cup' | 'lid' {
  const rank = state.competitions?.world?.divisions.find(division => division.id === leagueId)?.rank;
  return rank === 2 && clubLoopOn(state) ? 'lid' : 'cup';
}

/** The last played game, not an earlier round viewed after the title was won. */
export function finalKind(instance: CompetitionInstance, fixture: CompetitionFixture): FinalPhoto['kind'] | undefined {
  if (instance.status !== 'completed' || fixture.status !== 'completed' || fixture.competitionId !== instance.id
    || fixture.result?.decider !== 'score' || fixture.result.winnerId !== instance.winnerId) return;
  if (completedLeagueFinal(instance)?.id === fixture.id) return 'league';
  if (isOpenCupDefinitionId(instance.definition.id)
    && competitionRewardOutcomes(instance, fixture).some(o => o.kind === 'title')) return 'cup';
  if (isChampionsSeries(instance) && !completedCompetition(instance)
    && !instance.fixtures.some(f => f.status === 'completed' && f.round > fixture.round)) return 'series';
  return undefined;
}

function lineup(sheet: TeamSheet, sim: MatchResult): FinalPlayer[] {
  const actor = matchActors(sheet);
  const out = new Set(sim.injuries.filter(i => i.teamId === sheet.clubId).map(i => i.playerId));
  for (const e of sim.events) if (e.kind === 'injury' || e.kind === 'foul-out') out.add(actor(e)?.id);
  return sim.players.filter(p => p.teamId === sheet.clubId && p.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds).flatMap(p => {
      const row = actor(p);
      if (!row?.id || row.id !== p.playerId || out.has(row.id) || !validShirt(p.num)
        || !!sheet.roster?.includes(row) !== p.starter) return [];
      const { id, name, appearanceKey, heightCm } = row;
      return [{ id, name, shirt: p.num, ...(appearanceKey ? { appearanceKey } : {}), ...(heightCm ? { heightCm } : {}) }];
    });
}

function kit({ jersey, trim, shorts }: FinalKit): FinalKit { return { jersey, trim, shorts }; }

function photos(state: GameState): FinalPhoto[] {
  return Array.isArray(state.finalPhotos) ? state.finalPhotos.filter(p => validPhoto(p) && p.rivalId !== state.clubId) : [];
}

/** Called at the single accepted-result boundary, including headless matches.
 * Use the actual box and frozen sheets before any rollover or transfer. */
export function finalPhotoPatch(state: GameState, bridge: Fixture, home: TeamSheet, away: TeamSheet, sim: MatchResult): Pick<GameState, 'finalPhotos'> {
  const instance = state.competitions?.instances.find(i => i.id === bridge.competitionId && i.season === state.season);
  const fixture = instance?.fixtures.find(f => f.id === bridge.id);
  if (!instance || !fixture || !sameFixtureIdentity(bridge, fixtureBridge({ instance, fixture }))
    || home.clubId !== fixture.homeId || away.clubId !== fixture.awayId
    || ![home.clubId, away.clubId].includes(state.clubId)
    || sim.homeScore !== fixture.result?.homeScore || sim.awayScore !== fixture.result.awayScore) return {};
  const kind = finalKind(instance, fixture);
  if (!kind) return {};
  const old = photos(state);
  if (old.some(p => p.season === instance.season && p.kind === kind)) return {};
  const won = fixture.result.winnerId === state.clubId;
  const ours = home.clubId === state.clubId ? home : away;
  const theirs = ours === home ? away : home;
  const kits = matchKits(home, away);
  const players = lineup(ours, sim);
  if (!players.length) return {};
  const captain = won && ours.roster?.some(p => p.id === ours.captain) && players.find(p => p.id === ours.captain);
  const opponent = !won && lineup(theirs, sim)[0];
  const division = state.competitions?.world?.divisions.find(d => d.instanceId === instance.id);
  const award = kind === 'league' ? premiershipArtwork(state, division?.id) : kind;
  const photo: FinalPhoto = {
    season: instance.season, instanceId: instance.id, fixtureId: fixture.id, kind, rivalId: theirs.clubId,
    kit: kit(ours === home ? kits.home : kits.away),
    players: captain ? [captain, ...players.filter(p => p !== captain).slice(0, 4)] : players.slice(0, won ? 4 : 3),
    ...(captain ? { captainId: captain.id } : {}),
    ...(won ? { award } : {}),
    ...(opponent ? { opponent: { player: opponent, kit: kit(ours === home ? kits.away : kits.home) } } : {}),
  };
  return validPhoto(photo) ? { finalPhotos: [...old, photo] } : {};
}

// Omit a damaged optional picture without making a legacy career unplayable.
const text = (v: unknown) => typeof v === 'string' && !!v.trim();
const validKit = (k: FinalKit) => k && [k.jersey, k.trim, k.shorts].every(c => Number.isInteger(c) && c >= 0 && c <= 0xffffff);
const validPlayer = (p: FinalPlayer) => p && text(p.id) && text(p.name) && validShirt(p.shirt)
  && (p.appearanceKey === undefined || text(p.appearanceKey)) && (p.heightCm === undefined || Number.isFinite(p.heightCm));
function validPhoto(p: FinalPhoto): boolean {
  return !!p && Number.isSafeInteger(p.season) && p.season > 0 && text(p.instanceId) && text(p.fixtureId) && text(p.rivalId)
    && ['league', 'series', 'cup'].includes(p.kind) && validKit(p.kit)
    && Array.isArray(p.players) && p.players.length > 0 && p.players.length <= (p.captainId ? 5 : p.award ? 4 : 3)
    && p.players.every(validPlayer)
    && new Set(p.players.map(a => a.id)).size === p.players.length
    && new Set(p.players.map(a => a.shirt)).size === p.players.length
    && (p.captainId === undefined || (!!p.award && p.players[0]!.id === p.captainId))
    && (p.award === undefined || (p.kind === 'league' ? p.award === 'lid' || p.award === 'cup' : p.kind === p.award))
    && (p.opponent === undefined || (!p.award && !!p.opponent && validPlayer(p.opponent.player)
      && !p.players.some(a => a.id === p.opponent?.player.id) && validKit(p.opponent.kit)));
}

export function fixturePhoto(state: GameState, instance: CompetitionInstance, fixture: CompetitionFixture): FinalPhoto | undefined {
  const kind = finalKind(instance, fixture);
  if (!kind) return;
  const matches = photos(state).filter(p => p.season === instance.season && p.instanceId === instance.id
    && p.kind === kind && p.fixtureId === fixture.id && !!p.award === (fixture.result?.winnerId === state.clubId)
    && [state.clubId, p.rivalId].every(id => id === fixture.homeId || id === fixture.awayId));
  return matches.length === 1 ? matches[0] : undefined;
}

/** Current squads and later shirt allocations have no part in a season review. */
export function reviewPhotos(state: GameState, entry: SeasonRecord): Partial<Record<FinalPhoto['kind'], FinalPhoto>> {
  const out: Partial<Record<FinalPhoto['kind'], FinalPhoto>> = {};
  const { final, championsSeries: series } = entry.league ?? {};
  const rows = photos(state).filter(p => p.season === entry.season);
  for (const p of rows) {
    if (rows.filter(r => r.kind === p.kind).length !== 1) continue;
    const won = !!p.award;
    if (p.kind === 'league' && final && entry.league?.instanceId === p.instanceId && final.fixtureId === p.fixtureId
      && [state.clubId, p.rivalId].every(id => id === final.homeId || id === final.awayId)
      && final.result.decider === 'score' && entry.premiership === won && final.result.winnerId === (won ? state.clubId : p.rivalId)) out.league = p;
    if (p.kind === 'series' && series?.rivalId === p.rivalId && (won ? series.wins : series.losses) === 2) out.series = p;
    if (p.kind === 'cup' && state.competitionRewards.some(r => r.season === p.season && r.instanceId === p.instanceId
      && r.fixtureId === p.fixtureId && r.status === 'settled' && r.resolution.kind === 'result'
      && [state.clubId, p.rivalId].every(id => id === r.homeId || id === r.awayId)
      && r.resolution.result.decider === 'score' && r.resolution.result.winnerId === (won ? state.clubId : p.rivalId)
      && r.receipts.some(a => a.kind === 'honour' && a.clubId === (won ? state.clubId : p.rivalId)))) out.cup = p;
  }
  return out;
}
