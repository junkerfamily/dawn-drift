// Flies the balloon with a simple pilot, no graphics: node tools/test-flight.mjs
import { makeWind, makeSim, step, agl, FT, levelTemp } from '../src/sim.js';
import { INVITED, invitedAt, typeAt, TYPE_NAME, height, floorAt, POWER_X } from '../src/land.js';
let ok = 0, runs = 30;
{ // response to one 5 s burn from level flight
  const s = makeSim(makeWind(.5)); s.y = 200; s.onGround = false; s.air = true; s.T = levelTemp(200); s.x = 3300;
  let out = [];
  for (let i = 0; i < 60 * 40; i++) { s.burn = i < 300; step(s, 1 / 60); if (i % 300 === 0) out.push((s.vy * FT * 60).toFixed(0)); }
  console.log('fpm every 5s after a 5s burn:', out.join(' '));
}
for (let r = 0; r < runs; r++) {
  const s = makeSim(makeWind(r / runs)); s.T = 186; const ev = {}; let near = 0;
  const target = INVITED[r % INVITED.length];
  for (let i = 0; i < 60 * 1500 && !s.landed; i++) {
    const h = agl(s), dx = target.x - 60 - s.x;
    let goal = 120;
    if (dx > 0) { const eta = dx / 6, need = (target.z - s.z) / eta; goal = need < -.6 ? 28 : need < .5 ? 110 : need < 2 ? 210 : 320; }
    if (POWER_X.some(p => p > s.x && p - s.x < 260)) goal = Math.max(goal, 70);
    if (dx < 420 && invitedAt(s.x + s.vx * 25, s.z + s.vz * 25)) goal = -5; else if (s.x > target.x + 150) goal = s.x < 5200 && typeAt(s.x + 100, s.z) === 5 ? 60 : -5;
    if (s.t < 40) goal = 100;
    const wantV = Math.max(-2.2, Math.min(2.5, (goal - h) * .04)), sink = h < 25 && goal < 0 ? -.7 : wantV;
    s.burn = s.T + s.plume < levelTemp(s.y) + (sink - s.vy) * 7 + sink * 3;
    s.vent = s.onGround && s.air || (sink < -.5 && s.vy > sink + 1.2);
    if (s.onGround && s.air) s.burn = false;
    step(s, 1 / 60);
    for (const e of s.events.splice(0)) ev[e] = (ev[e] || 0) + 1;
  }
  const f = invitedAt(s.x, s.z); if (s.landed) ok++;
  if (f) near++;
  console.log(r, s.landed ? 'landed' : 'STILL UP', (s.t / 60).toFixed(1) + 'min', 'x' + s.x.toFixed(0), 'z' + s.z.toFixed(0), f ? '** ' + f.name : TYPE_NAME[typeAt(s.x, s.z)], 'touch', s.touch?.toFixed(2), 'max ft', (s.maxAgl * FT).toFixed(0), 'fuel', (s.fuel[0] + s.fuel[1]).toFixed(1), JSON.stringify(ev));
}
console.log(ok + '/' + runs + ' landed');
