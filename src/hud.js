import * as L from './land.js';
import { windAt, levelTemp, burnLeft, sinkMax, CLIMB_MAX, CARE, REDLINE, FT, TANK_GAL } from './sim.js';
const $ = id => document.getElementById(id);
const MC = ['#a9c67c', '#e0d98c', '#6f9a55', '#b28e70', '#b9d487', '#5d7c50', '#ecd187', '#a9c67c'];
const PX = 5;                                              // metres per base-map pixel
let base;
function makeBase() {
  // drawn "travel up": map x = z (right of track), map y = -x
  const W = L.NZ * L.CELL_Z / PX, H = L.NX * L.CELL_X / PX; base = document.createElement('canvas'); base.width = W; base.height = H; const c = base.getContext('2d');
  const X = z => (z - L.ORG_Z) / PX, Y = x => H - (x - L.ORG_X) / PX;
  for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) { c.fillStyle = MC[L.cells[j * L.NX + i]]; c.fillRect(j * L.CELL_Z / PX, H - (i + 1) * L.CELL_X / PX, L.CELL_Z / PX + .5, L.CELL_X / PX + .5); }
  c.strokeStyle = '#f7f3ee'; c.lineWidth = 2; for (const r of L.ROADS_X) { c.beginPath(); c.moveTo(0, Y(r)); c.lineTo(W, Y(r)); c.stroke(); } c.beginPath(); c.moveTo(X(L.ROAD_Z), 0); c.lineTo(X(L.ROAD_Z), H); c.stroke();
  c.strokeStyle = '#4b95c4'; c.lineWidth = L.RIVER_HALF * 2 / PX; c.beginPath(); for (let z = L.ORG_Z; z < L.ORG_Z + L.NZ * L.CELL_Z; z += 20) c.lineTo(X(z), Y(L.riverX(z))); c.stroke();
  c.fillStyle = '#7d5a62'; for (const h of [...L.HOUSES, ...L.FARMS]) c.fillRect(X(h.z) - 1.5, Y(h.x) - 1.5, 3, 3);
  base.X = X; base.Y = Y;
}
function arrow(c, x, y, len, ang, col, w = 3) { c.save(); c.translate(x, y); c.rotate(ang); c.strokeStyle = c.fillStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(0, len / 2); c.lineTo(0, -len / 2 + 5); c.stroke(); c.beginPath(); c.moveTo(0, -len / 2 - 2); c.lineTo(-6, -len / 2 + 8); c.lineTo(6, -len / 2 + 8); c.fill(); c.restore(); }
export const windAngle = l => Math.atan2(l.side, l.speed);
export const windWords = l => { const a = windAngle(l) * 57.3; return `${Math.round(Math.hypot(l.speed, l.side) * 2.237)} mph ${a < -8 ? 'to the left' : a > 22 ? 'well to the right' : a > 8 ? 'to the right' : 'straight ahead'}`; };

