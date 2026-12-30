// src/match/hoops/practice.ts — how well a side knows what it runs (docs/specs/basketball-practice.md): a
// number from 0 to 100 for each offence, defence and set play, on its sheet. The match knows nothing of the
// weeks that made it. Nought, or a sheet without it, plays as if there were no practice; no dice are added.
import { otherSide, type Side } from './court';
import { HOOPS } from './knobs';
import { PLAY_IDS, type PlayId } from './plays/book';
import { playOn } from './plays/where';
import type { HoopsState } from './state';
import { DEFENCES, OFFENCES, type Defence, type Offence } from './tactics';

/** One thing a side can practise. */
export type Practised = Offence | Defence | PlayId;
export const PRACTISED: readonly Practised[] = [...OFFENCES, ...DEFENCES, ...PLAY_IDS];
/** As sharp as it gets. */
export const SHARPEST = 100;
/** What a side is sharp at, 0 to `SHARPEST`; what is left out is at nought. */
export type Sharpness = Readonly<Partial<Record<Practised, number>>>;

/** How sharp `side` is at `id`, 0 to 1. */
const sharpAt = (st: HoopsState, side: Side, id: Practised): number => (st.teams[side].sharp?.[id] ?? 0) / SHARPEST;

/** How much better the side with the ball knows its offence than the other knows its defence, `-guard` to 1. */
const edge = (st: HoopsState): number =>
  sharpAt(st, st.offence, st.plan[st.offence].offence) - HOOPS.practice.guard * sharpAt(st, otherSide(st.offence), st.plan[otherSide(st.offence)].defence);

/** Points of make % on its shots, and of % on its passes getting there. */
export const practisedShot = (st: HoopsState): number => HOOPS.practice.shot * edge(st);
export const practisedPass = (st: HoopsState): number => HOOPS.practice.pass * edge(st);

/** Points of make % on a shot the set play that is on has made, a lob among them. */
export function practisedPlay(st: HoopsState): number {
  const run = playOn(st);
  return run?.on ? HOOPS.practice.play * sharpAt(st, st.offence, run.id) : 0;
}
