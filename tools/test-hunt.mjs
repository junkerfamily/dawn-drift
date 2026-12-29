// Checks the scavenger hunt's hiding places and clicking: node tools/test-hunt.mjs
import * as L from '../src/land.js';
import { FINDS, hideAll, cowMoves, judge } from '../src/hunt.js';
const check = (n, ok, x = '') => { console.log(ok ? 'ok  ' : 'FAIL', n, x); if (!ok) process.exitCode = 1; };
const spots = { scarecrow: new Set(), heart: new Set(), cow: new Set() }; let bad = 0, close = 0, moved = 0, tries = 0;
for (let n = 0; n < 500; n++) {
  const h = hideAll(), v = Object.values(h);
  if (v.some(p => !p)) { bad++; continue; }
  for (const k in h) spots[k].add(h[k].x + ',' + h[k].z);
  if (L.typeAt(h.scarecrow.x, h.scarecrow.z) !== L.CORN || v.some(p => ['river', 'roofs', 'trees'].includes(L.floorAt(p.x, p.z).kind) || L.invitedAt(p.x, p.z))) bad++;
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) if (Math.hypot(v[a].x - v[b].x, v[a].z - v[b].z) < 130) close++;
  for (let x = 600; x < 4600; x += 400) { tries++; const p = cowMoves({ x: x - 500 }, x, 200); if (p) { moved++; if (p.x < x + 300 || L.floorAt(p.x, p.z).kind !== 'ground') bad++; } }
}
check('every hiding place is a sensible one', !bad, bad + ' bad'); check('nothing hides on top of something else', !close);
check('places change from flight to flight', Object.values(spots).every(s => s.size >= 3), Object.entries(spots).map(([k, s]) => k + ' ' + s.size).join(', '));
check('a missed cow turns up again', moved === tries, `${moved}/${tries}`);
const at = (id, dist, sx = 100, sy = 100, r = 5) => ({ id, dist, sx, sy, r }), J = (m, h = 100, f = new Set()) => judge(m, 104, 100, h, f)?.verdict;
check('close click finds it', J([at('cow', 200)]) === 'found'); check('too far says so', J([at('cow', 700)]) === 'far'); check('much too far is nothing', J([at('cow', 1500)]) === undefined);
check('heart needs height', J([at('heart', 200)], 20) === 'low' && J([at('heart', 200)], 90) === 'found'); check('a miss is a miss', J([at('cow', 200, 300, 300)]) === undefined);
check('found things do not block new ones', judge([at('church', 200), at('cow', 200, 110)], 100, 100, 50, new Set(['church'])).f.id === 'cow'); check('six things', FINDS.length === 6);