export function drawMap(s, truckX) {
  if (!base) makeBase();
  const cv = $('map'), c = cv.getContext('2d'), W = cv.width, H = cv.height, k = .64, m = k / PX, cx = W / 2, cy = H * .84;   // m = px per metre
  const px = z => cx + (z - s.z) * m, py = x => cy - (x - s.x) * m;
  c.fillStyle = '#b9cf97'; c.fillRect(0, 0, W, H);
  c.drawImage(base, cx - base.X(s.z) * k, cy - base.Y(s.x) * k, base.width * k, base.height * k);
  c.setLineDash([3, 4]); c.strokeStyle = '#5b3a4a'; c.lineWidth = 2; for (const x of L.POWER_X) { c.beginPath(); c.moveTo(0, py(x)); c.lineTo(W, py(x)); c.stroke(); } c.setLineDash([]);
  for (const f of L.INVITED) { const x = px(f.z), y = py(f.x), a = f.hz * m, b = f.hx || f.hw * m; c.fillStyle = 'rgba(255,255,255,.35)'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.fillRect(x - a, y - b, a * 2, b * 2); c.strokeRect(x - a, y - b, a * 2, b * 2); c.strokeStyle = '#2a1a35'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 7, y - 7); c.lineTo(x + 7, y + 7); c.moveTo(x + 7, y - 7); c.lineTo(x - 7, y + 7); c.stroke(); }
  // where each wind level would carry you
  const y0 = py(s.x);
  for (const l of s.layers) { c.strokeStyle = 'rgba(42,26,53,.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, y0); c.lineTo(cx + l.side * 200 * m, y0 - l.speed * 200 * m); c.stroke(); }
  c.strokeStyle = '#d63a22'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(cx, y0); c.lineTo(cx + s.vz * 150 * m, y0 - s.vx * 150 * m); c.stroke();
  c.fillStyle = '#ffc233'; c.strokeStyle = '#2a1a35'; c.lineWidth = 2; c.fillRect(px(L.ROAD_Z) - 5, py(truckX) - 6, 10, 12); c.strokeRect(px(L.ROAD_Z) - 5, py(truckX) - 6, 10, 12);
  c.fillStyle = '#d63a22'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(cx, y0, 9, 0, 7); c.fill(); c.stroke();
}
export function drawLadder(s) {
  const cv = $('ladder'), c = cv.getContext('2d'), W = cv.width, H = cv.height, top = 480, Y = h => H - 14 - Math.min(h, top) / top * (H - 40), h = s.y - L.height(s.x, s.z);
  c.fillStyle = '#eaf4fb'; c.fillRect(0, 0, W, H); let y1 = Y(0);
  const tint = ['#cfe6f3', '#e4f1f8', '#cfe6f3', '#e4f1f8'];
  s.layers.forEach((l, i) => { const y2 = i === 3 ? 0 : Y(l.top); c.fillStyle = h < l.top && (i === 0 || h >= s.layers[i - 1].top) ? '#ffe39a' : tint[i]; c.fillRect(0, y2, W, y1 - y2); const m = (y1 + y2) / 2; arrow(c, 105, m, 38, windAngle(l), '#2a1a35', 4); c.fillStyle = '#2a1a35'; c.font = '700 21px Gabarito,sans-serif'; if (i < 3) { c.fillText(Math.round(l.top * FT / 50) * 50, 128, y2 + 20); } y1 = y2; });
  c.fillStyle = '#7fa24a'; c.fillRect(0, H - 14, W, 14);
  const y = Y(Math.max(0, h)); c.fillStyle = '#d63a22'; c.beginPath(); c.moveTo(10, y - 13); c.lineTo(40, y); c.lineTo(10, y + 13); c.fill(); c.fillRect(0, y - 1.5, 62, 3);
}
const RED = '#d63a22', AMBER = '#ffc233', GREEN = '#9ccb7f';
export const clock = t => { t = Math.floor(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const zones = z => { let a = 0; return `linear-gradient(90deg,${z.map(([b, c]) => { const t = `${c} ${a.toFixed(1)}% ${b.toFixed(1)}%`; a = b; return t; })})`; };
export function gauges(s, showH) {
  const fpm = s.vy * FT * 60, r = Math.round(fpm / 10) * 10;
  $('gAlt').textContent = Math.max(0, showH < 30 ? Math.round(showH * FT) : Math.round(showH * FT / 5) * 5).toLocaleString();
  const wn = s.warn, mark = (id, v) => { $(id).classList.toggle('over', v === 2); $(id).classList.toggle('care', v === 1); };
  mark('gVsBox', Math.max(wn.climb, wn.sink)); mark('gTBox', wn.heat);
  $('gVs').textContent = Math.abs(r).toLocaleString(); $('gVsL').textContent = wn.climb === 2 ? 'Up too fast' : wn.sink === 2 ? 'Down too fast' : r > 25 ? 'Climbing' : r < -25 ? 'Sinking' : 'Level';
  const at = f => 50 + Math.max(-1, Math.min(1, f / 1400)) * 49, dn = sinkMax(s.y - L.height(s.x, s.z));   // the safe band for dropping shrinks near the ground
  $('gVsBar').style.background = zones([[at(-dn), RED], [at(-dn * CARE), AMBER], [at(CLIMB_MAX * CARE), GREEN], [at(CLIMB_MAX), AMBER], [100, RED]]); $('gVsN').style.left = at(fpm) + '%';
  const pc = t => Math.max(0, Math.min(100, (t - 150) / 1.25)); $('gT').textContent = Math.round(s.T); $('gTL').textContent = wn.heat === 2 ? 'Too hot!' : 'Air at the top'; $('gTZone').style.background = zones([[pc(REDLINE - 14), GREEN], [pc(REDLINE), AMBER], [100, RED]]); $('gTN').style.left = pc(s.T) + '%'; $('gTLvl').style.left = pc(levelTemp(s.y)) + '%';
  mark('gFBox', wn.fuel); $('gFL').textContent = s.dry ? 'Empty!' : wn.fuel === 2 ? 'Low fuel!' : 'Propane'; $('gF').textContent = (s.fuel[0] + s.fuel[1]).toFixed(1); $('gFT').textContent = clock(burnLeft(s));
  s.fuel.forEach((f, i) => $('gF' + i).style.width = f / TANK_GAL * 100 + '%');
}
// The look ball: sky and ground as you are facing them, with a red arrow on the way you are drifting.
export function drawGyro(yaw, pitch) {
  const cv = $('gyro'), c = cv.getContext('2d'), W = cv.width, o = W / 2, R = o - 4, sp = Math.sin(pitch), cp = Math.cos(pitch);
  const P = (b, e) => { const h = Math.cos(e), f = h * Math.cos(b), u = Math.sin(e); return [o + h * Math.sin(b) * R, o - (u * cp - f * sp) * R, u * sp + f * cp]; };   // b from where you face, e above the horizon
  const line = pts => { c.beginPath(); let on = false; for (const [x, y, d] of pts) { if (d < 0) { on = false; continue; } on ? c.lineTo(x, y) : c.moveTo(x, y); on = true; } c.stroke(); };
  c.clearRect(0, 0, W, W); c.save(); c.beginPath(); c.arc(o, o, R, 0, 7); c.clip(); c.fillStyle = '#8fc4e6'; c.fillRect(0, 0, W, W);
  c.fillStyle = '#7fa24a'; c.beginPath(); for (let i = -18; i <= 18; i++) { const [x, y] = P(i / 18 * Math.PI / 2, 0); c.lineTo(x, y); } c.arc(o, o, R, 0, Math.PI); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 2; for (let k = 0; k < 12; k++) line(Array.from({ length: 25 }, (_, i) => P(k * Math.PI / 6 - yaw, (i / 24 - .5) * Math.PI)));
  c.strokeStyle = '#fffdfa'; c.lineWidth = 4; line(Array.from({ length: 73 }, (_, i) => P(i / 36 * Math.PI, 0)));
  const a = [P(-yaw, .5), P(-yaw - .3, .02), P(-yaw + .3, .02)]; if (P(-yaw, .2)[2] > 0) { c.fillStyle = '#d63a22'; c.strokeStyle = '#fffdfa'; c.lineWidth = 3; c.beginPath(); a.forEach(p => c.lineTo(p[0], p[1])); c.closePath(); c.stroke(); c.fill(); }
  c.restore(); c.strokeStyle = '#2a1a35'; c.lineWidth = 6; c.beginPath(); c.arc(o, o, R, 0, 7); c.stroke();
}
export function toast(title, text, ms = 6500) { const d = document.createElement('div'), b = document.createElement('b'); b.textContent = title; d.append(b, text); $('toasts').append(d); while ($('toasts').children.length > 2) $('toasts').firstChild.remove(); setTimeout(() => d.remove(), ms); }
