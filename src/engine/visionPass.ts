import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import vertexShader from '../shaders/vision.vert?raw';
import fragmentShader from '../shaders/vision.frag?raw';

/**
 * Builds the custom Vision post-process pass. `tDiffuse` is filled in by the
 * EffectComposer each frame; the rest of the uniforms are driven by the engine.
 */
export function createVisionPass(): ShaderPass {
  return new ShaderPass({
    name: 'VisionPass',
    uniforms: {
      tDiffuse: { value: null },
      uVisionTex: { value: null },
      uIntensity: { value: 0 },
      uReveal: { value: 0 },
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader,
    fragmentShader,
  });
}
