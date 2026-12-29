// Checks the river splash, power line, treetops and a hard landing: node tools/test-events.mjs
import { makeWind, makeSim, step, levelTemp } from '../src/sim.js';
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
