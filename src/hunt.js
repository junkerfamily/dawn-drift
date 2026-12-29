// The scavenger hunt: what to find, where the hidden things go, and whether a click found one. No 3D here, so Node can test it.
import * as L from './land.js';
const { clamp, lerp } = L;

// far: how close you must be (metres). high: how high you must be to make it out. size: rough radius, for clicking.
export const FINDS = [
  { id: 'church', name: 'Church steeple', short: 'the church', clue: 'In the village', far: 1200, size: 13, say: 'That steeple makes a handy landmark. Pilots love those.' },
  { id: 'fish', name: 'Someone fishing', short: 'someone fishing', clue: 'Follow the river', far: 450, size: 3, say: "Found them! They're catching about as much as we are." },
  { id: 'balloon', name: 'Another balloon', short: 'another balloon', clue: "Ours doesn't count", far: 1600, size: 9, say: "There's another one. Give them a wave!" },
  { id: 'scarecrow', name: 'Scarecrow', short: 'the scarecrow', clue: 'In the corn. Stay low', far: 280, size: 4.5, say: "That's him! Best-dressed fellow in the county.", closer: 'Could be a scarecrow, could be a farmer. Get closer.' },
  { id: 'heart', name: 'Giant heart', short: 'the giant heart', clue: 'Best seen from up high', far: 1000, high: 60, size: 32, say: 'Somebody planted that for someone special. You can only read it from up here.', climb: 'Something pink is growing down there. Climb to see what it is.' },
  { id: 'cow', name: 'Purple cow', short: 'the purple cow', clue: 'Could be anywhere', far: 450, size: 3.5, say: 'A PURPLE COW! Nobody back home is going to believe us.', closer: 'Is that cow... purple? Get closer.' },
];

// Roughly where flights drift, every 300 m, from test flights.
const DRIFT = [0, -40, 10, 95, 160, 205, 220, 230];
const drift = x => { const k = clamp(x / 300, 0, DRIFT.length - 1.001), i = Math.floor(k); return lerp(DRIFT[i], DRIFT[i + 1], k - i); };
const clear = (x, z) => L.riverDist(x, z) > 85 && Math.abs(z - L.ROAD_Z) > 30 && ![...L.ROADS_X, ...L.POWER_X].some(a => Math.abs(x - a) < 30) && !L.nearFarm(x, z, 55) && !L.villageAt(x, z) && !L.invitedAt(x, z);

// A random field of one of these types, near the line z = near(x). Widens the search until it finds one.
export function hide(types, x0, x1, near, wide, taken = [], rnd = Math.random) {
  for (let w = wide; w < 1200; w *= 1.4) {
    const spots = [];
    for (let j = 1; j < L.NZ - 1; j++) for (let i = 0; i < L.NX; i++) {
      const x = L.ORG_X + (i + .5) * L.CELL_X, z = L.ORG_Z + (j + .5) * L.CELL_Z;
      if (x >= x0 && x <= x1 && Math.abs(z - near(x)) < w && types.includes(L.cells[j * L.NX + i]) && clear(x, z) && !taken.some(t => Math.hypot(t.x - x, t.z - z) < 160)) spots.push({ x, z });
    }
    if (spots.length) return spots[Math.floor(rnd() * spots.length)];
  }
  return null;
}
export function hideAll(rnd = Math.random) {
  const scarecrow = hide([L.CORN], 250, 2000, drift, 170, [], rnd), heart = hide([L.MEADOW, L.HAY, L.STUBBLE], 500, 2000, drift, 330, [scarecrow], rnd);
  return { scarecrow, heart, cow: hide([L.COWS, L.MEADOW], 350, 1900, drift, 230, [scarecrow, heart], rnd) };
}
// Flown past the cow without spotting her? She turns up again further along.
export const cowMoves = (cow, x, z, rnd = Math.random) => x > cow.x + 480 && x < 4600 ? hide([L.COWS, L.MEADOW], x + 380, x + 1000, () => z, 230, [], rnd) : null;

// marks: [{ id, sx, sy, r, dist }] on the screen. Returns the best thing under the click and what to make of it.
export function judge(marks, x, y, h, found, slack = 26) {
  let best = null;
  for (const m of marks) {
    const f = FINDS.find(q => q.id === m.id), off = Math.hypot(m.sx - x, m.sy - y) / Math.max(slack, m.r * 1.15);
    if (off > 1 || m.dist > f.far * 2.2) continue;
    const verdict = found.has(f.id) ? 'again' : m.dist > f.far ? 'far' : f.high && h < f.high ? 'low' : 'found', rank = off + (verdict === 'again' ? 5 : 0);
    if (!best || rank < best.rank) best = { f, verdict, rank };
  }
  return best;
}
