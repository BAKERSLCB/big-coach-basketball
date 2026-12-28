import { createNewGame,type GameState } from '../src/core/state';
import { DEV_TEST_PREFIX } from '../src/core/storageKeys';
import { setCareerNamespace } from '../src/core/storage/local';
import { AU_CAREER_PROFILE } from '../src/content/career/au';
import { createOpenCupOffer } from '../src/systems/openCupEntry';
import { competitionLadder } from '../src/systems/competitionCalendar';
import { previewLeagueEntry,acceptLeagueEntry } from '../src/systems/leagueEntry';
import { closeLeagueSeason } from '../src/systems/leagueCareer';
import { prepareDivisionFinals,setupStructuralDivisionCareer } from '../src/systems/divisionCareer';
import { matchIdentity } from '../src/systems/homeCourt';
import { migrateState } from '../src/core/save';
import { writeFileSync } from 'node:fs';
// Reuse the controlled result method from tests/systems/leagueEntry.test.ts.
async function initial() {
  setCareerNamespace(DEV_TEST_PREFIX);
  createNewGame('Glass House Mountains', 573);
  const profile = AU_CAREER_PROFILE;
  const state = structuredClone(setupStructuralDivisionCareer(profile, 573, undefined, { enterOpenCup: false }));
  const c = state.competitions!;
  c.leagueCareer = {
    version: 1, scheduleSeed: 573, clubId: state.clubId, phase: 'initial-choice',
    access: [{ leagueId: profile.startingDivisionId }], initialFields: Object.fromEntries(c.world!.divisions.map(d =>
      [d.id, c.instances.find(i => i.id === d.instanceId)!.entrantIds.slice()]))
  };
  return state;
}
function preview(s: GameState, id = s.competitions!.world!.profile.startingDivisionId) {
  const r = previewLeagueEntry(s, id);
  if (!r.ok) throw new Error(r.message);
  return r.preview;
}
function accept(s: GameState, id?: string) {
  const result = acceptLeagueEntry(s, preview(s, id));
  if (!result.ok) throw new Error(result.message);
  return result.state;
}
// Controlled sporting results, using the production bracket, standings and
// close owners. The regional integration cases below play the actual matches.
function settleWithTitle(active: GameState, win: boolean, bottomClubId?: string): GameState {
  let s = structuredClone(active);
  // Give each preseason a playable roster in this test fixture, without running
  // the player's contract UI. Every resulting state goes through migrateState.
  for (const p of s.squad) if (p.deal) {
    p.deal.startSeason = s.season;
    p.deal.endSeason = s.season + 1;
    p.contractWeeks = 54;
  }
  // This main-league-only fixture skips from opening day to the finals.
  // Model a migrated season with its cup registration window already missed.
  delete s.competitions!.openCupEntry;
  s = createOpenCupOffer({...s, week: 7});
  const c = s.competitions!;
  const current = () => s.competitions!.instances.filter(i => i.season === s.season);
  const play = (f: typeof c.instances[number]['fixtures'][number], winner: string) => {
    f.status = 'completed';
    f.result = { homeScore: f.homeId === winner ? 12 : 0, awayScore: f.awayId === winner ? 12 : 0, winnerId: winner, decider: 'score' };
  };
  for (const i of current()) {
    if (i.definition.format.kind !== 'league') {
      i.status = 'withdrawn'; for (const f of i.fixtures) f.status = 'cancelled';
      continue;
    }
    for (const f of i.fixtures) play(f, f.homeId === bottomClubId ? f.awayId : f.awayId === bottomClubId ? f.homeId
      : f.awayId === s.clubId ? s.clubId : f.homeId);
    i.status = 'active';
  }
  for (let round = 1; round <= 2; round++) {
    s.week = current().find(i => i.definition.format.kind === 'league')!.definition.stages[1]!.slotIds![round - 1]!;
    s.competitions!.calendar!.elapsedIntervals = c.leagueCareer!.accepted!.startInterval + s.week - 1;
    s = prepareDivisionFinals(s);
    for (const i of current().filter(i => i.definition.format.kind === 'league')) {
      const finals = i.fixtures.filter(f => f.stageId === i.definition.stages[1]!.id && f.round === round);
      for (const f of finals) {
        const playing = f.homeId === s.clubId || f.awayId === s.clubId;
        const winner = playing ? (win || round === 1 ? s.clubId : f.homeId === s.clubId ? f.awayId : f.homeId) : f.homeId;
        play(f, winner);
      }
      if (round === 2) { i.status = 'completed'; i.winnerId = finals[0]!.result!.winnerId!; }
    }
  }
  const own = current().find(i => i.definition.format.kind === 'league' && i.entrantIds.includes(s.clubId))!;
  s.league.ladder = competitionLadder(own);
  const closed = closeLeagueSeason(s);
  if(closed.competitions!.leagueCareer!.phase!=='next-season-choice')throw new Error('Did not close '+s.season);
  return closed;
}

let state = await initial();
const ids = state.competitions!.world!.divisions.map(d => d.id);
for(const [index,rank] of [0,1,1,1,1,1,1,2].entries()){
  const active=accept(state,ids[rank]);
  const reloaded=migrateState(JSON.parse(JSON.stringify(active)));
  if(!reloaded.ok) throw Error(reloaded.message);
  const identity=matchIdentity(reloaded.state,{round:1,homeId:state.clubId,awayId:'rival-scorpions'});
  console.log({index,rank,players:reloaded.state.squad.length,name:identity.home.name,titles:identity.titles.map(t=>[t.season,t.name])});
  writeFileSync('../fixtures/titles-'+index+'.json',JSON.stringify(identity,null,2));
  writeFileSync('../fixtures/state-'+index+'.json',JSON.stringify(reloaded.state));
  state=settleWithTitle(reloaded.state,true);
}
