// Balloon flight model. Temperatures in degrees F, everything else in metres and seconds.
import { height, floorAt, clamp, lerp, smooth, POWER_X, POWER_H, WORLD_END, hash } from './land.js';

export const AMBIENT = 52, REDLINE = 250, FT = 3.28084;
export const TANK_GAL = 15, BURN_RATE = 0.045, LOW_FUEL = 60;   // gallons, gallons per second, seconds of burning left
export const burnLeft = s => (s.fuel[0] + s.fuel[1]) / BURN_RATE;

// Limits. Real manuals allow about 1,000 ft/min either way and 250 F at the top. Near the ground the safe drop
// is smaller: these are the fastest drops a full burn can still catch (checked in tools/test-events.mjs).
export const CLIMB_MAX = 1000, STRIP_MELTS = 265, BURNER_BACK = 225, CARE = 0.75;
export const sinkMax = h => clamp(200 + h * 6.7, 300, 1000);   // h in metres, answer in ft/min

// Wind by height above ground. side: + drifts right of track, - drifts left.
export function makeWind(seed = Math.random()) {
  const v = n => 0.9 + hash(seed * 1000, n) * 0.2;
  return [
    { top: 60, mid: 25, speed: 3.6 * v(1), side: -1.3 * v(2), name: 'Low' },
    { top: 180, mid: 120, speed: 5.8 * v(3), side: 0.3, name: 'Middle' },
    { top: 320, mid: 250, speed: 7.2 * v(4), side: 2.4 * v(5), name: 'High' },
    { top: 520, mid: 410, speed: 8.6 * v(6), side: 4.2 * v(7), name: 'Top' },
  ];
}
export function windAt(layers, agl, x = 0) {
  let a = layers[0], b = layers[0], t = 0;
  for (let i = 0; i < layers.length - 1; i++) if (agl >= layers[i].mid) { a = layers[i]; b = layers[i + 1]; t = smooth(a.mid, b.mid, agl); }
  const k = lerp(0.5, 1, smooth(0, 22, agl)) * (1 - smooth(WORLD_END - 300, WORLD_END, x));
  return { x: lerp(a.speed, b.speed, t) * k, z: lerp(a.side, b.side, t) * k };
}

export const levelTemp = y => 182 + y * 0.022;            // temperature at which the balloon just floats

export function makeSim(layers) {
  const y = height(0, 0);
  return {
    layers, x: 0, y, z: 0, vx: 0, vy: 0, vz: 0, T: 182, plume: 0, fuel: [12, 12], tank: 0,
    burn: false, vent: false, hold: null, autoBurn: false, t: 0, onGround: true, grounded: 0, fill: 1, landed: false, tilt: 0,
    maxAgl: 0, dist: 0, burnTime: 0, touch: null, hops: 0, softest: null, dip: false, dipped: false, events: [], air: false,
    warn: { climb: 0, sink: 0, heat: 0, vent: 0, fuel: 0 }, dry: false, spill: 0, ventT: 0, cut: false, strip: false, maxUp: 0, maxDown: 0, maxT: 0,
  };
}
export const agl = s => s.y - (floorAt(s.x, s.z).kind === 'river' ? 0 : height(s.x, s.z));

