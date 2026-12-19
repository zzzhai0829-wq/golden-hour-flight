// The world: a golden coastline with a bay to the west, patchwork fields and
// hills to the east, a harbour town, a lighthouse point, wind turbines on the
// ridge, and runway 36/18 on the flat. Terrain height is an analytic function
// so physics and rendering always agree.

import { WORLD } from './config.js';
import { mulberry32, hash2, clamp, smoothstep } from './random.js';

// The shoreline curves: sea lies west of shoreX(z).
export function shoreX(z) {
  return -950 + 320 * Math.sin(z / 1500) + 140 * Math.sin(z / 620 + 1.7);
}

export function terrainHeight(x, z) {
  const shore = shoreX(z);
  if (x < shore - 60) return -14; // open sea floor, drawn as water
  // Rolling hills rising to the east, a ridge far east, gentle coast plain.
  let h = 10
    + 46 * Math.max(0, Math.sin(x / 900 + 0.6)) * Math.max(0, Math.cos(z / 1100))
    + 130 * smoothstep(900, 3200, x)
    + 60 * smoothstep(1400, 3400, Math.abs(z)) * smoothstep(-200, 1200, x)
    + 9 * Math.sin(x / 210) * Math.cos(z / 260);
  // Beach shelf near the waterline.
  h = h * smoothstep(shore - 40, shore + 420, x) + 2 * (1 - smoothstep(shore - 40, shore + 420, x));
  // Flatten the airfield plateau around the runway and apron.
  const field = smoothstep(620, 300, Math.abs(x)) * smoothstep(1150, 700, Math.abs(z));
  h = h * (1 - field) + WORLD.fieldElevation * field;
  // Flatten the harbour town terrace.
  const townD = Math.hypot(x + 620, z - 420);
  const town = smoothstep(520, 260, townD);
  h = h * (1 - town) + 16 * town;
  return h;
}

export const isWater = (x, z) => x < shoreX(z) - 30;
export const onRunway = (x, z) =>
  Math.abs(x) <= WORLD.runwayHalfWidth && Math.abs(z) <= WORLD.runwayHalfLength;

// --- Static scenery, generated once from a fixed seed -----------------------

const rng = mulberry32(20261219);

export const HOUSES = [];
for (let i = 0; i < 90; i++) {
  const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 330;
  const x = -620 + Math.cos(a) * r, z = 420 + Math.sin(a) * r * 1.25;
  if (isWater(x, z)) continue;
  HOUSES.push({
    x, z, w: 14 + rng() * 16, d: 12 + rng() * 14, h: 8 + rng() * 15,
    rot: (rng() - 0.5) * 0.7,
    wall: ['#f3e2c7', '#e8cfae', '#dfe6ea', '#f0d5c0', '#e6e0d2'][i % 5],
    roof: ['#b5563c', '#8c4a3a', '#6e5a52', '#a34a3f', '#7a6a5f'][i % 5],
  });
}

export const TREES = [];
for (let i = 0; i < 700; i++) {
  const x = -800 + rng() * 3600, z = -2600 + rng() * 5200;
  if (isWater(x, z) || Math.abs(x) < 190 && Math.abs(z) < 800) continue;
  if (Math.hypot(x + 620, z - 420) < 300) continue;
  TREES.push({ x, z, s: 7 + rng() * 9, tone: rng() });
}

export const TURBINES = [];
for (let i = 0; i < 7; i++) {
  TURBINES.push({ x: 1500 + i * 260 + rng() * 90, z: -1500 + i * 430, phase: rng() * 6.28 });
}

export const CLOUDS = [];
for (let i = 0; i < 34; i++) {
  CLOUDS.push({
    x: -4200 + rng() * 8400, y: 880 + rng() * 560, z: -4200 + rng() * 8400,
    s: 190 + rng() * 340, puffs: 4 + (rng() * 3 | 0), seed: rng() * 100,
  });
}

export const LIGHTHOUSE = { x: shoreX(1180) + 40, z: 1180 };
export const HANGARS = [
  { x: 120, z: -260, w: 54, d: 40, h: 17 },
  { x: 128, z: -150, w: 44, d: 34, h: 14 },
  { x: -118, z: 300, w: 48, d: 36, h: 15 },
];

// Patchwork field colour for a terrain cell, by height and a stable hash.
export function groundColour(x, z, h, light) {
  if (isWater(x, z)) return null;
  const n = hash2(Math.round(x / 100), Math.round(z / 100));
  let r, g, b;
  if (Math.abs(x) < 420 && Math.abs(z) < 980) {
    // Mown airfield grass, stripes running with the runway.
    const stripe = Math.floor((x + 420) / 105) % 2;
    r = stripe ? 96 : 112; g = stripe ? 146 : 162; b = stripe ? 72 : 82;
  }
  else if (h < 4) { r = 232; g = 205; b = 150; }                  // sand
  else if (h > 150) { r = 148; g = 146; b = 152; }                // high rock
  else if (h > 95) { r = 96; g = 116; b = 74; }                   // hill scrub
  else if (x > 260 && n < 0.34) { r = 196; g = 164; b = 92; }     // wheat
  else if (x > 260 && n < 0.52) { r = 128; g = 158; b = 84; }    // pasture
  else if (n < 0.16) { r = 74; g = 122; b = 62; }                 // copse green
  else { r = 104; g = 152; b = 78; }                              // meadow
  const v = (0.92 + n * 0.16) * light;
  return `rgb(${clamp(r * v, 0, 255) | 0},${clamp(g * v, 0, 255) | 0},${clamp(b * v, 0, 255) | 0})`;
}
