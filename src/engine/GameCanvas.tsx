import { useEffect, useRef } from 'react';
import { Engine } from './Engine';

/**
 * Mounts the Three.js Engine into a div and tears it down on unmount.
 * Cleanup is robust to React 18 StrictMode's double-invoke in development.
 */
export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new Engine(el);
    engine.start();

    return () => engine.dispose();
  }, []);

  return <div ref={containerRef} className="game-canvas" />;
}
