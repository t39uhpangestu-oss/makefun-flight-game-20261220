// The archipelago: deterministic island heightfield, runway, trees and clouds.
import { WORLD } from './config.js';

// Island peaks (x, z, radius, height in metres). The home island holds the runway.
export const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 46 },
  { x: 1750, z: 950, r: 950, h: 190 },
  { x: 2400, z: -800, r: 1050, h: 240 },
  { x: -1500, z: 900, r: 900, h: 170 },
  { x: -1900, z: -700, r: 1150, h: 265 },
  { x: 300, z: -1850, r: 900, h: 150 },
  { x: 900, z: 2100, r: 1000, h: 205 },
  { x: -600, z: 2400, r: 800, h: 130 },
  { x: 3300, z: 700, r: 900, h: 180 },
  { x: -3200, z: 300, r: 950, h: 195 },
];

function hash(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Terrain height in metres at world (x, z); below 0 is open sea. */
export function terrainHeight(x, z) {
  let h = -14;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isle.r;
    if (d < 1.35) {
      const dome = Math.max(0, 1 - d * d);
      h = Math.max(h, dome * dome * isle.h - 12);
    }
  }
  if (h > -6) {
    h += (smoothNoise(x / 260, z / 260) - 0.5) * 34 * Math.min(1, Math.max(0, h) / 60);
    h += (smoothNoise(x / 70, z / 70) - 0.5) * 7;
  }
  // Flatten the airfield plateau around the runway so landings are fair.
  const rw = WORLD.runway;
  const ax = Math.abs(x - rw.x), az = Math.abs(z - rw.z);
  const flat = Math.max(ax / (rw.length / 2 + 260), az / 300);
  if (flat < 1) {
    const t = flat * flat * (3 - 2 * flat);
    h = rw.elevation + (h - rw.elevation) * t;
  }
  return h;
}

export function isOnRunway(x, z) {
  const rw = WORLD.runway;
  return Math.abs(x - rw.x) <= rw.length / 2 && Math.abs(z - rw.z) <= rw.width / 2;
}

/** Deterministic scatter: palm-ish trees and rocks that sit on dry land. */
export function scatterProps(cx, cz, radius) {
  const props = [];
  const cell = 130;
  const x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      const r = hash(gx * 3.7, gz * 9.1);
      if (r < 0.42) continue;
      const x = gx * cell + hash(gx, gz) * cell;
      const z = gz * cell + hash(gz, gx) * cell;
      const h = terrainHeight(x, z);
      if (h < 3 || isOnRunway(x, z)) continue;
      if (Math.abs(z) < 90 && Math.abs(x) < 800) continue; // keep the strip clear
      props.push({ x, z, h, kind: r > 0.9 ? 'rock' : 'tree', s: 0.8 + hash(gx + 9, gz) * 0.9 });
    }
  }
  return props;
}

/** Puffy low clouds drifting slowly east, seeded so every flight matches. */
export function cloudsAt(time) {
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    const seedX = (hash(i, 7) - 0.5) * 9000;
    const seedZ = (hash(i, 13) - 0.5) * 9000;
    clouds.push({
      x: ((seedX + time * 7 + 4500) % 9000) - 4500,
      z: seedZ,
      y: 520 + hash(i, 21) * 420,
      s: 90 + hash(i, 31) * 170,
    });
  }
  return clouds;
}
