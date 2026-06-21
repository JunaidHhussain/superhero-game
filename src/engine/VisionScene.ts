import * as THREE from 'three';

/** Build a vertical gradient texture (top → bottom colors). */
function gradientTexture(stops: string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  stops.forEach((c, i) => grad.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * The future cinematic: Hira in a fighter-jet cockpit, ~5 seconds.
 * Rendered to its own offscreen target, then composited into the glass shard
 * by the vision shader. Procedural + simple so it stays cheap.
 */
export class VisionScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);

  private readonly clouds: THREE.Mesh[] = [];
  private readonly cloudBaseX: number[] = [];
  private readonly pilotHead: THREE.Group;
  private readonly reticle: THREE.Mesh;
  private readonly camBase = new THREE.Vector3(0, 1.45, 3.1);
  private readonly disposables: { dispose: () => void }[] = [];

  constructor() {
    this.scene.background = gradientTexture(['#16284f', '#3f73b0', '#ffc98a']);

    // --- lighting (warm low sun) ---
    this.scene.add(new THREE.HemisphereLight(0xbfd8ff, 0xffb27a, 0.9));
    const sun = new THREE.DirectionalLight(0xffd9a0, 2.4);
    sun.position.set(-3, 2, -6);
    this.scene.add(sun);

    // --- sun disc near the horizon ---
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff0cc, transparent: true, opacity: 0.9 }),
    );
    sunDisc.position.set(-4, 2.2, -16);
    this.scene.add(sunDisc);
    this.track(sunDisc.geometry, sunDisc.material);

    // --- rushing clouds (parallax speed cues) ---
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.track(cloudMat);
    for (let i = 0; i < 14; i++) {
      const w = 1.5 + Math.random() * 3;
      const cloud = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.5), cloudMat);
      const x = -8 + Math.random() * 16;
      const y = 0.5 + Math.random() * 4;
      const z = -6 - Math.random() * 10;
      cloud.position.set(x, y, z);
      this.scene.add(cloud);
      this.clouds.push(cloud);
      this.cloudBaseX.push(x);
      this.track(cloud.geometry);
    }

    // --- pilot (Hira), seen from behind in the seat ---
    this.pilotHead = new THREE.Group();
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.5 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x7fd8ff,
      emissive: 0x244b66,
      roughness: 0.2,
      metalness: 0.6,
    });
    this.track(helmetMat, visorMat);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24), helmetMat);
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 24, 16, 0, Math.PI, 0.4, 1.1),
      visorMat,
    );
    visor.rotation.y = Math.PI;
    this.track(helmet.geometry, visor.geometry);
    this.pilotHead.add(helmet, visor);
    this.pilotHead.position.set(0, 1.15, 0.6);
    this.scene.add(this.pilotHead);

    const suitMat = new THREE.MeshStandardMaterial({ color: 0x33532f, roughness: 0.8 });
    this.track(suitMat);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.7, 16), suitMat);
    torso.position.set(0, 0.7, 0.65);
    this.scene.add(torso);
    this.track(torso.geometry);

    // --- cockpit canopy framing the view (dark foreground) ---
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.6 });
    this.track(frameMat);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 8, 24, Math.PI), frameMat);
    bow.position.set(0, 1.7, 1.6);
    this.scene.add(bow);
    this.track(bow.geometry);
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 0.08), frameMat);
      rail.position.set(sx * 1.0, 1.0, 1.5);
      rail.rotation.z = sx * 0.18;
      this.scene.add(rail);
      this.track(rail.geometry);
    }

    // --- HUD reticle (glowing green) ---
    const hudMat = new THREE.MeshBasicMaterial({
      color: 0x5effa0,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.track(hudMat);
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.19, 32), hudMat);
    this.reticle.position.set(0, 1.5, -2);
    this.scene.add(this.reticle);
    this.track(this.reticle.geometry);
    for (const dy of [-0.35, 0.35]) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.012), hudMat);
      bar.position.set(0, 1.5 + dy, -2);
      this.scene.add(bar);
      this.track(bar.geometry);
    }

    this.camera.position.copy(this.camBase);
    this.camera.lookAt(0, 1.4, -6);
    this.update(0);
  }

  reset(): void {
    this.update(0);
  }

  /** Animate the ~5s shot from progress 0..1. */
  update(progress: number): void {
    const p = Math.min(Math.max(progress, 0), 1);

    // Camera banks and pushes in as the jet rolls.
    const bank = Math.sin(p * Math.PI) * 0.16 + p * 0.05;
    this.camera.position.set(
      this.camBase.x + Math.sin(p * 6.28) * 0.04,
      this.camBase.y + Math.sin(p * Math.PI) * 0.12,
      this.camBase.z - p * 0.7,
    );
    this.camera.lookAt(0, 1.4, -6);
    this.camera.rotation.z = bank;

    // Clouds streak past.
    for (let i = 0; i < this.clouds.length; i++) {
      const speed = 4 + (i % 5);
      let x = this.cloudBaseX[i] - p * speed;
      const range = 18;
      x = ((((x + 9) % range) + range) % range) - 9;
      this.clouds[i].position.x = x;
    }

    // She glances toward the HUD near the end.
    this.pilotHead.rotation.y = THREE.MathUtils.lerp(
      0,
      0.28,
      Math.max(0, (p - 0.6) / 0.4),
    );

    // Reticle locks / pulses.
    const pulse = 1 + 0.06 * Math.sin(p * 34);
    this.reticle.scale.setScalar(pulse);
  }

  private track(...items: { dispose: () => void }[]): void {
    this.disposables.push(...items);
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    if (this.scene.background instanceof THREE.Texture) {
      this.scene.background.dispose();
    }
  }
}
