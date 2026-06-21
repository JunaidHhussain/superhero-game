import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore';
import { HIRA } from '../systems/vision';

const OPTIONS = [
  { key: 'release', label: 'Release', sub: 'Let go. Her future stays.' },
  { key: 'witness', label: 'Witness', sub: 'Watch it. Take nothing.' },
  { key: 'take', label: 'Take', sub: 'Absorb it. Her future ends.' },
] as const;

const RING_R = 30;
const RING_C = 2 * Math.PI * RING_R;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function VisionOverlay() {
  const phase = useGameStore((s) => s.vision.phase);
  const holdProgress = useGameStore((s) => s.vision.holdProgress);
  const intensity = useGameStore((s) => s.vision.intensity);
  const optionsVisible = useGameStore((s) => s.vision.optionsVisible);
  const inRange = useGameStore((s) => s.vision.inRangeNpcId !== null);
  const choose = useGameStore((s) => s.chooseVisionOption);

  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Orbit the three options around screen-center (where the shard floats).
  useEffect(() => {
    if (!optionsVisible) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const radius = Math.min(window.innerWidth, window.innerHeight) * 0.26;
      for (let i = 0; i < OPTIONS.length; i++) {
        const el = optionRefs.current[i];
        if (!el) continue;
        const ang = -Math.PI / 2 + t * 0.18 + (i * 2 * Math.PI) / OPTIONS.length;
        const x = Math.cos(ang) * radius;
        const y = Math.sin(ang) * radius;
        el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [optionsVisible]);

  // Number-key shortcuts for the three choices.
  useEffect(() => {
    if (phase !== 'active') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Digit1') choose('release');
      else if (e.code === 'Digit2') choose('witness');
      else if (e.code === 'Digit3') choose('take');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, choose]);

  const barScale = clamp01(intensity);
  const reveal = clamp01((intensity - 0.5) / 0.5);

  return (
    <div className="vision-layer">
      {intensity > 0.01 && (
        <>
          <div
            className="vision-bar vision-bar--top"
            style={{ transform: `scaleY(${barScale})` }}
          />
          <div
            className="vision-bar vision-bar--bottom"
            style={{ transform: `scaleY(${barScale})` }}
          />
        </>
      )}

      {phase === 'idle' && inRange && intensity < 0.05 && (
        <div className="vision-prompt">
          <kbd>E</kbd>
          <span>hold to touch</span>
        </div>
      )}

      {phase === 'holding' && (
        <div className="vision-hold">
          <svg width="72" height="72" viewBox="0 0 72 72" className="vision-hold__ring">
            <circle className="vision-hold__track" cx="36" cy="36" r={RING_R} />
            <circle
              className="vision-hold__fill"
              cx="36"
              cy="36"
              r={RING_R}
              style={{
                strokeDasharray: RING_C,
                strokeDashoffset: RING_C * (1 - clamp01(holdProgress)),
              }}
            />
          </svg>
          <span className="vision-hold__label">reading…</span>
        </div>
      )}

      {intensity > 0.4 && (
        <div className="vision-caption" style={{ opacity: reveal * 0.85 }}>
          {HIRA.name} · {HIRA.age}
        </div>
      )}

      {optionsVisible && (
        <div className="vision-shard-anchor">
          {OPTIONS.map((o, i) => (
            <button
              key={o.key}
              ref={(el) => {
                optionRefs.current[i] = el;
              }}
              type="button"
              className={`vision-option vision-option--${o.key}`}
              onClick={() => choose(o.key)}
            >
              <span className="vision-option__key">{i + 1}</span>
              <span className="vision-option__label">{o.label}</span>
              <span className="vision-option__sub">{o.sub}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
