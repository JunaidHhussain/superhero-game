// Core domain types for Stolen Tomorrow.
// These describe the data the whole game hangs off of: the player, the
// world-state meters, the powers (stolen futures), and the Ledger.

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * A stolen power. Per the design brief, a power is never abstract — it is
 * always tied to the name and face of the person whose future was consumed.
 * "You cannot use a power without seeing the face of what it cost."
 */
export interface Power {
  id: string;
  /** e.g. "Flight" */
  name: string;
  /** The person it was taken from, e.g. "Hira Sultana" */
  sourceName: string;
  /** Path to the source NPC's portrait (optional until art exists). */
  sourcePortrait?: string;
  /** One line about the life they lost. */
  lostFuture: string;
  /** Short gameplay description. */
  description: string;
}

/**
 * A single entry in the Future Ledger — the moral mirror.
 * Tone: short, factual, devastating.
 */
export interface LedgerEntry {
  id: string;
  npcName: string;
  age: number;
  /** "Sold mangoes on the corner of Burns Road." */
  occupation: string;
  /** "Would have flown an F-16 over Karachi in 2039." */
  lostFuture: string;
  /** "Future taken: Tuesday, the day you needed to fly." */
  takenContext: string;
  /** Which chapter the future was taken in. */
  chapter: number;
  /** Real-world ms timestamp, used for save ordering. */
  timestamp: number;
}

/** Hidden meters that are clamped 0..100. */
export type ClampedMeter = 'restraint' | 'corruption';

export interface PlayerState {
  position: Vec3;
  health: number;
  maxHealth: number;
  /** Exactly MAX_POWER_SLOTS entries; null = empty slot. */
  powers: (Power | null)[];
}

export interface WorldState {
  /** 1-based chapter index. */
  chapter: number;
  /** How often you released rather than took (0..100). */
  restraint: number;
  /** Rises when you take futures from sympathetic targets (0..100). */
  corruption: number;
  /** -100 (The Archive) .. +100 (Mira's philosophy). */
  alignment: number;
  /** Arbitrary keyed consequences the world reacts to. */
  consequences: Record<string, boolean | number | string>;
}
