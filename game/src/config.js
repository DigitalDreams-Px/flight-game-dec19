// Kestrel Relief Run — sortie definitions and tuning constants.
// A little orange rescue plane flies mail, medicine and supply drops
// over a invented coastal valley: sea to the west, a river town in the
// middle, pine ranges to the east, one grass-strip runway by the harbour.

export const WORLD = {
  seaLevel: 0,
  runway: { x: 420, z: -2600, heading: 0, length: 1500, width: 90 },
  town: { x: 700, z: 300, radius: 850 },
  harbour: { x: -350, z: -2100 },
  lighthouse: { x: -1150, z: -1500 },
  bounds: 7200,
};

export const PLANE = {
  stallSpeed: 34,        // knots-ish units shown on the HUD
  cruiseSpeed: 118,
  maxSpeed: 185,
  maxPitch: 0.52,
  maxRoll: 1.05,
  turnRate: 0.62,
  climbRate: 46,
  fuelBurn: 0.55,        // percent per second at full throttle
};

export const SORTIES = [
  {
    id: "coastal-mail",
    name: "1 · Coastal Mail",
    brief: "Thread the orange rings down the coast, then land at Harbour Strip.",
    sky: "morning",
    wind: 3,
    fuel: 100,
    parSeconds: 150,
    start: { x: -900, y: 620, z: -4200, heading: 0.12, speed: 112 },
    rings: [
      { x: -950, y: 600, z: -3200, r: 150 },
      { x: -700, y: 520, z: -2100, r: 140 },
      { x: -250, y: 470, z: -1050, r: 135 },
      { x: 250, y: 430, z: -150, r: 130 },
      { x: 620, y: 500, z: 850, r: 130 },
      { x: 420, y: 560, z: 1900, r: 145 },
    ],
    drop: null,
  },
  {
    id: "river-rescue",
    name: "2 · River Rescue",
    brief: "Fly the river low, press SPACE over the red cross to drop medicine, then land.",
    sky: "midday",
    wind: 5,
    fuel: 88,
    parSeconds: 165,
    start: { x: 300, y: 540, z: 3400, heading: Math.PI, speed: 108 },
    rings: [
      { x: 420, y: 430, z: 2400, r: 125 },
      { x: 760, y: 360, z: 1450, r: 120 },
      { x: 700, y: 330, z: 500, r: 115 },
      { x: 300, y: 360, z: -450, r: 120 },
    ],
    drop: { x: 650, z: -1150, r: 330, label: "DROP ZONE" },
  },
  {
    id: "range-crossing",
    name: "3 · Range Crossing",
    brief: "Climb through the pine passes at dusk. Gusts shove the wings — stay smooth.",
    sky: "dusk",
    wind: 11,
    fuel: 82,
    parSeconds: 180,
    start: { x: 500, y: 700, z: -3600, heading: 0.35, speed: 120 },
    rings: [
      { x: 1300, y: 900, z: -2400, r: 150 },
      { x: 2300, y: 1180, z: -1200, r: 145 },
      { x: 2900, y: 1320, z: 150, r: 140 },
      { x: 2300, y: 1050, z: 1400, r: 140 },
      { x: 1100, y: 760, z: 2500, r: 150 },
    ],
    drop: null,
  },
  {
    id: "storm-relief",
    name: "4 · Storm Relief",
    brief: "Rain, a crosswind and a dark strip. Rings, a drop, and your best landing.",
    sky: "storm",
    wind: 16,
    fuel: 76,
    parSeconds: 190,
    start: { x: -1500, y: 780, z: 2600, heading: 2.55, speed: 122 },
    rings: [
      { x: -700, y: 680, z: 1500, r: 145 },
      { x: 100, y: 560, z: 550, r: 135 },
      { x: 750, y: 470, z: -350, r: 130 },
    ],
    drop: { x: 150, z: -1500, r: 360, label: "RELIEF DROP" },
  },
];

export const SKIES = {
  morning: { top: "#2e6fb8", mid: "#7db8e8", low: "#f6d9a8", sun: "#fff3c4", fog: "rgba(190,220,245,0.55)", light: 1.0 },
  midday:  { top: "#1f6fd0", mid: "#6fc3f2", low: "#dff4ff", sun: "#ffffff", fog: "rgba(200,232,250,0.45)", light: 1.08 },
  dusk:    { top: "#2b2a63", mid: "#b5527a", low: "#ffb36b", sun: "#ffd9a0", fog: "rgba(240,170,140,0.45)", light: 0.86 },
  storm:   { top: "#26384a", mid: "#4d6a80", low: "#9db4bd", sun: "#dfe9ec", fog: "rgba(150,175,185,0.62)", light: 0.72 },
};
