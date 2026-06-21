import { create } from 'zustand';
import type {
  ClampedMeter,
  LedgerEntry,
  PlayerState,
  Power,
  Vec3,
  VisionChoice,
  VisionRuntime,
  WorldState,
} from './types';
import {
  CONSEQUENCE,
  FLIGHT_POWER,
  makeHiraLedgerEntry,
  rollWitnessWeaken,
} from '../systems/vision';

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

const makeInitialVision = (): VisionRuntime => ({
  phase: 'idle',
  targetNpcId: null,
  inRangeNpcId: null,
  holdProgress: 0,
  intensity: 0,
  cinematicProgress: 0,
  optionsVisible: false,
  choice: null,
});

export interface GameStore {
  // ---- State ----
  player: PlayerState;
  world: WorldState;
  ledger: LedgerEntry[];
  vision: VisionRuntime;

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

  // ---- Vision (engine-driven timings + UI-driven choice) ----
  setInRangeNpc: (npcId: string | null) => void;
  beginHold: (npcId: string) => void;
  updateHold: (progress: number) => void;
  cancelHold: () => void;
  enterVision: () => void;
  updateVision: (p: {
    intensity: number;
    cinematicProgress: number;
    optionsVisible: boolean;
  }) => void;
  chooseVisionOption: (choice: VisionChoice) => void;
  endVision: () => void;

  // ---- Lifecycle ----
  resetGame: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  player: makeInitialPlayer(),
  world: makeInitialWorld(),
  ledger: [],
  vision: makeInitialVision(),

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

  // ---- Vision ----------------------------------------------------------
  setInRangeNpc: (npcId) =>
    set((state) =>
      state.vision.inRangeNpcId === npcId
        ? {}
        : { vision: { ...state.vision, inRangeNpcId: npcId } },
    ),

  beginHold: (npcId) =>
    set((state) => ({
      vision: {
        ...state.vision,
        phase: 'holding',
        targetNpcId: npcId,
        holdProgress: 0,
        choice: null,
      },
    })),

  updateHold: (progress) =>
    set((state) => ({ vision: { ...state.vision, holdProgress: progress } })),

  cancelHold: () =>
    set((state) => ({
      vision: {
        ...state.vision,
        phase: 'idle',
        targetNpcId: null,
        holdProgress: 0,
      },
    })),

  enterVision: () =>
    set((state) => ({
      vision: {
        ...state.vision,
        phase: 'active',
        holdProgress: 1,
        cinematicProgress: 0,
        optionsVisible: false,
        choice: null,
      },
    })),

  updateVision: ({ intensity, cinematicProgress, optionsVisible }) =>
    set((state) => ({
      vision: {
        ...state.vision,
        intensity,
        cinematicProgress,
        optionsVisible,
      },
    })),

  chooseVisionOption: (choice) =>
    set((state) => {
      // Only valid while the vision is up and not already resolving.
      if (state.vision.phase !== 'active') return {};

      let world = state.world;
      let player = state.player;
      let ledger = state.ledger;

      if (choice === 'take') {
        // 1. Ledger entry.
        ledger = [
          ...ledger,
          {
            ...makeHiraLedgerEntry(world.chapter),
            id: crypto.randomUUID(),
            timestamp: Date.now(),
          },
        ];
        // 2. Grant the Flight power token in the first empty slot.
        const powers = player.powers.slice();
        const slot = powers.findIndex((p) => p === null);
        if (slot !== -1) powers[slot] = { ...FLIGHT_POWER };
        player = { ...player, powers };
        // 3. Meters: taking a sympathetic future raises Corruption, lowers
        //    Restraint, and pulls Alignment toward The Archive (§6).
        world = {
          ...world,
          corruption: clamp(world.corruption + 14, 0, 100),
          restraint: clamp(world.restraint - 10, 0, 100),
          alignment: clamp(world.alignment - 8, -100, 100),
          // 4. Mark her gone — the engine reads this and removes her.
          consequences: { ...world.consequences, [CONSEQUENCE.hiraRemoved]: true },
        };
      } else if (choice === 'witness') {
        // 30% chance her future quietly frays. No visible change yet (Phase 5).
        if (rollWitnessWeaken()) {
          world = {
            ...world,
            consequences: { ...world.consequences, [CONSEQUENCE.hiraWeakened]: true },
          };
        }
        // No power, no ledger entry.
      }
      // 'release' → no change at all. Future intact.

      return {
        world,
        player,
        ledger,
        vision: {
          ...state.vision,
          phase: 'resolving',
          choice,
          optionsVisible: false,
        },
      };
    }),

  endVision: () =>
    set((state) => ({
      vision: {
        ...makeInitialVision(),
        // keep whoever is in range; the engine refreshes it next frame
        inRangeNpcId: state.vision.inRangeNpcId,
      },
    })),

  resetGame: () =>
    set({
      player: makeInitialPlayer(),
      world: makeInitialWorld(),
      ledger: [],
      vision: makeInitialVision(),
    }),
}));
