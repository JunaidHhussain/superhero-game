// Locked 5-colour palettes, one per chapter (brief §9).
// Colours are stored as 0xRRGGBB numbers so they can be fed straight into
// Three.js (new THREE.Color(palette.ground), renderer.setClearColor, etc.).

export interface Palette {
  /** Human-readable chapter name. */
  name: string;
  /** Scene clear / fog colour. */
  background: number;
  /** Ground plane colour. */
  ground: number;
  /** Primary directional ("key") light colour. */
  key: number;
  /** Ambient / fill light colour. */
  ambient: number;
  /** Signature accent (UI highlights, emissive details). */
  accent: number;
}

export const palettes = {
  // Ch.1 — Sun-drenched, dusty market. Warm oranges, terracotta, fabric.
  ch1Market: {
    name: 'Karachi Market',
    background: 0x140d08,
    ground: 0xb5651d,
    key: 0xffd9a0,
    ambient: 0x4a2f1a,
    accent: 0xe07b39,
  },
  // Ch.2 — Night, rain, neon reflections. Cold blues, sickly greens.
  ch2Slum: {
    name: 'The Slum That Forgot',
    background: 0x06090d,
    ground: 0x1b2a30,
    key: 0x6fd0c4,
    ambient: 0x15323a,
    accent: 0x39e0a8,
  },
  // Ch.3 — Sterile brutalist white halls, red accents.
  ch3Archive: {
    name: 'The Archive Tower',
    background: 0x0e0f12,
    ground: 0xd9dde2,
    key: 0xffffff,
    ambient: 0x9aa3ad,
    accent: 0xe23a3a,
  },
  // Ch.4 — Liminal, dreamlike. Soft pastels, particles in the air.
  ch4Mira: {
    name: 'Mira',
    background: 0x171320,
    ground: 0xc9b8e8,
    key: 0xfbe0ec,
    ambient: 0x6a5f88,
    accent: 0xb38cf0,
  },
  // Ch.5 — Underground archive of glass jars. Gothic, awe-inspiring.
  ch5Curator: {
    name: "The Curator's Truth",
    background: 0x05060a,
    ground: 0x14161f,
    key: 0x8fb7ff,
    ambient: 0x232a3d,
    accent: 0x6fa8ff,
  },
  // Ch.6 — Fragmenting infinite space of every possible future.
  ch6Uplink: {
    name: 'Everything, All At Once',
    background: 0x020203,
    ground: 0x0b0b14,
    key: 0xffffff,
    ambient: 0x3a3a55,
    accent: 0xf2c14e,
  },
} satisfies Record<string, Palette>;

export type PaletteKey = keyof typeof palettes;

const CHAPTER_PALETTE_ORDER: PaletteKey[] = [
  'ch1Market',
  'ch2Slum',
  'ch3Archive',
  'ch4Mira',
  'ch5Curator',
  'ch6Uplink',
];

/** Resolve the palette for a 1-based chapter index (clamped). */
export function paletteForChapter(chapter: number): Palette {
  const index = Math.min(
    Math.max(chapter - 1, 0),
    CHAPTER_PALETTE_ORDER.length - 1,
  );
  return palettes[CHAPTER_PALETTE_ORDER[index]];
}
