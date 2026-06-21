import { create } from 'zustand';
import type {
  ClampedMeter,
  LedgerEntry,
  PlayerState,
  Power,
  Vec3,
  WorldState,
} from './types';

/** Maximum number of powers the player may hold active at once (brief §5). */
export const MAX_POWER_SLOTS = 4;

const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

const makeInitialPlayer = (): PlayerState => ({
  position: { x: 0, y: 0.9, z: 0 },
  health: 100,
  maxHealth: 100,
  powers: Array<Power | null>(MAX_POWER_SLOTS).fill(null),
});

const makeInitialWorld = (): WorldState => ({
  chapter: 1,
  restraint: 50,
  corruption: 0,
  alignment: 0,
  consequences: {},
});

export interface GameStore {
  // ---- State ----
  player: PlayerState;
  world: WorldState;
  ledger: LedgerEntry[];

  // ---- Player actions ----
  setPlayerPosition: (pos: Vec3) => void;
  damagePlayer: (amount: number) => void;
  healPlayer: (amount: number) => void;

  // ---- Power actions ----
  /** Place (or clear, with null) a power in a fixed slot. */
  equipPower: (slot: number, power: Power | null) => void;

  // ---- World-state actions ----
  adjustMeter: (meter: ClampedMeter, delta: number) => void;
  adjustAlignment: (delta: number) => void;
  setChapter: (chapter: number) => void;
  setConsequence: (key: string, value: boolean | number | string) => void;

  // ---- Ledger ----
  addLedgerEntry: (
    entry: Omit<LedgerEntry, 'id' | 'timestamp'> & { id?: string },
  ) => void;

  // ---- Lifecycle ----
  resetGame: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  player: makeInitialPlayer(),
  world: makeInitialWorld(),
  ledger: [],

  setPlayerPosition: (pos) =>
    set((state) => ({ player: { ...state.player, position: pos } })),

  damagePlayer: (amount) =>
    set((state) => ({
      player: {
        ...state.player,
        health: clamp(state.player.health - amount, 0, state.player.maxHealth),
      },
    })),

  healPlayer: (amount) =>
    set((state) => ({
      player: {
        ...state.player,
        health: clamp(state.player.health + amount, 0, state.player.maxHealth),
      },
    })),

  equipPower: (slot, power) =>
    set((state) => {
      if (slot < 0 || slot >= MAX_POWER_SLOTS) return {};
      const powers = state.player.powers.slice();
      powers[slot] = power;
      return { player: { ...state.player, powers } };
    }),

  adjustMeter: (meter, delta) =>
    set((state) => ({
      world: {
        ...state.world,
        [meter]: clamp(state.world[meter] + delta, 0, 100),
      },
    })),

  adjustAlignment: (delta) =>
    set((state) => ({
      world: {
        ...state.world,
        alignment: clamp(state.world.alignment + delta, -100, 100),
      },
    })),

  setChapter: (chapter) =>
    set((state) => ({ world: { ...state.world, chapter } })),

  setConsequence: (key, value) =>
    set((state) => ({
      world: {
        ...state.world,
        consequences: { ...state.world.consequences, [key]: value },
      },
    })),

  addLedgerEntry: (entry) =>
    set((state) => ({
      ledger: [
        ...state.ledger,
        {
          ...entry,
          id: entry.id ?? crypto.randomUUID(),
          timestamp: Date.now(),
        },
      ],
    })),

  resetGame: () =>
    set({
      player: makeInitialPlayer(),
      world: makeInitialWorld(),
      ledger: [],
    }),
}));
