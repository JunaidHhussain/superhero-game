import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import type { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { InputController } from '../systems/input';
import { useGameStore } from '../store/gameStore';
import { paletteForChapter } from '../style/palettes';
import { createVisionPass } from './visionPass';
import { VisionScene } from './VisionScene';
import {
  CINEMATIC_DURATION,
  CONSEQUENCE,
  ENTER_LAMBDA,
  EXIT_LAMBDA,
  HIRA,
  HOLD_DURATION,
  HOLD_RELEASE,
  INTERACT_RANGE,
  OPTIONS_REVEAL_AT,
  VISION_TIME_SCALE,
} from '../systems/vision';

// --- Tunables -------------------------------------------------------------
const VIEW_SIZE = 18;
const CAMERA_ANGLE_DEG = 30;
const CAMERA_DISTANCE = 60;

const MOVE_ACCEL = 55;
const MAX_SPEED = 7;
const FRICTION = 9;
const ARENA_HALF = 12;

const STORE_SYNC_INTERVAL = 0.1;
const HIRA_REMOVE_TIME = 0.5; // seconds for her to fade out

const round2 = (v: number): number => Math.round(v * 100) / 100;
const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Frame-rate-independent exponential approach. */
const damp = (cur: number, target: number, lambda: number, dt: number): number =>
  cur + (target - cur) * (1 - Math.exp(-lambda * dt));

/**
 * The core render engine. Raw Three.js with an EffectComposer post stack so
 * the custom Vision shader can take over the whole frame. React only
 * mounts/unmounts this via GameCanvas.
 */
export class Engine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly clock = new THREE.Clock();
  private readonly input = new InputController();

  // Post-processing
  private readonly composer: EffectComposer;
  private readonly visionPass: ShaderPass;
  private readonly visionRT: THREE.WebGLRenderTarget;
  private readonly visionScene = new VisionScene();

  // Actors
  private readonly player: THREE.Mesh;
  private readonly eyeMaterial: THREE.MeshStandardMaterial;
  private readonly velocity = new THREE.Vector3();
  private readonly cameraOffset = new THREE.Vector3();
  private hira: THREE.Group | null = null;
  private hiraRingMaterial: THREE.MeshBasicMaterial | null = null;
  private hiraRemoveT = 0;

  // Vision timing (engine-authoritative; mirrored into the store for UI)
  private holdProgress = 0;
  private intensity = 0;
  private cinematicProgress = 0;
  private timeScale = 1;

  private elapsed = 0;
  private rafId = 0;
  private running = false;
  private storeSyncAccum = 0;

  constructor(container: HTMLElement) {
    this.container = container;
    const palette = paletteForChapter(useGameStore.getState().world.chapter);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(palette.background, 1);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(palette.background, 40, 90);

    this.camera = new THREE.OrthographicCamera();
    this.camera.near = 1;
    this.camera.far = 200;
    const angle = THREE.MathUtils.degToRad(CAMERA_ANGLE_DEG);
    this.cameraOffset.set(
      0,
      Math.sin(angle) * CAMERA_DISTANCE,
      Math.cos(angle) * CAMERA_DISTANCE,
    );

    // Player + glowing eyes
    this.player = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1.8, 1),
      new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.8 }),
    );
    this.player.castShadow = true;
    const startPos = useGameStore.getState().player.position;
    this.player.position.set(startPos.x, 0.9, startPos.z);
    this.eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0x111111,
      emissive: palette.accent,
      emissiveIntensity: 0.15,
    });
    for (const sx of [-0.18, 0.18]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), this.eyeMaterial);
      eye.position.set(sx, 0.5, 0.5);
      this.player.add(eye);
    }
    this.scene.add(this.player);

    this.buildEnvironment(palette);
    this.buildHira(palette);

    // Post-processing pipeline
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.visionPass = createVisionPass();
    this.composer.addPass(this.visionPass);

    this.visionRT = new THREE.WebGLRenderTarget(1, 1, {
      depthBuffer: true,
      stencilBuffer: false,
    });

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

    this.visionScene.dispose();
    this.visionRT.dispose();
    this.visionPass.dispose?.();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // --- Scene building -----------------------------------------------------
  private buildEnvironment(palette: ReturnType<typeof paletteForChapter>): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: palette.ground, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const grid = new THREE.GridHelper(48, 24, palette.accent, palette.ambient);
    (grid.material as THREE.Material).opacity = 0.25;
    (grid.material as THREE.Material).transparent = true;
    grid.position.y = 0.01;
    this.scene.add(grid);

    this.scene.add(new THREE.AmbientLight(palette.ambient, 1.1));
    this.scene.add(new THREE.HemisphereLight(palette.key, palette.ground, 0.4));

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

  private buildHira(palette: ReturnType<typeof paletteForChapter>): void {
    const group = new THREE.Group();
    group.position.set(HIRA.position.x, 0, HIRA.position.z);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 1.1, 14),
      new THREE.MeshStandardMaterial({ color: 0xcf5b3a, roughness: 0.85 }),
    );
    body.position.y = 0.55;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.7 }),
    );
    head.position.y = 1.28;
    head.castShadow = true;
    group.add(head);

    // A little basket of mangoes at her feet (she sells mangoes).
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.26, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 }),
    );
    basket.position.set(0.55, 0.11, 0.2);
    group.add(basket);
    for (const [mx, mz] of [[0.48, 0.2], [0.6, 0.12], [0.58, 0.28]]) {
      const mango = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xf2a52e, roughness: 0.6 }),
      );
      mango.position.set(mx, 0.26, mz);
      group.add(mango);
    }

    // Glowing "touchable" ring at her feet.
    const ringMat = new THREE.MeshBasicMaterial({
      color: palette.accent,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    group.add(ring);
    this.hiraRingMaterial = ringMat;

    this.scene.add(group);
    this.hira = group;
  }

  // --- Loop ---------------------------------------------------------------
  private readonly loop = (): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;
    this.update(dt);
    this.render();
  };

  private update(dt: number): void {
    const store = useGameStore.getState();
    const phase = store.vision.phase;

    // Proximity to Hira (only while she still exists).
    const hiraRemoved = store.world.consequences[CONSEQUENCE.hiraRemoved] === true;
    let inRange = false;
    if (this.hira && !hiraRemoved) {
      const dx = this.player.position.x - HIRA.position.x;
      const dz = this.player.position.z - HIRA.position.z;
      inRange = dx * dx + dz * dz <= INTERACT_RANGE * INTERACT_RANGE;
    }

    // The Vision state machine (updates intensity / cinematic progress).
    switch (phase) {
      case 'idle': {
        store.setInRangeNpc(inRange ? HIRA.id : null);
        this.holdProgress = damp(this.holdProgress, 0, 8, dt);
        this.intensity = damp(this.intensity, 0, 8, dt);
        this.cinematicProgress = 0;
        if (inRange && this.input.isDown('KeyE')) store.beginHold(HIRA.id);
        break;
      }
      case 'holding': {
        if (inRange && this.input.isDown('KeyE')) {
          this.holdProgress += dt / HOLD_DURATION;
          if (this.holdProgress >= 1) {
            this.holdProgress = 1;
            this.cinematicProgress = 0;
            this.visionScene.reset();
            store.enterVision();
          } else {
            store.updateHold(this.holdProgress);
          }
        } else {
          this.holdProgress -= dt / HOLD_RELEASE;
          if (this.holdProgress <= 0) {
            this.holdProgress = 0;
            store.cancelHold();
          } else {
            store.updateHold(this.holdProgress);
          }
        }
        this.intensity = damp(this.intensity, 0, 8, dt);
        break;
      }
      case 'active': {
        this.intensity = damp(this.intensity, 1, ENTER_LAMBDA, dt);
        this.cinematicProgress = Math.min(
          1,
          this.cinematicProgress + dt / CINEMATIC_DURATION,
        );
        store.updateVision({
          intensity: this.intensity,
          cinematicProgress: this.cinematicProgress,
          optionsVisible: this.intensity > OPTIONS_REVEAL_AT,
        });
        break;
      }
      case 'resolving': {
        this.intensity = damp(this.intensity, 0, EXIT_LAMBDA, dt);
        store.updateVision({
          intensity: this.intensity,
          cinematicProgress: this.cinematicProgress,
          optionsVisible: false,
        });
        if (this.intensity <= 0.02) {
          this.intensity = 0;
          this.holdProgress = 0;
          this.cinematicProgress = 0;
          store.endVision();
        }
        break;
      }
    }

    // Time-slow: at full intensity the world simulates at 0.2x.
    this.timeScale = THREE.MathUtils.lerp(1, VISION_TIME_SCALE, smoothstep(0, 1, this.intensity));

    // Movement only while exploring / holding, scaled by the time-slow so the
    // player glides to a stop in slow-motion as a vision takes hold.
    const canMove = phase === 'idle' || phase === 'holding';
    this.updateMovement(dt * this.timeScale, canMove);

    this.updateActors(dt, store.vision.inRangeNpcId !== null, hiraRemoved);
    this.syncPosition(dt);
  }

  private updateMovement(dt: number, canMove: boolean): void {
    const move = canMove ? this.input.getMoveVector() : { x: 0, z: 0 };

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

    this.camera.position.copy(this.player.position).add(this.cameraOffset);
    this.camera.lookAt(this.player.position);
  }

  private updateActors(dt: number, inRange: boolean, hiraRemoved: boolean): void {
    // Ayan's eyes glow faintly when a Vision is available nearby.
    this.eyeMaterial.emissiveIntensity = damp(
      this.eyeMaterial.emissiveIntensity,
      inRange ? 1.8 : 0.15,
      8,
      dt,
    );

    if (this.hiraRingMaterial) {
      this.hiraRingMaterial.opacity = 0.35 + 0.25 * Math.sin(this.elapsed * 3);
    }

    // Once her future is taken, she quietly disappears (masked by the shard).
    if (hiraRemoved && this.hira) {
      this.hiraRemoveT += dt;
      const k = clamp(1 - this.hiraRemoveT / HIRA_REMOVE_TIME, 0, 1);
      this.hira.scale.setScalar(k);
      this.hira.position.y = (1 - k) * 0.6;
      if (k <= 0) {
        this.scene.remove(this.hira);
        this.hira.traverse((obj) => {
          const mesh = obj as Partial<THREE.Mesh>;
          mesh.geometry?.dispose();
          const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m?.dispose();
        });
        this.hira = null;
        this.hiraRingMaterial = null;
      }
    }
  }

  private syncPosition(dt: number): void {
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

  private render(): void {
    // Render the future to its target only when the shard is (becoming) visible.
    if (this.intensity > 0.001) {
      this.visionScene.update(this.cinematicProgress);
      this.renderer.setRenderTarget(this.visionRT);
      this.renderer.clear();
      this.renderer.render(this.visionScene.scene, this.visionScene.camera);
      this.renderer.setRenderTarget(null);
    }

    const u = this.visionPass.uniforms;
    u.uIntensity.value = this.intensity;
    u.uReveal.value = smoothstep(0.5, 1.0, this.intensity);
    u.uTime.value = this.elapsed;
    u.uVisionTex.value = this.visionRT.texture;

    this.composer.render();
  }

  private readonly onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const pr = this.renderer.getPixelRatio();

    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.visionRT.setSize(Math.floor(w * pr), Math.floor(h * pr));
    (this.visionPass.uniforms.uResolution.value as THREE.Vector2).set(w * pr, h * pr);
    this.visionScene.camera.aspect = w / h;
    this.visionScene.camera.updateProjectionMatrix();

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
