// The Vision mechanic — the heart of the game.
//
// Phase 1 scope: a single hardcoded NPC (Hira) with one hardcoded future.
// This module owns the *tunables*, the NPC/power/ledger *data*, and the pure
// helper functions. The per-frame state machine that drives the timings lives
// in the engine; the authoritative phase + consequences live in the store.

import type { LedgerEntry, Power } from '../store/types';

// --- Timings & thresholds -------------------------------------------------
/** Seconds of holding E required to fully "touch" an NPC. */
export const HOLD_DURATION = 1.5;
/** Seconds for a partial (released-early) hold to decay back to zero. */
export const HOLD_RELEASE = 0.6;
/** World-unit radius within which an NPC can be touched. */
export const INTERACT_RANGE = 2.6;
/** Exponential smoothing rate as the vision ramps up. */
export const ENTER_LAMBDA = 6.0;
/** Exponential smoothing rate as the vision ramps back down. */
export const EXIT_LAMBDA = 5.0;
/** Seconds the future cinematic plays before freezing on its final frame. */
export const CINEMATIC_DURATION = 5.0;
/** Intensity at which the three choices appear (shard has materialized). */
export const OPTIONS_REVEAL_AT = 0.82;
/** Time-slow factor at full vision intensity (0.2x per the brief). */
export const VISION_TIME_SCALE = 0.2;
/** Chance that Witness quietly weakens the NPC's future. */
export const WITNESS_WEAKEN_CHANCE = 0.3;

// --- The one hardcoded NPC ------------------------------------------------
export interface NpcDef {
  id: string;
  name: string;
  age: number;
  occupation: string;
  /** Position on the ground plane (XZ). */
  position: { x: number; z: number };
}

export const HIRA: NpcDef = {
  id: 'hira',
  name: 'Hira Sultana',
  age: 14,
  occupation: 'Sold mangoes on the corner of Burns Road.',
  position: { x: 4.5, z: -3 },
};

/** The placeholder power token granted when her future is Taken. */
export const FLIGHT_POWER: Power = {
  id: 'flight-hira',
  name: 'Flight',
  sourceName: HIRA.name,
  lostFuture: "Would have been Pakistan's first female combat pilot.",
  description: 'Lift off the ground and glide across gaps.',
};

/** Consequence keys written to worldState.consequences. */
export const CONSEQUENCE = {
  hiraRemoved: 'hira_future_taken',
  hiraWeakened: 'hira_future_weakened',
} as const;

/** The Ledger entry written on Take. Tone: short, factual, devastating. */
export function makeHiraLedgerEntry(
  chapter: number,
): Omit<LedgerEntry, 'id' | 'timestamp'> {
  return {
    npcName: HIRA.name,
    age: HIRA.age,
    occupation: HIRA.occupation,
    lostFuture: 'Would have flown an F-16 over Karachi in 2039.',
    takenContext: 'Future taken: Tuesday, the day you needed to fly.',
    chapter,
  };
}

/** Roll the Witness outcome: true ~30% of the time. */
export function rollWitnessWeaken(): boolean {
  return Math.random() < WITNESS_WEAKEN_CHANCE;
}