export function step(s, dt) {
  if (s.landed) return;
  s.t += dt;
  const fl = floorAt(s.x, s.z), above = s.y - height(s.x, s.z);

  // Co-pilot: burns for you to stay level.
  s.autoBurn = false;
  if (s.hold !== null && !s.onGround) {
    const want = levelTemp(s.y) + clamp((s.hold - s.y) * 0.35, -9, 9) - s.vy * 7;
    s.autoBurn = s._ab ? s.T + s.plume < want + 1.2 : s.T + s.plume < want - 1.2;
    s._ab = s.autoBurn;
  }
  const firing = (s.burn || s.autoBurn) && s.fuel[0] + s.fuel[1] > 0 && !s.cut;
  s.firing = firing;
  if (firing) {
    if (s.fuel[s.tank] <= 0) { s.tank = 1 - s.tank; s.events.push('tank'); }
    s.fuel[s.tank] = Math.max(0, s.fuel[s.tank] - BURN_RATE * dt);
    s.burnTime += dt;
    s.plume += 3.4 * dt;                                   // heat leaves the burner now...
  }
  const up = s.plume * (1 - Math.exp(-dt / 2.4));           // ...and takes seconds to reach the crown
  s.plume -= up; s.T += up;
  s.T -= 0.5 * (s.T - AMBIENT) / 130 * dt;
  if (s.vent) s.T -= (s.onGround ? 7 : 3.6) * dt;
  s.spill = s.onGround ? 0 : clamp((s.vy * FT * 60 - CLIMB_MAX) / 200, 0, 1);   // climbing too fast pushes the top vent open
  s.T -= s.spill * 1.6 * dt;
  s.T = Math.max(s.T, AMBIENT + 20);
  if (!s.cut && s.T >= STRIP_MELTS) { s.cut = s.strip = true; s.events.push('strip'); }
  if (s.cut && s.T < BURNER_BACK) { s.cut = false; s.events.push('burner'); }

  const lift = (s.T - levelTemp(s.y)) * 0.016 * s.fill - (1 - s.fill) * 3;
  s.lift = lift;
  s.vy += (lift - 0.018 * s.vy * Math.abs(s.vy) - 0.035 * s.vy) * dt;

  const w = windAt(s.layers, above, s.x);
  const k = 1 - Math.exp(-dt / 5);
  if (!s.onGround) { s.vx += (w.x - s.vx) * k; s.vz += (w.z - s.vz) * k; }

  const px = s.x;
  s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt;
  s.dist += Math.hypot(s.vx, s.vz) * dt;

  const f = floorAt(s.x, s.z);
  if (s.y <= f.y) {
    const v = -s.vy;
    if (f.kind === 'ground') {
      if (!s.onGround && s.air) {
        if (s.touch === null || v > s.touch) s.touch = Math.max(v, 0);
        s.hops++; s.events.push('touch');
      }
      s.y = f.y; s.vy = v > 1.1 ? v * 0.28 : Math.max(0, s.vy);
      s.onGround = s.vy === 0;
    } else if (f.kind === 'river') {
      if (!s.dip) { s.dip = true; s.dipped = true; s.events.push('dip'); }
      s.y = Math.max(f.y - 0.35, s.y); s.vy = Math.max(s.vy, s.y <= f.y - 0.34 ? 0 : s.vy * 0.9);
      s.vx *= Math.exp(-dt * 0.25);
    } else {                                               // treetops and roofs: a soft shove upward, never a crash
      s.vy = Math.max(s.vy, 1.4); s.T = Math.max(s.T, levelTemp(s.y) + 5);
      if (!s.brush || s.t - s.brush > 8) s.events.push(f.kind);
      s.brush = s.t;
      if (f.y - s.y > 1.5) s.y += Math.min(f.y - s.y, 9 * dt); else s.y = Math.max(s.y, f.y - 1.5);
    }
  } else {
    if (s.y > f.y + 0.05) s.onGround = false;
    if (s.y > f.y + 1.5) s.dip = false;
  }
  if (s.y - height(s.x, s.z) > 12) s.air = true;

  if (s.onGround) {
    const drag = Math.exp(-dt * 0.9);
    s.vx *= drag; s.vz *= drag; s.grounded += dt;
    if (s.air && s.vent) s.fill = Math.max(0, s.fill - dt / 5);
    if (s.air && s.fill < 0.45) { s.landed = true; s.vx = s.vz = s.vy = 0; s.events.push('landed'); }
  } else { s.grounded = 0; if (s.fill < 1) s.fill = Math.min(1, s.fill + dt / 8); }

  for (const wx of POWER_X) if (px < wx && s.x >= wx && s.y - height(wx, s.z) < POWER_H + 2) s.events.push('wires');
  watch(s, dt);
  s.maxAgl = Math.max(s.maxAgl, s.y - height(s.x, s.z));
}

// 0 fine, 1 careful, 2 over the limit. A reading has to drop a little below a line before the warning clears, so it doesn't flicker.
const level = (now, v, max) => v > max * (now === 2 ? 0.93 : 1) ? 2 : v > max * CARE * (now ? 0.93 : 1) ? 1 : 0;
function watch(s, dt) {
  const w = s.warn, fpm = s.vy * FT * 60, up = !s.onGround;
  w.climb = up ? level(w.climb, fpm, CLIMB_MAX) : 0;
  w.sink = up && s.air ? level(w.sink, -fpm, sinkMax(s.y - height(s.x, s.z))) : 0;
  w.heat = s.T >= REDLINE - (w.heat === 2 ? 4 : 0) ? 2 : s.T + s.plume >= 236 ? 1 : 0;
  s.ventT = s.vent && up ? s.ventT + dt : 0; w.vent = s.ventT > 3 ? 1 : 0;
  w.fuel = burnLeft(s) <= LOW_FUEL ? 2 : Math.min(...s.fuel) <= 0 ? 1 : 0;
  if (!s.dry && burnLeft(s) <= 0) { s.dry = true; s.events.push('dry'); }
  if (up) { s.maxUp = Math.max(s.maxUp, fpm); if (s.air) s.maxDown = Math.max(s.maxDown, -fpm); }
  s.maxT = Math.max(s.maxT, s.T);
}
