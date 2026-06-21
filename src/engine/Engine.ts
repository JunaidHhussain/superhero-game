import * as THREE from 'three';
import { InputController } from '../systems/input';
import { useGameStore } from '../store/gameStore';
import { paletteForChapter } from '../style/palettes';

// --- Tunables -------------------------------------------------------------
/** World units visible vertically through the orthographic camera. */
const VIEW_SIZE = 18;
/** Fixed 2.5D camera angle above the horizontal plane (brief §9). */
const CAMERA_ANGLE_DEG = 30;
/** Orthographic camera "distance" — only affects clipping, not zoom. */
const CAMERA_DISTANCE = 60;

const MOVE_ACCEL = 55; // units / s^2
const MAX_SPEED = 7; // units / s
const FRICTION = 9; // velocity damping per second when no input
const ARENA_HALF = 12; // movement bounds (square half-extent)

const STORE_SYNC_INTERVAL = 0.1; // seconds between (throttled) store updates

const round2 = (v: number): number => Math.round(v * 100) / 100;
const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

/**
 * The core render engine: raw Three.js (no react-three-fiber) so we keep full
 * control of the render loop, post-processing stack, and custom shaders that
 * later phases depend on. React only mounts/unmounts this via GameCanvas.
 */
export class Engine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly clock = new THREE.Clock();
  private readonly input = new InputController();

  /** "Ayan" — a placeholder box until the rigged model arrives. */
  private readonly player: THREE.Mesh;
  private readonly velocity = new THREE.Vector3();
  private readonly cameraOffset = new THREE.Vector3();

  private rafId = 0;
  private running = false;
  private storeSyncAccum = 0;

  constructor(container: HTMLElement) {
    this.container = container;
    const palette = paletteForChapter(useGameStore.getState().world.chapter);

    // Renderer ------------------------------------------------------------
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(palette.background, 1);
    container.appendChild(this.renderer.domElement);

    // Scene + fog ---------------------------------------------------------
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(palette.background, 40, 90);

    // Camera (orthographic, fixed 30° angle) ------------------------------
    this.camera = new THREE.OrthographicCamera();
    this.camera.near = 1;
    this.camera.far = 200;
    const angle = THREE.MathUtils.degToRad(CAMERA_ANGLE_DEG);
    this.cameraOffset.set(
      0,
      Math.sin(angle) * CAMERA_DISTANCE,
      Math.cos(angle) * CAMERA_DISTANCE,
    );

    // Player --------------------------------------------------------------
    this.player = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1.8, 1),
      new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.8 }),
    );
    this.player.castShadow = true;
    const startPos = useGameStore.getState().player.position;
    this.player.position.set(startPos.x, 0.9, startPos.z);
    this.scene.add(this.player);

    this.buildEnvironment(palette);

    window.addEventListener('resize', this.onResize);
    this.onResize();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.loop();
  }

  dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.input.detach();

    this.scene.traverse((obj) => {
      const mesh = obj as Partial<THREE.Mesh>;
      mesh.geometry?.dispose();
      const material = mesh.material as
        | THREE.Material
        | THREE.Material[]
        | undefined;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private buildEnvironment(palette: ReturnType<typeof paletteForChapter>): void {
    // Ground.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: palette.ground, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Subtle reference grid so movement reads on screen.
    const grid = new THREE.GridHelper(48, 24, palette.accent, palette.ambient);
    (grid.material as THREE.Material).opacity = 0.25;
    (grid.material as THREE.Material).transparent = true;
    grid.position.y = 0.01;
    this.scene.add(grid);

    // Lighting: ambient fill + a key directional light that casts shadows.
    this.scene.add(new THREE.AmbientLight(palette.ambient, 1.1));

    const hemi = new THREE.HemisphereLight(palette.key, palette.ground, 0.4);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(palette.key, 2.2);
    key.position.set(8, 16, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 60;
    const span = 20;
    key.shadow.camera.left = -span;
    key.shadow.camera.right = span;
    key.shadow.camera.top = span;
    key.shadow.camera.bottom = -span;
    key.shadow.bias = -0.0005;
    this.scene.add(key);
    this.scene.add(key.target);
  }

  private readonly loop = (): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number): void {
    const move = this.input.getMoveVector();

    // Basic kinematic physics: accelerate toward input, apply friction,
    // clamp to a max speed, then integrate. (Rapier.js gets wired in at the
    // Phase 4 combat/collision step.)
    this.velocity.x += move.x * MOVE_ACCEL * dt;
    this.velocity.z += move.z * MOVE_ACCEL * dt;

    const damping = Math.max(0, 1 - FRICTION * dt);
    if (move.x === 0) this.velocity.x *= damping;
    if (move.z === 0) this.velocity.z *= damping;

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > MAX_SPEED) {
      const k = MAX_SPEED / speed;
      this.velocity.x *= k;
      this.velocity.z *= k;
    }

    this.player.position.x = clamp(
      this.player.position.x + this.velocity.x * dt,
      -ARENA_HALF,
      ARENA_HALF,
    );
    this.player.position.z = clamp(
      this.player.position.z + this.velocity.z * dt,
      -ARENA_HALF,
      ARENA_HALF,
    );

    // Follow camera (keeps the fixed 30° angle, just tracks the player).
    this.camera.position.copy(this.player.position).add(this.cameraOffset);
    this.camera.lookAt(this.player.position);

    // Push position into the store on a throttle so the HUD can read it
    // without re-rendering React every frame.
    this.storeSyncAccum += dt;
    if (this.storeSyncAccum >= STORE_SYNC_INTERVAL) {
      this.storeSyncAccum = 0;
      useGameStore.getState().setPlayerPosition({
        x: round2(this.player.position.x),
        y: round2(this.player.position.y),
        z: round2(this.player.position.z),
      });
    }
  }

  private readonly onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);

    const aspect = w / h;
    const halfV = VIEW_SIZE / 2;
    const halfH = halfV * aspect;
    this.camera.left = -halfH;
    this.camera.right = halfH;
    this.camera.top = halfV;
    this.camera.bottom = -halfV;
    this.camera.updateProjectionMatrix();
  };
}
