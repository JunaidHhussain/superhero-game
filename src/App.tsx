import { GameCanvas } from './engine/GameCanvas';
import { DebugOverlay } from './ui/DebugOverlay';
import './App.css';

export default function App() {
  return (
    <div className="app">
      <GameCanvas />
      <DebugOverlay />
    </div>
  );
}
