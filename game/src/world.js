// Deterministic valley geography: sea, beach, river, town flat, pine ranges.
// Everything is a pure function of (x, z) so screenshots and replays match.

import { WORLD } from "./config.js";

export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function smoothstep(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function riverCenterX(z) {
  return 650 + Math.sin(z * 0.00055) * 520 + Math.sin(z * 0.0017) * 140;
}

export function terrainHeight(x, z) {
  // Sea floor west, rising through beach and farmland to eastern ranges.
  let h = -26 + smoothstep(-2600, -700, x) * 46;
  h += smoothstep(900, 3600, x) * 780;
  h += smoothstep(2400, 5200, Math.abs(z)) * 260;
  // Rolling hills and ridge detail.
  h += Math.sin(x * 0.0011 + z * 0.0006) * 55 * smoothstep(-600, 1600, x);
  h += Math.sin(x * 0.0042) * Math.cos(z * 0.0036) * 26 * smoothstep(0, 2200, x);
  h += Math.sin((x + z) * 0.009) * 7 * smoothstep(-900, 900, x);
  // Carve the river valley.
  const riverDist = Math.abs(x - riverCenterX(z));
  const valley = 1 - smoothstep(120, 900, riverDist);
  h = h * (1 - valley * 0.72) + 14 * valley;
  // Flatten the town and the harbour strip.
  const townDist = Math.hypot(x - WORLD.town.x, z - WORLD.town.z);
  const townFlat = 1 - smoothstep(500, 1250, townDist);
  h = h * (1 - townFlat) + 30 * townFlat;
  const stripDist = Math.hypot(x - WORLD.runway.x, z - WORLD.runway.z);
  const stripFlat = 1 - smoothstep(650, 1500, stripDist);
  h = h * (1 - stripFlat) + 24 * stripFlat;
  return h;
}

export function biomeColor(x, z, h, slope) {
  // Returns [r,g,b] for a terrain quad centre.
  if (h < 2) return [38, 112, 160];                    // sea shallows edge
  if (h < 13) return [232, 205, 150];                  // sand
  const riverDist = Math.abs(x - riverCenterX(z));
  if (riverDist < 95 && h < 60) return [52, 140, 185]; // river water
  const townDist = Math.hypot(x - WORLD.town.x, z - WORLD.town.z);
  if (townDist < 780) {
    const block = hash2(Math.floor(x / 180), Math.floor(z / 180));
    return block > 0.5 ? [168, 172, 150] : [150, 164, 138]; // town blocks / parks
  }
  if (h > 920) return slope > 0.55 ? [132, 128, 130] : [214, 220, 226]; // rock / snowcap
  if (h > 640) return [74, 116, 76];                   // high pine
  if (h > 360) return [62, 108, 72];                   // pine forest
  if (h > 170) return [92, 142, 78];                   // hill pasture
  // Patchwork farmland near the valley floor.
  const field = hash2(Math.floor(x / 340), Math.floor(z / 340));
  if (field > 0.72) return [196, 176, 96];             // wheat
  if (field > 0.45) return [118, 168, 84];             // crop green
  return [96, 156, 86];                                // meadow
}

// Scattered props, generated once from a fixed seed grid.
export function buildProps() {
  const trees = [], houses = [], boats = [], turbines = [];
  for (let gx = -5200; gx <= 5600; gx += 260) {
    for (let gz = -5600; gz <= 5600; gz += 260) {
      const jx = gx + (hash2(gx, gz) - 0.5) * 190;
      const jz = gz + (hash2(gz, gx * 1.7) - 0.5) * 190;
      const h = terrainHeight(jx, jz);
      const townDist = Math.hypot(jx - WORLD.town.x, jz - WORLD.town.z);
      const stripDist = Math.hypot(jx - WORLD.runway.x, jz - WORLD.runway.z);
      if (h > 150 && h < 640 && townDist > 950) {
        trees.push({ x: jx, z: jz, y: h, s: 0.8 + hash2(jx, jz) * 0.9 });
      } else if (h > 18 && h < 150 && townDist < 760 && stripDist > 500) {
        houses.push({ x: jx, z: jz, y: h, s: 0.8 + hash2(jz, jx) * 0.7, hue: hash2(jx * 3, jz) });
      } else if (h < -4 && jx < -1500 && hash2(jx, jz * 2) > 0.86) {
        boats.push({ x: jx, z: jz, y: 0, a: hash2(jz, jx) * Math.PI * 2 });
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = 2100 + i * 330, z = -2600 + i * 720;
    turbines.push({ x, z, y: terrainHeight(x, z) });
  }
  return { trees, houses, boats, turbines };
}

export function buildClouds() {
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: -5200 + hash2(i, 11) * 10400,
      z: -5600 + hash2(i, 23) * 11200,
      y: 980 + hash2(i, 37) * 520,
      s: 240 + hash2(i, 41) * 420,
    });
  }
  return clouds;
}

export function onRunway(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) < r.width * 0.72 && Math.abs(z - r.z) < r.length * 0.52;
}

export function groundAt(x, z) {
  if (onRunway(x, z)) return 26;
  return Math.max(0, terrainHeight(x, z));
}
