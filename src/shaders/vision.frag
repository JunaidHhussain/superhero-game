// The Vision post-process.
//
// Driven by uIntensity (0..1). At 0 it is a near-passthrough of the scene.
// As it ramps up it: peels the world into displaced fragments, ramps radial
// chromatic aberration, desaturates to a high-contrast pass, cracks the
// frame, and reveals the future inside a floating shard of glass (uVisionTex),
// finished with a vignette.

varying vec2 vUv;

uniform sampler2D tDiffuse;    // the live scene (set by EffectComposer)
uniform sampler2D uVisionTex;  // the rendered future cinematic
uniform float uIntensity;      // 0..1 overall vision strength
uniform float uReveal;         // 0..1 shard / future reveal
uniform float uTime;           // seconds, for shimmer
uniform vec2 uResolution;      // pixels

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

mat2 rot(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

// Aspect-corrected coordinates centered on the screen.
vec2 toCentered(vec2 uv) {
  vec2 c = uv - 0.5;
  c.x *= uResolution.x / max(uResolution.y, 1.0);
  return c;
}

// Signed distance to an irregular glass shard (negative = inside).
float shardSDF(vec2 p) {
  p *= rot(0.18 + 0.025 * sin(uTime * 0.6));
  // Main elongated diamond.
  vec2 q = vec2(p.x / 0.32, p.y / 0.46);
  float d1 = abs(q.x) + abs(q.y) - 1.0;
  // A thin secondary blade, unioned in, for a shard-like silhouette.
  vec2 q2 = p * rot(-0.5);
  q2 = vec2(q2.x / 0.10, q2.y / 0.52);
  float d2 = abs(q2.x) + abs(q2.y) - 1.0;
  return min(d1, d2);
}

vec3 sampleAberrated(vec2 uv, vec2 dir, float amt) {
  float r = texture2D(tDiffuse, uv - dir * amt).r;
  float g = texture2D(tDiffuse, uv).g;
  float b = texture2D(tDiffuse, uv + dir * amt).b;
  return vec3(r, g, b);
}

void main() {
  vec2 uv = vUv;
  vec2 c = toCentered(uv);
  float rad = length(c);
  vec2 dir = c / max(rad, 1e-4);

  float I = clamp(uIntensity, 0.0, 1.0);
  float reveal = clamp(uReveal, 0.0, 1.0);

  // --- scene-fragment peel: displace the world in cells, outward ---
  vec2 cell = floor(uv * 14.0);
  float rnd = hash(cell);
  float peelAmt = I * (0.012 + 0.055 * rnd);
  vec2 peelUv = uv + dir * peelAmt;

  // --- radial chromatic aberration, growing toward the edges ---
  float ab = (0.0015 + 0.018 * I) * (0.6 + 0.8 * rad);
  vec3 scene = sampleAberrated(peelUv, dir, ab);

  // dark seams between the peeled fragments
  vec2 f = fract(uv * 14.0);
  float seam =
    smoothstep(0.0, 0.05, f.x) * smoothstep(0.0, 0.05, 1.0 - f.x) *
    smoothstep(0.0, 0.05, f.y) * smoothstep(0.0, 0.05, 1.0 - f.y);
  scene *= mix(1.0, seam, I * 0.5);

  // --- desaturate + high contrast + darken (the "vision" look) ---
  float luma = dot(scene, vec3(0.299, 0.587, 0.114));
  vec3 col = mix(scene, vec3(luma), 0.85 * I);
  col = mix(col, (col - 0.5) * 1.28 + 0.5, I);
  col *= mix(1.0, 0.72, I);

  // --- the shard with the future inside ---
  float d = shardSDF(c);
  float inside = smoothstep(0.012, -0.012, d); // 1 inside the shard
  float edge = smoothstep(0.05, 0.0, abs(d));  // glowing rim
  float shardVis = inside * reveal;

  // future sampled with a faint glassy refraction + a soft bloom lift
  vec2 vuv = uv + dir * 0.01 * sin(uTime * 1.5 + uv.y * 12.0) * reveal;
  vec3 vision = texture2D(uVisionTex, vuv).rgb;
  vision += pow(max(vision - 0.6, 0.0), vec3(1.5)) * 0.6;

  col = mix(col, vision, shardVis);
  col += edge * reveal * vec3(0.65, 0.82, 1.0) * (0.6 + 0.4 * sin(uTime * 3.0));

  // --- cracks radiating out from the shard ---
  float ang = atan(c.y, c.x);
  float cr = abs(fract(ang / 6.2831853 * 9.0 + 0.5) - 0.5);
  float cracks =
    smoothstep(0.03, 0.0, cr) * smoothstep(0.12, 0.5, rad) * I * (1.0 - shardVis);
  col += cracks * 0.35 * vec3(0.8, 0.9, 1.0);

  // --- vignette ---
  float vig = smoothstep(1.15, 0.35, rad * 1.25);
  col *= mix(1.0, vig, 0.65 * I);

  gl_FragColor = vec4(col, 1.0);
}
