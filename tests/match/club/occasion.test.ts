// The card before the tip says which match it is, and a title match looks like one.
import { afterEach, expect, it, vi } from 'vitest';
import type { CompetitionInstance } from '../../../src/data/competition';
import { buildChampionsSeries } from '../../../src/data/championsSeries';
import { cupDefinition } from '../../../src/data/openCupEntry';
import { matchOccasion, occasionOf } from '../../../src/match/club/occasion';
import type { ScoutReport } from '../../../src/match/hoops/insight/scout';
import { ScoutCard } from '../../../src/match/hoops/view/scoutCard';
import { currentCalendarFixtures, fixtureBridge } from '../../../src/systems/competitionCalendar';
import { leagueSlotState } from '../../helpers/leagueSlot';
import { stubDocument, type StubNode } from '../../ui/stubDom';

afterEach(() => vi.unstubAllGlobals());

const leagueOf = (instances: readonly CompetitionInstance[], id: string) => instances.find(i => i.definition.id.endsWith(id))!;

it('names a league round, its finals, the Cup and the Champions Series', async () => {
  const { competitions } = await leagueSlotState();
  const local = leagueOf(competitions!.instances, ':au-local');
  const [round] = local.fixtures;
  expect(occasionOf(local, { ...round!, round: 11, slot: 20 })).toEqual({ when: 'Week 20', what: 'Local League · round 11', final: false });
  const finals = local.definition.stages.filter(s => s.kind === 'knockout');
  const at = (left: number) => {
    let back = left;
    for (const s of [...finals].reverse()) {
      if (back < s.rounds) return { ...round!, stageId: s.id, round: s.rounds - back, slot: 24 - left };
      back -= s.rounds;
    }
    throw new Error('No such final');
  };
  expect(occasionOf(local, at(0))).toEqual({ when: '', what: 'Local League Grand Final', final: true });
  expect(occasionOf(local, at(1))).toEqual({ when: 'Week 23', what: 'Local League Semi Final', final: false });

  const cup = { ...local, definition: cupDefinition(competitions!) };
  const tie = (n: number) => occasionOf(cup, { ...round!, stageId: 'cup', round: n, slot: 4 + 3 * n });
  expect(tie(2)).toEqual({ when: 'Week 10', what: 'Open Cup · round 2', final: false });
  expect(tie(4)).toEqual({ when: 'Week 16', what: 'Open Cup Semi Final', final: false });
  expect(tie(5)).toEqual({ when: '', what: 'Open Cup Final', final: true });

  const series = buildChampionsSeries(leagueOf(competitions!.instances, ':au-premier'), 'a', 'b', false);
  expect(occasionOf(series, series.fixtures[2]!)).toEqual({ when: 'Week 4', what: 'Champions Series · Game 3', final: true });
});

it('reads the match about to be played from the career', async () => {
  const state = await leagueSlotState();
  const next = currentCalendarFixtures(state).find(f => f.fixture.homeId === state.clubId || f.fixture.awayId === state.clubId)!;
  expect(matchOccasion(state, fixtureBridge(next))).toEqual({ when: `Week ${next.fixture.slot}`, what: 'Trial', final: false });
});

it('puts it at the top of the card, and marks a final', () => {
  stubDocument();
  const root = document.body as unknown as StubNode;
  const card = new ScoutCard('Reds', {} as ScoutReport, () => {});
  card.occasion({ when: '', what: 'Local League Grand Final', final: true });
  const bill = root.querySelector('.ht-card')!.children[0]!;
  expect(bill.textContent).toBe('Local League Grand Final');
  expect(bill.getAttribute('data-occasion')).toBe('final');
  card.destroy();
});
