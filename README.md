# Stolen Tomorrow

> *The Man Who Could Steal Tomorrow.*
>
> A narrative-driven, choice-based **2.5D action-adventure** web game. You play
> Ayan, whose touch reveals one moment of another person's future — and quietly
> erases it. Every use of the power costs someone the life they were meant to
> have. There is no neutral choice.

**Status: Phase 0 — Skeleton (complete).** A playable, testable build:
orthographic 2.5D scene, a box stand-in for Ayan, WASD/arrow movement with
basic physics, and the Zustand game store (`player`, `world`, `ledger`) wired
up and exercisable from an on-screen debug panel.

---

## Tech stack (confirmed)

| Concern        | Choice                                                        | Wired up in |
| -------------- | ------------------------------------------------------------- | ----------- |
| Rendering      | **Three.js** (r160) — raw, custom render loop & post stack    | Phase 0     |
| Framework      | **React 18 + TypeScript + Vite**                              | Phase 0     |
| State / saves  | **Zustand** (`player`, `world`, `ledger`, choice graph)       | Phase 0     |
| Physics        | **Rapier.js** (deterministic) — kinematic stand-in for now    | Phase 4     |
| Animation      | **GSAP** (UI) + **Theatre.js** (cinematics)                   | Phase 1 / 5 |
| Audio          | **Howler.js** + spatial layer                                 | Phase 5     |
| Persistence    | **IndexedDB via Dexie** (save slots, choice history, ledger)  | Phase 3     |
| Shaders        | **Custom GLSL** (Vision, outline, Mira-Fresnel)               | Phase 1     |

**Hard rule honoured:** everything runs in the browser — no Unity/Unreal.
Target: 60 FPS on a mid-range integrated GPU.

### Note on dependencies

Phase 0 installs only what it uses (React, Three.js, Zustand). The remaining
libraries above are added at the start of the phase that first needs them, to
keep the skeleton install lean and fast. The full intended stack is fixed and
listed above — nothing has been substituted.

### Note on the render approach

We use **raw Three.js** rather than react-three-fiber. The brief's architecture
(a dedicated `engine/` with a custom render loop, post-processing stack, and
hand-written GLSL for the Vision effect) is cleaner to build with direct
control of the loop. React only mounts/unmounts the engine and renders the
DOM/HUD layer on top.

---

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm run build      # type-check (tsc --noEmit) + production build
npm run preview    # preview the production build
npm run typecheck  # type-check only
```

### What you can do in this build

- **Move** the box ("Ayan") with `WASD` or the arrow keys. The 2.5D
  orthographic follow-camera tracks him at a fixed 30° angle, with real-time
  shadows from a key light.
- Use the debug panel (top-left) to **exercise the store**: *Take a future*
  equips a sample power, writes a Future Ledger entry, and nudges the hidden
  meters (Restraint / Corruption / Alignment). *Reset* clears it.

These debug buttons are scaffolding for verifying Phase 0 wiring; the real
**Vision** interaction (touch → Release / Witness / Take) lands in Phase 1.

---

## Project structure (current)

```
src/
├── engine/
│   ├── Engine.ts        # Three.js setup, render loop, follow-camera, lighting
│   └── GameCanvas.tsx   # React host that mounts/disposes the engine
├── systems/
│   └── input.ts         # keyboard → normalized movement vector
├── store/
│   ├── gameStore.ts     # Zustand: player, world, ledger + actions
│   └── types.ts         # Power, LedgerEntry, PlayerState, WorldState
├── style/
│   └── palettes.ts      # locked 5-colour palette per chapter
├── ui/
│   └── DebugOverlay.tsx # Phase 0 debug HUD
├── App.tsx
└── main.tsx
```

The folders from the full brief (`shaders/`, `chapters/`, `data/`, `public/`)
are added as their phases arrive, rather than scaffolded empty up front.

---

## Roadmap

- **Phase 0 — Skeleton** ✅ *(this build)*
- **Phase 1 — The Vision mechanic** — touch interaction, vision shader, the
  three orbiting options, first hardcoded future, ledger-on-take.
- **Phase 2 — Power system** — 4 slots, swap UI, 3 real powers.
- **Phase 3 — Chapter 1 vertical slice** — Karachi market, 8 NPCs, save/load.
- **Phase 4 — Combat & stealth** — enemy AI, hit feel, first arena (Rapier in).
- **Phase 5 — Chapters 2–6** — content, cinematics, audio.
- **Phase 6 — Polish** — 5 endings, full ledger, perf + accessibility passes.
