import { afterEach, describe, expect, it, vi } from 'vitest';
import { installClubHoopers } from '../../src/art/clubHoopers';
import { drawFinalFrame, FINAL_FRAME } from '../../src/art/finalPhoto';
import { bus } from '../../src/core/events';
import { buildChampionsSeries } from '../../src/data/championsSeries';
import { careerScore } from '../../src/systems/careerScore';
import { leagueFixtureView } from '../../src/systems/leagueSeasonView';
import { runMatch } from '../../src/match/club/match';
import { initMatchReport } from '../../src/ui/screens/matchReport';
import { MATCH_ACTIVE_CLASS } from '../../src/ui/updatePrompt';
import { competitions, progress } from '../data/leagueCareerFixtures';
import { buildNewGameState, loadState } from '../../src/core/state';
import type { FinalPhoto } from '../../src/systems/finalPhoto';
import { finalStage } from '../../src/ui/honoursArt';
import { openSeasonReview } from '../../src/ui/screens/seasonReview';
import { initCareerCelebration, revealSeasonMoment } from '../../src/ui/seasonCelebration';
import { stubDocument, type StubNode } from './stubDom';

function photo(): FinalPhoto {
  return { kind: 'league', season: 1, instanceId: 'local:1', fixtureId: 'last', rivalId: 'rival',
    award: 'lid', captainId: 'p0', kit: { jersey: 0x448899, trim: 0xfefefe, shorts: 0x334455 },
    players: Array.from({ length: 5 }, (_, i) => ({ id: 'p' + i, shirt: 42 + i, name: 'X' + i, heightCm: i ? 183 : 211 })),
  };
}

describe('the honours stage (#235)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(['lid', 'cup', 'series'] as const)('the %s rises in both hands, stays in frame and settles once', award => {
    const cast = { ...photo(), award };
    const last = drawFinalFrame(cast, FINAL_FRAME);
    const first = drawFinalFrame(cast, 0);
    const crown = (p: typeof last) => Math.floor(p.data.findIndex((v, i) => i % 4 === 3 && !!v) / (4 * p.w));
    expect(crown(first) - crown(last)).toBeGreaterThan(15);
    expect(crown(last)).toBeGreaterThan(1);
    expect(drawFinalFrame(cast, FINAL_FRAME).data.every((v, i) => v === last.data[i])).toBe(true);
    cast.players[0]!.shirt = 76;
    expect(drawFinalFrame(cast, FINAL_FRAME).data.some((v, i) => v !== last.data[i])).toBe(true);
  });

  it('the opponent nods to the seated finalist, with neither trophy nor confetti', () => {
    const p = photo();
    delete p.captainId;
    delete p.award;
    p.players.length = 3;
    p.opponent = { player: { id: 'rival1', shirt: 88, name: 'R. Singh' }, kit: p.kit };
    const last = drawFinalFrame(p, FINAL_FRAME);
    expect(drawFinalFrame(p, 0).data.some((v, i) => v !== last.data[i])).toBe(true);
    stubDocument();
    installClubHoopers();
    const stage = finalStage(p) as unknown as StubNode;
    expect(stage.getAttribute('data-final-scene')).toBe('regroup');
    expect(stage.getAttribute('data-final-opponent')).toBe('rival1');
    expect(stage.querySelector('[data-honour-confetti]')).toBeNull();
    expect(stage.querySelector('[data-honour-art]')).toBeNull();
  });

  it('saves the first series lift for the existing completion card even when settlement is already visible', () => {
    stubDocument();
    installClubHoopers();
    const state = buildNewGameState('Waterside', 89);
    const c = competitions();
    c.leagueCareer = progress();
    state.competitions = c;
    const series = buildChampionsSeries(c.instances[0]!, 'player', 'rival', false);
    c.instances.push(series);
    const [one, two, third] = series.fixtures;
    one!.status = two!.status = series.status = 'completed';
    series.winnerId = 'player';
    one!.result = { homeScore: 40, awayScore: 28, winnerId: 'player', decider: 'score' };
    two!.result = { homeScore: 22, awayScore: 31, winnerId: 'player', decider: 'score' };
    third!.status = 'cancelled';
    state.finalPhotos = [{ ...photo(), kind: 'series', award: 'series', instanceId: series.id, fixtureId: two!.id }];
    state.careerCompletion = { season: 1, week: two!.slot!, rivalId: 'rival', seriesLosses: 0, ...careerScore(state, 1, 0) };
    loadState(state);
    const fixture = leagueFixtureView(series, two!).bridge;
    const side = (clubId: string) => ({ clubId, name: clubId, colors: ['#662277', '#ffee33'] as [string, string],
      attack: 60, defense: 60, shooting: 60, fitness: 60 });
    const result = { ...runMatch(side('rival'), side('player'), { seed: 11 }), ...two!.result };
    const offMatch = initMatchReport(), offCareer = initCareerCelebration();
    const body = document.body as unknown as StubNode;
    try {
      body.classList.add(MATCH_ACTIVE_CLASS);
      bus.emit('match:committed', { fixture, result });
      expect(body.querySelector('[data-finals-result]')?.words()).toContain('Title won!');
      expect(body.querySelector('[data-final-scene]')).toBeNull();
      expect(body.querySelector('[data-season-confetti]')).toBeNull();
      body.classList.remove(MATCH_ACTIVE_CLASS);
      bus.emit('career:completed', state.careerCompletion);
      expect(body.querySelectorAll('[data-honour-art="series"]')).toHaveLength(1);
      expect(body.querySelector('[data-honour-captain]')?.getAttribute('data-honour-shirt')).toBe('42');
    } finally { offMatch(); offCareer(); }
  });

  it('reduced motion and a reopened review keep a single static award in the original kit', () => {
    stubDocument();
    installClubHoopers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const p = photo();
    const stage = finalStage(p, true);
    revealSeasonMoment(stage);
    expect(stage.classList.contains('nrl-season-reveal')).toBe(false);
    const entry = { season: 1, ladderPosition: 2, premiership: true, league: {
      closeId: 'close:1', leagueId: 'local', instanceId: 'local:1', startInterval: 0, endingInterval: 25,
      slotCount: 25, fieldSize: 8, regularRounds: 14, finalsSize: 4, championId: 'player',
      final: { fixtureId: 'last', homeId: 'rival', awayId: 'player',
        result: { winnerId: 'player', homeScore: 51, awayScore: 52, decider: 'score' as const } },
    } };
    const state = buildNewGameState('Waterside', 89);
    state.competitions = competitions();
    state.competitions.leagueCareer = progress();
    entry.league.leagueId = state.competitions.world!.divisions.find(d => d.rank === 2)!.id;
    state.history = [entry];
    state.finalPhotos = [p];
    loadState(state);
    for (let i = 0; i < 2; i++) {
      const root = openSeasonReview(entry) as unknown as StubNode;
      expect(root.querySelectorAll('[data-honour-art]')).toHaveLength(1);
      expect(root.querySelector('[data-honour-art="lid"]')).not.toBeNull();
      expect(root.querySelector('[data-honour-captain]')?.getAttribute('data-honour-shirt')).toBe('42');
      expect(root.querySelector('[data-season-revealed]')).toBeNull();
      expect(root.words()).toContain('X0');
      expect(root.words()).toContain('The Big Tin Lid');
    }
  });
});
