import { useGameStore } from '../store/gameStore';
import type { Power } from '../store/types';

export function DebugOverlay() {
  const position = useGameStore((s) => s.player.position);
  const health = useGameStore((s) => s.player.health);
  const maxHealth = useGameStore((s) => s.player.maxHealth);
  const powers = useGameStore((s) => s.player.powers);
  const world = useGameStore((s) => s.world);
  const ledgerCount = useGameStore((s) => s.ledger.length);
  const phase = useGameStore((s) => s.vision.phase);
  const resetGame = useGameStore((s) => s.resetGame);

  const activePowers = powers.filter((p): p is Power => p !== null);
  const consequences = Object.entries(world.consequences)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k);

  return (
    <div className="debug-overlay">
      <div className="debug-overlay__title">STOLEN TOMORROW</div>
      <div className="debug-overlay__phase">Phase 1 — The Vision</div>

      <dl className="debug-overlay__stats">
        <dt>Vision</dt>
        <dd>{phase}</dd>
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
        <dt>Flags</dt>
        <dd>
          {consequences.length === 0 ? (
            '—'
          ) : (
            <span className="debug-overlay__powers">{consequences.join(', ')}</span>
          )}
        </dd>
      </dl>

      <div className="debug-overlay__meters">
        <Meter label="Restraint" value={world.restraint} />
        <Meter label="Corruption" value={world.corruption} />
        <Meter label="Alignment" value={world.alignment} min={-100} signed />
      </div>

      <div className="debug-overlay__buttons">
        <button type="button" onClick={resetGame}>
          Reset
        </button>
      </div>

      <div className="debug-overlay__hint">
        Move: WASD / Arrows · Touch Hira: hold <kbd>E</kbd>
      </div>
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
