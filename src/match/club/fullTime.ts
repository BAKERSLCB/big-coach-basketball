// src/match/club/fullTime.ts — how long the picture stays on the court once a club match is over,
// before the full-time card covers it.

/** The winners celebrate this long, ms. */
export const FULL_TIME_MS = 1600;
/** With the bench running on for a late winner (view/ending.ts): they take up to a second and a half to get there, and then it is their moment. */
export const RUSH_MS = 3200;

export const fullTimeBeat = (rushing: boolean): number => (rushing ? RUSH_MS : FULL_TIME_MS);
