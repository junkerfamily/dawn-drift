// Checks the river splash, power line, treetops and a hard landing: node tools/test-events.mjs
import { makeWind, makeSim, step, levelTemp, sinkMax, burnLeft, FT } from '../src/sim.js';
import { riverX, height, floorAt, typeAt, POWER_X } from '../src/land.js';
const fly = (init, sec, act = () => {}) => { const s = makeSim(makeWind(.5)); Object.assign(s, { onGround: false, air: true }, init); const ev = []; let min = 1e9; for (let i = 0; i < sec * 60; i++) { act(s, i / 60); step(s, 1 / 60); min = Math.min(min, s.y); ev.push(...s.events.splice(0)); } return { s, ev, min }; };
const check = (n, ok, x = '') => { console.log(ok ? 'ok  ' : 'FAIL', n, x); if (!ok) process.exitCode = 1; };
let r = fly({ x: riverX(200) - 20, z: 200, y: 4, vy: -1, T: 175, vx: 1 }, 8); check('river splash', r.ev.includes('dip') && r.min >= -.4 && !r.s.landed, r.min.toFixed(2));
r = fly({ x: riverX(200) - 30, z: 200, y: 4, vy: -1, T: 175, vx: 1 }, 40, (s, t) => s.burn = t > 6 && t < 14 && s.T + s.plume < 198); check('can burn out of the river', r.s.y > 15, r.s.y.toFixed(1));
r = fly({ x: POWER_X[0] - 20, z: 60, y: height(POWER_X[0], 60) + 9, vx: 5, T: 183 }, 8); check('low over the wires is caught', r.ev.includes('wires'));
r = fly({ x: POWER_X[0] - 20, z: 60, y: height(POWER_X[0], 60) + 40, vx: 5, T: 183 }, 8); check('high over the wires is fine', !r.ev.includes('wires'));
let w; for (let x = 1400; x < 4000 && !w; x += 20) for (let z = -400; z < 900; z += 20) if (typeAt(x, z) === 5 && floorAt(x, z).kind === 'trees') { w = { x, z }; break; }
r = fly({ ...w, y: height(w.x, w.z) + 14, vy: -2, T: 175 }, 20); check('treetops push you up', r.ev.includes('trees') && !r.s.landed && r.min > height(w.x, w.z) + 5);
r = fly({ x: 2250, z: 130, y: height(2250, 130) + 60, T: 160 }, 60); check('falling with no burn still lands safely', r.ev.includes('touch') && r.s.touch < 9, 'touch ' + r.s.touch.toFixed(1) + ' m/s');
r = fly({ x: 2250, z: 130, y: height(2250, 130) + 6, T: 180 }, 60, s => s.vent = s.onGround); check('vent on the ground ends the flight', r.s.landed);
r = fly({ x: 5700, z: 200, y: 200, T: 188 }, 300, s => s.burn = s.T < 187); check('stays inside the map', r.s.x < 5950, r.s.x.toFixed(0));
r = fly({ x: 0, z: 0, y: 300, T: 184, fuel: [.2, .1] }, 200, s => s.burn = true); check('runs dry without breaking', r.s.fuel[0] + r.s.fuel[1] === 0 && Number.isFinite(r.s.y));

// ---- limits ----
const up = { x: 3300, z: 200, y: 60 };
{ const seen = {}; r = fly({ ...up, T: levelTemp(60) }, 70, (s, t) => { s.burn = true; for (const k of ['climb', 'heat']) if (s.warn[k] === 2) seen[k] ??= t.toFixed(0); if (s.cut) seen.cut ??= t.toFixed(0); });
  check('holding the burner down gets you in trouble', seen.climb && seen.heat && seen.cut && r.ev.includes('strip'), JSON.stringify(seen) + ` max ${r.s.maxUp.toFixed(0)} fpm ${r.s.maxT.toFixed(0)}F`); }
r = fly({ ...up, T: levelTemp(60) }, 180, s => s.burn = !s.strip); check('burner comes back after cooling', r.ev.includes('burner') && !r.s.cut);
{ let bad = 0; r = fly({ ...up, T: levelTemp(60) }, 40, (s, t) => { s.burn = t < 8; if (Math.max(s.warn.climb, s.warn.heat, s.warn.sink) === 2) bad++; }); check('an ordinary 8 s burn is never scolded', !bad, r.s.maxUp.toFixed(0) + ' fpm'); }
r = fly({ ...up, y: 300, T: levelTemp(300) }, 20, s => s.vent = true); check('holding the vent warns you', r.s.warn.vent === 1 && r.s.warn.sink === 2);
{ let worst = 0; for (const h of [15, 30, 45, 60, 90, 120, 200]) { const f = sinkMax(h), v = f / FT / 60, y = height(2250, 130) + h; // drop at exactly the limit, react 2 s late
  const s = makeSim(makeWind(.5)); s.layers.forEach(l => { l.speed = .1; l.side = 0; }); Object.assign(s, { onGround: false, air: true, x: 2250, z: 130, y, vy: -v, T: levelTemp(y) - (.018 * v * v + .035 * v) / .016 });
  for (let i = 0; i < 3600 && s.touch === null && s.vy < 0; i++) { s.burn = i > 120; step(s, 1 / 60); } worst = Math.max(worst, (s.touch || 0) * FT * 60); }
  check('a drop at the red line can still be caught', worst < 300, 'worst touch ' + worst.toFixed(0) + ' fpm'); }
{ const seen = {}; r = fly({ ...up, T: levelTemp(60), fuel: [2, 4] }, 1500, (s, t) => { s.burn = s.T + s.plume < levelTemp(s.y) + (120 - s.y) * .1; const k = s.dry ? 'dry' : s.warn.fuel; seen[k] ??= [t.toFixed(0) + 's', burnLeft(s).toFixed(0) + ' left']; });
  check('fuel goes yellow, red, then dry, once each', seen[0] && seen[1] && seen[2] && seen.dry && r.ev.filter(e => e === 'dry').length === 1 && r.ev.filter(e => e === 'tank').length === 1, JSON.stringify(seen)); check('running dry still gets you down', r.ev.includes('touch'), 'touch ' + (r.s.touch * FT * 60).toFixed(0) + ' fpm'); }
