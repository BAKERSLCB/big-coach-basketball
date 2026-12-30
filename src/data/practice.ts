// src/data/practice.ts — weekly practice (#290, docs/specs/basketball-practice.md): what a week adds and
// takes, and the words for how sharp a thing is. What sharpness is worth in a match is the `practice.*` knobs.
export const PRACTICE = {
  /** What the thing practised gains in a week, out of 100. */
  GAIN: 25,
  /** What a Practice Coach on the staff makes of that gain, times (docs/specs/basketball-staff.md). */
  COACH: 1.25,
  /** The share of its sharpness everything else loses in a week. */
  FADE: 0.1,
  /** Faded under this, it is forgotten. */
  FORGOTTEN: 1,
} as const;

/** From this sharp up, the word for it. */
export const SHARP_WORDS: readonly (readonly [from: number, word: string])[] = [
  [90, 'Second nature'], [65, 'Sharp'], [35, 'Getting there'], [1, 'Rusty'], [0, 'New to it'],
];
/** The number as it is shown: whole. */
export const shownSharp = (sharp: number): number => Math.round(sharp);
export const sharpWord = (sharp: number): string => SHARP_WORDS.find(([from]) => shownSharp(sharp) >= from)![1];
