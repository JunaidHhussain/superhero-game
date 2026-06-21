import { GameCanvas } from './engine/GameCanvas';
import { DebugOverlay } from './ui/DebugOverlay';
import { VisionOverlay } from './ui/VisionOverlay';
import './App.css';

export default function App() {
  return (
    <div className="app">
      <GameCanvas />
      <VisionOverlay />
      <DebugOverlay />
    </div>
  );
}
