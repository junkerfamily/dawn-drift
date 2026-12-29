// The countryside, as plain maths (no 3D here, so it can be tested in Node).
// x = direction of travel (west), z = right of travel (north), y = up. Metres.
export const CELL_X = 150, CELL_Z = 130, NX = 50, NZ = 30;
export const ORG_X = -1125, ORG_Z = -1950 + 65;           // cell edges fall on x = 75 + 150k, z = 65 + 130k
export const HAY = 1, CORN = 2, PLOW = 3, COWS = 4, WOODS = 5, STUBBLE = 6, MEADOW = 0, LAUNCH = 7;
export const TYPE_NAME = ['meadow', 'cut hay field', 'standing corn', 'ploughed field', 'cow pasture', 'woods', 'wheat stubble', 'launch field'];
export const ROAD_Z = 65, ROADS_X = [525, 1875, 3075, 4275, 5475];
export const POWER_X = [1887, 3087], POWER_H = 14;
export const RIVER_HALF = 46;
export const WORLD_END = 5900;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };

export const riverX = z => 1150 + 90 * Math.sin(z * 0.0035) + 40 * Math.sin(z * 0.0081 + 2);
export const riverDist = (x, z) => Math.abs(x - riverX(z));
export const overRiver = (x, z) => riverDist(x, z) < RIVER_HALF;

function raw(x, z) {
  const d = riverDist(x, z);
  const hills = 14 + 9 * Math.sin(x * 0.0031 + 1.3) * Math.cos(z * 0.0027) + 5 * Math.sin(x * 0.0073 + z * 0.0041);
  return 1.6 * smooth(44, 62, d) + hills * smooth(60, 440, d);
}
const PAD = raw(0, 0);
export function height(x, z) {
  const r = Math.hypot(x, z);
  return r < 160 ? lerp(PAD, raw(x, z), smooth(55, 160, r)) : raw(x, z);
}

// Fields whose owners have said yes to balloons. i,j = first cell, 2 x 2 cells each.
export const INVITED = [
  { name: "Miller's hay field", i: 21, j: 15, type: HAY },
  { name: 'the Okafor place', i: 24, j: 18, type: STUBBLE },
  { name: "the Dunns' hay field", i: 29, j: 15, type: HAY },
  { name: 'Long Meadow', i: 32, j: 19, type: MEADOW },
  { name: "Petersen's back forty", i: 36, j: 14, type: STUBBLE },
  { name: "Aunt Bea's meadow", i: 39, j: 17, type: MEADOW },
].map(f => ({ ...f, x: ORG_X + (f.i + 1) * CELL_X, z: ORG_Z + (f.j + 1) * CELL_Z, hw: CELL_X, hz: CELL_Z }));

export const cells = new Uint8Array(NX * NZ), ids = new Uint8Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const r = hash(i, j, 1), k = j * NX + i;
  cells[k] = r < .17 ? MEADOW : r < .33 ? HAY : r < .53 ? CORN : r < .65 ? PLOW : r < .76 ? COWS : r < .86 ? WOODS : STUBBLE;
  ids[k] = 1 + Math.floor(hash(i, j, 2) * 240);
}
const put = (i, j, t, id) => { cells[j * NX + i] = t; if (id) ids[j * NX + i] = id; };
for (const [n, f] of INVITED.entries()) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) put(f.i + a, f.j + b, f.type, 245 + n);
export const cellAt = (x, z) => [clamp(Math.floor((x - ORG_X) / CELL_X), 0, NX - 1), clamp(Math.floor((z - ORG_Z) / CELL_Z), 0, NZ - 1)];
const [li, lj] = cellAt(0, 0);
for (let a = -1; a < 2; a++) for (let b = -1; b < 1; b++) put(li + a, lj + b, a || b ? MEADOW : LAUNCH, 244);
put(li + 4, lj, CORN); put(li + 3, lj + 1, WOODS); put(li + 5, lj - 1, WOODS);
export const typeAt = (x, z) => { const [i, j] = cellAt(x, z); return cells[j * NX + i]; };
export const invitedAt = (x, z) => INVITED.find(f => Math.abs(x - f.x) < f.hw && Math.abs(z - f.z) < f.hz);

// Farmyards, on field corners beside a road.
export const FARMS = [];
for (const rx of ROADS_X) for (let j = 3; j < NZ - 3; j += 3) {
  const x = rx - 42, z = ORG_Z + j * CELL_Z + 40 + hash(rx, j) * 40;
  if (!invitedAt(x, z) && riverDist(x, z) > 130 && Math.abs(z - ROAD_Z) > 40) FARMS.push({ x, z, r: hash(j, rx) });
}
export const VILLAGE = { x: 760, z: 330 };
export const HOUSES = [];
for (let n = 0; n < 22; n++) {
  const row = n % 2, x = VILLAGE.x - 130 + Math.floor(n / 2) * 25 + hash(n, 3) * 6, z = VILLAGE.z + (row ? 17 : -17) + (hash(n, 4) - .5) * 6;
  if (Math.abs(x - VILLAGE.x) > 14 || !row) HOUSES.push({ x, z, r: hash(n, 5), turn: row ? Math.PI : 0 });
}
const inVillage = (x, z) => Math.abs(x - VILLAGE.x) < 165 && Math.abs(z - VILLAGE.z) < 55;
export const nearFarm = (x, z, d) => FARMS.some(f => Math.hypot(f.x - x, f.z - z) < d);
export const villageAt = inVillage;

// How high the basket can sink before it is touching something.
export function floorAt(x, z) {
  const h = height(x, z);
  if (overRiver(x, z)) return { y: 0, kind: 'river' };
  if (inVillage(x, z)) return { y: h + 9, kind: 'roofs' };
  if (nearFarm(x, z, 26)) return { y: h + 9, kind: 'roofs' };
  if (typeAt(x, z) === WOODS) return { y: h + 10, kind: 'trees' };
  return { y: h, kind: 'ground' };
}
