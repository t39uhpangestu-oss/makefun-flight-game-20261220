// Ring Runner tuning: units, limits and the three-sortie mission ladder.
export const WORLD = {
  seaLevel: 0,
  runway: { x: 0, z: 0, length: 900, width: 72, headingDeg: 90, elevation: 6 },
  islandField: 5200,
  ceilingFt: 9500,
};

export const PLANE = {
  maxSpeedKt: 168,
  stallKt: 52,
  rotateKt: 68,
  cruiseKt: 118,
  maxClimbMs: 17,
  fuelCapacity: 100,
  fuelBurnPerSec: 0.42,
  hullMax: 100,
};

export const MISSIONS = [
  {
    name: 'Sortie 1 — First Rings',
    brief: 'Take off east, thread 4 rings over the bay, then land back on runway 09.',
    rings: [
      { x: 900, y: 190, z: 60, r: 62 },
      { x: 1700, y: 260, z: 520, r: 58 },
      { x: 1500, y: 330, z: 1250, r: 58 },
      { x: 500, y: 260, z: 900, r: 62 },
    ],
    parSeconds: 150,
  },
  {
    name: 'Sortie 2 — Low over the Isles',
    brief: 'Stay low and fast: 5 rings skim the island chain. Mind the hills and your fuel.',
    rings: [
      { x: 800, y: 120, z: -500, r: 52 },
      { x: 1600, y: 95, z: -1100, r: 48 },
      { x: 2400, y: 150, z: -700, r: 52 },
      { x: 2300, y: 220, z: 300, r: 52 },
      { x: 1100, y: 180, z: 500, r: 56 },
    ],
    parSeconds: 170,
  },
  {
    name: 'Sortie 3 — The Long Tour',
    brief: 'Six rings around the whole archipelago, then a greaser landing to finish.',
    rings: [
      { x: -900, y: 300, z: 700, r: 60 },
      { x: -1900, y: 420, z: -200, r: 56 },
      { x: -1200, y: 260, z: -1300, r: 56 },
      { x: 300, y: 200, z: -1700, r: 56 },
      { x: 1800, y: 320, z: -900, r: 60 },
      { x: 1400, y: 240, z: 700, r: 60 },
    ],
    parSeconds: 240,
  },
];

export const SCORE = { ring: 500, ringCenterBonus: 250, landing: 800, greaserBonus: 400, fuelLeftPerPoint: 4 };
