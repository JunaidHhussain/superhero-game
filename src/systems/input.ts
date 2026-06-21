// Keyboard input controller.
// Tracks held keys and exposes a normalized movement vector on the XZ plane.
// Kept deliberately framework-agnostic so the engine can poll it each frame.

const MOVE_KEYS = new Set<string>([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export interface MoveVector {
  /** -1 (left) .. +1 (right) */
  x: number;
  /** -1 (away from camera) .. +1 (toward camera) */
  z: number;
}

export class InputController {
  private readonly keys = new Set<string>();
  private attached = false;

  attach(): void {
    if (this.attached) return;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.attached = true;
  }

  detach(): void {
    if (!this.attached) return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.keys.clear();
    this.attached = false;
  }

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  /** Normalized movement direction (length 0 or 1). */
  getMoveVector(): MoveVector {
    let x = 0;
    let z = 0;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) z -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) z += 1;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;

    const len = Math.hypot(x, z);
    if (len > 0) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (MOVE_KEYS.has(e.code)) {
      // Stop arrow keys / space from scrolling the page.
      e.preventDefault();
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  // Clear state if the window loses focus, so keys don't get "stuck".
  private readonly onBlur = (): void => {
    this.keys.clear();
  };
}
