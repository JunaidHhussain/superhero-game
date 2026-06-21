import { useGameStore } from '../store/gameStore';
import type { Power } from '../store/types';

// A throwaway sample "take" so Phase 0 can exercise the whole store wiring:
// equip a power + write a Ledger entry + move the hidden meters. The real
// Vision mechanic replaces this in Phase 1.
const SAMPLE_POWER: Power = {
  id: 'flight-hira',
  name: 'Flight',
  sourceName: 'Hira Sultana',
  lostFuture: "Would have been Pakistan's first female combat pilot.",
  description: 'Lift off the ground and glide across gaps.',
};

export function DebugOverlay() {
  const position = useGameStore((s) => s.player.position);
  const health = useGameStore((s) => s.player.health);
  const maxHealth = useGameStore((s) => s.player.maxHealth);
  const powers = useGameStore((s) => s.player.powers);
  const world = useGameStore((s) => s.world);
  const ledgerCount = useGameStore((s) => s.ledger.length);

  const equipPower = useGameStore((s) => s.equipPower);
  const addLedgerEntry = useGameStore((s) => s.addLedgerEntry);
  const adjustMeter = useGameStore((s) => s.adjustMeter);
  const adjustAlignment = useGameStore((s) => s.adjustAlignment);
  const resetGame = useGameStore((s) => s.resetGame);

  const activePowers = powers.filter((p): p is Power => p !== null);

  const takeFuture = () => {
    const emptySlot = powers.findIndex((p) => p === null);
    if (emptySlot === -1) return;
    equipPower(emptySlot, { ...SAMPLE_POWER });
    addLedgerEntry({
      npcName: 'Hira Sultana',
      age: 14,
      occupation: 'Sold mangoes on the corner of Burns Road.',
      lostFuture: 'Would have flown an F-16 over Karachi in 2039.',
      takenContext: 'Future taken: Tuesday, the day you needed to fly.',
      chapter: world.chapter,
    });
    adjustMeter('corruption', 6);
    adjustMeter('restraint', -4);
    adjustAlignment(-3);
  };

  return (
    <div className="debug-overlay">
      <div className="debug-overlay__title">STOLEN TOMORROW</div>
      <div className="debug-overlay__phase">Phase 0 — Skeleton</div>

      <dl className="debug-overlay__stats">
        <dt>Chapter</dt>
        <dd>{world.chapter}</dd>
        <dt>Position</dt>
        <dd>
          x {position.x.toFixed(1)} · z {position.z.toFixed(1)}
        </dd>
        <dt>Health</dt>
        <dd>
          {health} / {maxHealth}
        </dd>
        <dt>Powers</dt>
        <dd>
          {activePowers.length} / {powers.length}
          {activePowers.length > 0 && (
            <span className="debug-overlay__powers">
              {activePowers.map((p) => p.name).join(', ')}
            </span>
          )}
        </dd>
        <dt>Ledger</dt>
        <dd>{ledgerCount} taken</dd>
      </dl>

      <div className="debug-overlay__meters">
        <Meter label="Restraint" value={world.restraint} />
        <Meter label="Corruption" value={world.corruption} />
        <Meter label="Alignment" value={world.alignment} min={-100} signed />
      </div>

      <div className="debug-overlay__buttons">
        <button type="button" onClick={takeFuture}>
          Debug: Take a future
        </button>
        <button type="button" onClick={resetGame}>
          Reset
        </button>
      </div>

      <div className="debug-overlay__hint">Move: WASD / Arrow keys</div>
    </div>
  );
}

function Meter({
  label,
  value,
  min = 0,
  max = 100,
  signed = false,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  signed?: boolean;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="meter">
      <span className="meter__label">{label}</span>
      <span className="meter__track">
        <span className="meter__fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="meter__value">
        {signed && value > 0 ? `+${value}` : value}
      </span>
    </div>
  );
}
