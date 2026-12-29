import * as THREE from '../vendor/three.module.js';
import * as L from './land.js';
import { makeSim, makeWind, windAt, step, levelTemp, burnLeft, BURNER_BACK, FT } from './sim.js';
import { makeWorld } from './world.js';
import { makeBalloon, SCHEMES } from './balloon.js';
import { makeAudio } from './audio.js';
import { STEPS, holdable, makeTweens } from './preflight.js';
import { FINDS, hideAll, cowMoves, judge } from './hunt.js';
import { drawMap, drawLadder, gauges, clock, toast, drawGyro } from './hud.js';

const $ = id => document.getElementById(id), { clamp, lerp, smooth, height } = L;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('dawndrift.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('dawndrift.' + k, JSON.stringify(v)); } catch {} } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
await new Promise(r => setTimeout(r, 30));                 // let the title paint first

const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .5, 12000);
const world = makeWorld(scene), bal = makeBalloon(scene), audio = makeAudio(), layers = makeWind(), sim = makeSim(layers), tw = makeTweens();

const g = {
  layers, sim, bal, audio, tw, fill: [0, 0], fire: false, hiss: 0, light: 0, scheme: SCHEMES.find(s => s.id === store.get('scheme')) || SCHEMES[0], toast: say,
  pibal: { on: false, h: 0, x: 0, z: 0 }, releasePibal() { this.pibal.on = true; pib.visible = true; g.setCam('pibal'); }, launch, setCam,
  setScheme(s) { this.scheme = s; bal.setScheme(s); store.set('scheme', s.id); },
};
bal.setScheme(g.scheme);
const pib = new THREE.Mesh(new THREE.SphereGeometry(.55, 16, 12), new THREE.MeshLambertMaterial({ color: '#e8402a', emissive: '#e8402a', emissiveIntensity: .5, fog: false })); pib.visible = false; scene.add(pib);

let phase = 'title', T = 0, simT = 0, fast = false, view = 'outside', camName = 'title', stepN = -1, ctl = null, truckX = -16, day = 0, braced = false, launchedAt = 0;
const seen = new Map(), snaps = [], keys = {};
function say(a, b, ms) { if (/truck/i.test(a)) audio.radio(); toast(a, b, ms); }

// ---------- cameras: offset from the balloon + point to look at, also relative ----------
const CAMS = {
  title: { p: [-37, 3.2, -30], t: [3, 13, 3] }, wide: { p: [-15, 4.5, -17], t: [4, 3.500, 4] }, basket: { p: [-3.8, 2.7, -6.2], t: [.2, 1.3, 0] }, burner: { p: [-4.2, 2.9, -7.4], t: [.3, 3, 0] },
  long: { p: [-9, 8.5, -23], t: [9, 2, 0] }, stand: { p: [-16, 6, -33], t: [5, 8, 0] }, launch: { p: [-19, 3, -27], t: [1, 9, 0] }, inside: { p: [6.5, 2.6, .4], t: [24, 7, 0] }, pack: { p: [-13, 9, -25], t: [7, 3, 0] },
};
const cp = new THREE.Vector3(...CAMS.title.p), ct = new THREE.Vector3(...CAMS.title.t), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
let yaw = .62, pitch = .2, dist = 60, byaw = 0, bpitch = -.12, drift = 0;
function setCam(n) { camName = n; drift = 0; }
let drag = null; const ptr = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', e => { ptr.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!ptr.has(e.pointerId)) return; ptr.set(e.pointerId, e);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) dist = clamp(dist * pinch / d, 24, 150); pinch = d; return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; turn(dx, dy);
});
const inBasket = () => view === 'basket' && phase === 'fly';
function turn(dx, dy) { home = false; if (inBasket()) { byaw -= dx * .005; bpitch = clamp(bpitch + dy * .005, -1.35, 1.4); } else { yaw += dx * .005; pitch = clamp(pitch + dy * .004, -.35, 1.4); } }
// the gyroscope in the corner: arrows turn your head, the ball can be dragged, a click on it faces forward
const look = { x: 0, y: 0, until: 0, down: false }; let home = false, ball = null, gyroKey = '';
function setLook(b, on) { b.classList.toggle('held', on); if (on) { [look.x, look.y] = b.dataset.look.split(',').map(Number); look.down = true; look.until = T + .2; home = false; } else look.down = false; }
function steerLook(dt) {
  if (look.down || T < look.until) { const a = dt * 1.3; if (inBasket()) { byaw += look.x * a; bpitch = clamp(bpitch + look.y * a, -1.35, 1.4); } else { yaw += look.x * a; pitch = clamp(pitch - look.y * a * .8, -.35, 1.4); } }
  if (home) { const k = 1 - Math.exp(-dt * 6), to = (v, g) => v + Math.atan2(Math.sin(g - v), Math.cos(g - v)) * k; if (inBasket()) { byaw = to(byaw, 0); bpitch = to(bpitch, -.12); home = Math.hypot(Math.sin(byaw / 2), bpitch + .12) > .003; } else { yaw = to(yaw, .62); pitch = to(pitch, .2); home = Math.hypot(Math.sin((yaw - .62) / 2), pitch - .2) > .003; } }
  const a = inBasket() ? byaw : yaw, p = inBasket() ? bpitch : -pitch, k = a.toFixed(2) + p.toFixed(2); if (k !== gyroKey) { gyroKey = k; drawGyro(a, p); }
}
const gyro = $('gyro'), faceFront = () => { home = true; };
gyro.addEventListener('pointerdown', e => { ball = { x: e.clientX, y: e.clientY, moved: 0 }; gyro.setPointerCapture(e.pointerId); });
gyro.addEventListener('pointermove', e => { if (!ball) return; const dx = e.clientX - ball.x, dy = e.clientY - ball.y; ball.x = e.clientX; ball.y = e.clientY; ball.moved += Math.abs(dx) + Math.abs(dy); if (ball.moved > 4) turn(dx * 2.5, dy * 2.5); });
gyro.addEventListener('pointerup', () => { if (ball && ball.moved <= 4) faceFront(); ball = null; }); gyro.addEventListener('pointercancel', () => { ball = null; });
gyro.addEventListener('keydown', e => { if (e.key === 'Enter') faceFront(); });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { ptr.delete(e.pointerId); pinch = 0; const o = [...ptr.values()][0]; if (o) drag = { x: o.clientX, y: o.clientY }; });
canvas.addEventListener('wheel', e => { e.preventDefault(); dist = clamp(dist * (1 + e.deltaY * .001), 24, 150); }, { passive: false });

function placeCamera(dt) {
  const o = bal.root.position, narrow = clamp(1.15 / camera.aspect, 1, 2.1); let near = .5;
  bal.people[0].visible = bal.people[1].visible && !(phase === 'fly' && view === 'basket');
  const inside = phase === 'fly' && view === 'basket'; bal.people[1].position.set(inside ? -.5 : .6, .1, inside ? -.05 : .38);
  if (inside) {
    near = .08; camera.position.set(o.x + .5, o.y + 1.8, o.z - .05); v1.set(Math.cos(byaw) * Math.cos(bpitch), Math.sin(bpitch), Math.sin(byaw) * Math.cos(bpitch));
    camera.lookAt(v2.copy(camera.position).add(v1)); cp.set(-9, 6, -8); ct.set(0, 4, 0);
  } else {
    if (phase === 'fly') { const d = dist * narrow; v1.set(-Math.cos(yaw) * Math.cos(pitch) * d, 10 + Math.sin(pitch) * d, -Math.sin(yaw) * Math.cos(pitch) * d); v2.set(6, 8.5, 0); }
    else {
      const c = CAMS[camName] || CAMS.wide; v1.set(...c.p); v2.set(...c.t); if (camName !== 'inside') { v1.sub(v2).multiplyScalar(camName === 'title' || camName === 'basket' ? narrow : narrow * 1.05).add(v2); }
      if (camName === 'pibal') { v1.set(-24, 3, -14); const p = pib.position; v2.set(clamp(p.x - o.x, -10, 260), clamp(p.y - o.y, 3, 400), p.z - o.z); }
      if (!calm) { drift += dt; v1.x += Math.sin(drift * .12) * (camName === 'inside' ? .3 : 1.6); v1.y += Math.sin(drift * .17) * .3; }
    }
    const k = 1 - Math.exp(-dt * (camName === 'inside' && phase !== 'fly' ? 4 : 1.9) * (ptr.size || ball || look.down || home ? 5 : 1)); cp.lerp(v1, k); ct.lerp(v2, k);
    camera.position.copy(o).add(cp); const h = height(camera.position.x, camera.position.z) + (camName === 'inside' ? .3 : 1.4); if (camera.position.y < h) camera.position.y = h;
    camera.lookAt(v2.copy(o).add(ct));
  }
  if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
}
function resize() { const w = innerWidth, h = innerHeight; document.body.classList.toggle('on-ground', phase !== 'fly'); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = camera.aspect < .8 ? 62 : 50;
  // leave room for the card or title: shift the picture away from it
  const card = phase === 'title' || phase === 'prep' || phase === 'pack'; if (card && w > 900) camera.setViewOffset(w, h, -w * .13, 0, w, h); else if (card && w <= 760) camera.setViewOffset(w, h, 0, h * .2, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ---------- launch field ----------
function showStep(n) {
  ctl?.end?.(); stepN = n; const s = STEPS[n]; $('card').hidden = false; $('cardStep').textContent = `Step ${n + 1} of ${STEPS.length}`; $('cardTitle').textContent = s.title; $('cardText').textContent = s.text;
  $('cardBody').replaceChildren(); $('cardNext').hidden = true; $('cardNext').textContent = 'Next'; $('skip').hidden = !!s.last; setCam(s.cam);
  ctl = s.build(g, $('cardBody'), () => { if (stepN !== n) return; $('cardNext').hidden = false; audio.done(); $('cardNext').scrollIntoView({ block: 'nearest' }); }) || {}; $('card').scrollTop = 0;
}
$('cardNext').onclick = () => { audio.start(); if (phase === 'prep') showStep(stepN + 1); };
function morning() { Object.assign(bal.st, { out: 0, fill: 0, up: 0, tip: 0, spin: 0 }); for (const x of [...bal.bags, ...bal.tanks, ...bal.people, bal.hoses]) x.visible = false; bal.crew.forEach(c => c.visible = true); bal.rope.visible = true; }
function ready() { Object.assign(bal.st, { out: 1, fill: 1, up: 1, tip: 0, spin: 0 }); for (const x of [...bal.bags, ...bal.tanks, ...bal.people, bal.hoses]) x.visible = true; g.fill = [.8, .8]; pib.visible = false; }
function through(fn) { $('fade').classList.add('on'); setTimeout(() => { fn(); $('fade').classList.remove('on'); }, calm ? 0 : 500); }
function begin(skip) { audio.start(); if (phase !== 'title') return; through(() => { phase = 'prep'; document.body.classList.remove('is-title'); $('title').hidden = true; $('tools').hidden = false; $('cam').hidden = $('fast').hidden = true; resize(); if (skip) { ready(); showStep(STEPS.length - 1); } else { morning(); showStep(0); } cp.set(...CAMS[camName].p); ct.set(...CAMS[camName].t); }); }
$('start').onclick = () => begin(false); $('quick').onclick = () => begin(true);
$('skip').onclick = () => through(() => { ctl?.end?.(); ctl = null; tw.clear(); ready(); showStep(STEPS.length - 1); });

function launch() {
  if (phase !== 'prep') return; ctl?.end?.(); ctl = null; startHunt(); phase = 'fly'; launchedAt = T; ready(); bal.bags.forEach(b => b.visible = false); bal.rope.visible = false; for (const o of [...bal.crew, bal.fan]) scene.attach(o);
  sim.fuel = g.fill.map(f => f * 15); sim.T = Math.max(sim.T, levelTemp(sim.y) + 11); sim.plume = 3; $('card').hidden = true; $('hud').hidden = false; $('cam').hidden = $('fast').hidden = false; resize(); audio.horn();
  say('Chase truck', "You're off! Beautiful. Give her short burns and don't rush.");
}

// ---------- controls ----------
const setBurn = v => { sim.burn = v && phase === 'fly'; $('burn').classList.toggle('held', v); if (v && sim.hold !== null) toggleHold(false); }, setVent = v => { sim.vent = v && phase === 'fly'; $('vent').classList.toggle('held', v); if (v && sim.hold !== null) toggleHold(false); };
for (const b of document.querySelectorAll('#look button')) holdable(b, () => setLook(b, true), () => setLook(b, false));
holdable($('burn'), () => { audio.start(); setBurn(true); }, () => setBurn(false)); holdable($('vent'), () => setVent(true), () => setVent(false));
function toggleHold(v = sim.hold === null) { if (sim.onGround && v) return; sim.hold = v ? sim.y + sim.vy * 4 : null; $('hold').setAttribute('aria-pressed', v); }
function toggleFast(v = !fast) { fast = v; $('fast').setAttribute('aria-pressed', v); }
function toggleView() { view = view === 'outside' ? 'basket' : 'outside'; $('cam').textContent = view === 'outside' ? 'Basket view' : 'Outside view'; }
function toggleMute() { audio.start(); audio.mute(!audio.muted); $('mute').textContent = audio.muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', audio.muted); }
function brace() { if (braced) return; braced = true; $('brace').hidden = true; audio.click(); say('Passengers', 'Knees bent, holding on. Ready!'); }
$('hold').onclick = () => toggleHold(); $('fast').onclick = () => toggleFast(); $('cam').onclick = toggleView; $('mute').onclick = toggleMute; $('brace').onclick = brace; $('help').onclick = () => $('helpBox').showModal();
addEventListener('click', e => { const b = e.target.closest?.('#tools button,#controls button,#look button'); if (b && e.detail) b.blur(); });
addEventListener('keydown', e => {
  if (phase !== 'fly' || $('helpBox').open || $('log').open || e.metaKey || e.ctrlKey) return; const k = e.key.toLowerCase();
  if (k === ' ' || k === 'arrowup') { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); if (!e.repeat) setBurn(true); } else if (k === 'v' || k === 'arrowdown') { e.preventDefault(); if (!e.repeat) setVent(true); }
  else if (e.repeat) return; else if (k === 'h') toggleHold(); else if (k === 'c') toggleView(); else if (k === 'f') toggleFast(); else if (k === 'm') toggleMute(); else if (k === 'k') brace(); else if (k === '?') $('helpBox').showModal();
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (k === ' ' || k === 'arrowup') setBurn(false); if (k === 'v' || k === 'arrowdown') setVent(false); });
addEventListener('blur', () => { setBurn(false); setVent(false); });

// ---------- in the air ----------
// Going over a limit: red gauge, red screen edge, beeps, and somebody has a word with you.
const over = { climb: 0, sink: 0, heat: 0 }, was = {}, told = {}; let beep = 0, flap = 0;
const WORDS = {
  climb: [['Chase truck', "Easy on that burner! You're going up at over 1,000 feet a minute, and it's spilling heat out of the top."], ['Passengers', 'My ears just popped. Could we go up a little slower?'], ['Co-pilot', 'Up like a rocket again! Short burns, then wait.']],
  sink: [['Co-pilot', "We're dropping too fast for this height. Burn now. It takes a few seconds to catch us."], ['Passengers', 'I think my stomach is still up there!'], ['Chase truck', 'You are coming down like a piano. Get some heat in her!']],
  heat: [['Co-pilot', "It's 250 degrees up top. Let go of the burner before we cook the fabric!"], ['Co-pilot', 'Too hot again. Give the burner a rest.']],
};
function watchLimits(dt) {
  const w = sim.warn; let red = null;
  for (const k of ['heat', 'climb', 'sink']) {
    if (w[k] === 2) { red = k; if (was[k] !== 2) { over[k]++; toggleFast(false); if (!(T - told[k] < 12)) { told[k] = T; const l = WORDS[k], [a, b] = l[Math.min(over[k], l.length) - 1]; say(a, b); } } }
    was[k] = w[k];
  }
  if (w.fuel === 2 && was.fuel !== 2 && !sim.dry) { audio.alarm('fuel'); toggleFast(false); say('Co-pilot', `Only ${clock(burnLeft(sim))} of burning left. Let's land in the next open field we can reach.`, 9000); } was.fuel = w.fuel;
  $('danger').classList.toggle('on', !!red);
  if (!red) beep = 0; else if ((beep -= dt) <= 0) { beep = 1.5; audio.alarm(red); }
  bal.st.dent += (sim.spill - bal.st.dent) * Math.min(1, dt * 3); if (sim.spill > .1 && (flap -= dt) <= 0) { flap = .22; audio.flap(); }
}
function setCooling(v) { if (sim.dry) return; $('burn').classList.toggle('off', v); $('burn').firstChild.textContent = v ? 'Too hot' : 'Burn'; $('burn').lastChild.textContent = v ? 'cooling down' : 'hold · Space'; }
const spot = (id, title, text) => { if (seen.has(id)) return; seen.set(id, title); toast(title, text); };
function events(h) {
  for (const e of sim.events.splice(0)) {
    if (e === 'touch') { audio.thud(clamp((sim.touch || 1) / 2, .3, 1.2)); if (sim.touch > 3.5 && !seen.has('thump')) { seen.set('thump', 'A landing nobody will forget'); toast('Passengers', 'OOF! Is everyone all right? That was less of a landing and more of an arrival.'); } }
    if (e === 'strip') { setCooling(true); toast('The heat strip melted', 'Way too hot. Your co-pilot shut the burner off until the top cools down, and this balloon will need an inspection.', 10000); }
    if (e === 'burner') { setCooling(false); toast('Burner back on', "She's cooled off. Short burns this time."); }
    if (e === 'dip') { audio.splash(); seen.set('dip', 'Dipped the basket in the river'); toast('Splash!', 'Pilots really do this. They call it a splash and dash. Burn to climb out.'); }
    if (e === 'trees') toast('Treetops', 'Brushing the leaves. Burn a little and float over the woods.');
    if (e === 'roofs') toast('Rooftops', 'Too close to the houses. Up we go.');
    if (e === 'tank') say('Co-pilot', `First tank is empty, so we're on the second. That's ${clock(burnLeft(sim))} of burning. Time to start picking a field.`, 9000);
    if (e === 'dry') { audio.alarm('fuel'); $('burn').classList.add('off'); $('burn').firstChild.textContent = 'Empty'; $('burn').lastChild.textContent = 'no propane'; toast('Out of propane', "That's the last of it. She'll cool and sink on her own now, so head for soft ground and bend your knees.", 10000); }
    if (e === 'landed') return landed();
    if (e === 'wires') { const s = [...snaps].reverse().find(q => L.POWER_X.every(x => q.x > x || x - q.x > 170)) || snaps[0]; through(() => { Object.assign(sim, { x: s.x, z: s.z, vx: s.vx, vz: s.vz, y: Math.max(s.y, height(s.x, s.z) + 45), vy: 1, T: levelTemp(s.y) + 7, plume: 3, onGround: false, events: [] }); }); toast('Power line!', "We'd never risk that one. Let's back up a little, and this time go well over the top.", 9000); return; }
  }
  const near = (o, d) => Math.hypot(o.x - sim.x, o.z - sim.z) < d;
  if (near(L.VILLAGE, 420)) spot('village', 'The village', 'Little church, sleepy streets. Dogs always bark at balloons.');
  if (near(world.boat.position, 330)) spot('fish', 'Someone fishing', 'They tipped their hat to you.');
  if (T - launchedAt > 45 && world.geese.position.distanceTo(bal.root.position) < 260) spot('geese', 'Geese', "They're at your height, going about their day.");
  const o = world.others.find(o => o.position.distanceTo(bal.root.position) < 300); if (o) spot('other', 'Another balloon', 'Wave! Rule of the air: the balloon below has right of way, since it cannot see up.');
  if (h < 110 && !seen.has('cows') && world.cows.some(c => near(c, 90))) { spot('cows', 'Cows', 'The burner makes them trot. Stay high over animals when you can.'); audio.moo(); }
}
// ---------- scavenger hunt: click what you spot ----------
const found = new Set(), hv = new THREE.Vector3(); let hides = null, hinted = false;
function startHunt() {
  hides = hideAll(); world.hidden.place(hides); found.clear(); $('hunt').open = (innerWidth > 940 || innerHeight > 900) && innerWidth > 760 && innerHeight >= 700;
  $('huntList').replaceChildren(...FINDS.map(f => { const li = document.createElement('li'), s = document.createElement('small'); li.id = 'find-' + f.id; li.textContent = f.name; s.textContent = f.clue; li.append(s); return li; })); $('huntN').textContent = `0 of ${FINDS.length}`;
}
function huntTick() {
  if (!hinted && T - launchedAt > 11) { hinted = true; toast('Co-pilot', "There's a scavenger hunt on. When you see something on the list, click it!"); }
  if (!found.has('cow')) { const p = cowMoves(hides.cow, sim.x, sim.z); if (p) { hides.cow = p; world.hidden.placeCow(p); } }
}
function marks() {                                          // where everything is on the screen right now
  const out = [], scale = innerHeight / 2 / Math.tan(camera.fov * Math.PI / 360), H = world.hidden;
  const add = (id, p, up, size) => { hv.set(p.x, p.y + up, p.z); const dist = hv.distanceTo(camera.position); hv.project(camera); if (hv.z < 1 && Math.abs(hv.x) < 1.1 && Math.abs(hv.y) < 1.1) out.push({ id, sx: (hv.x + 1) / 2 * innerWidth, sy: (1 - hv.y) / 2 * innerHeight, r: size * scale / dist, dist }); };
  const size = id => FINDS.find(f => f.id === id).size;
  add('church', world.church, 0, size('church')); add('fish', world.boat.position, 1, size('fish')); for (const o of world.others) add('balloon', o.position, 13, size('balloon'));
  add('scarecrow', H.scarecrow.position, 4, size('scarecrow')); add('heart', H.heart.at, 0, size('heart')); add('cow', H.cow.position, 3, size('cow'));
  return { out, add };
}
function ping(x, y, yes) { const d = document.createElement('div'); d.className = 'ping' + (yes ? ' yes' : ''); d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); setTimeout(() => d.remove(), 900); }
let joke = -99;
function huntClick(x, y, touch) {
  const { out, add } = marks(), slack = touch ? 36 : 26, hit = judge(out, x, y, sim.y - height(sim.x, sim.z), found, slack); ping(x, y, hit?.verdict === 'found');
  if (!hit) {
    if (T - joke < 6) return; const n = out.length; if (view === 'outside') add('us', bal.root.position, 13, 9); const us = out[n]; if (us && Math.hypot(us.sx - x, us.sy - y) < us.r) { joke = T; toast('Co-pilot', "That's us! We don't count."); return; }
    out.length = 0; for (const c of world.cows) if (Math.hypot(c.x - sim.x, c.z - sim.z) < 260) add('moo', { x: c.x, y: height(c.x, c.z), z: c.z }, 1, 1.5); if (out.some(m => Math.hypot(m.sx - x, m.sy - y) < Math.max(14, m.r))) { joke = T; audio.moo(); toast('Co-pilot', 'Just a regular cow. Keep looking!'); } return;
  }
  const f = hit.f; if (hit.verdict === 'again') return;
  if (hit.verdict === 'low') { toast('Co-pilot', f.climb); return; } if (hit.verdict === 'far') { toast('Co-pilot', f.closer || "Hard to tell from here. Let's drift closer."); return; }
  found.add(f.id); $('find-' + f.id).classList.add('on'); $('huntN').textContent = `${found.size} of ${FINDS.length}`; audio.done(); if (f.id === 'cow') audio.moo(); toast(f.name + '!', f.say);
  if (found.size === FINDS.length) setTimeout(() => { audio.horn(); toast('Found them all!', 'All six! Your co-pilot owes you breakfast.', 9000); }, 1800);
}
let tapAt = null;
canvas.addEventListener('pointerdown', e => { tapAt = ptr.size > 1 ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', e => { if (tapAt && phase === 'fly' && Math.hypot(e.clientX - tapAt.x, e.clientY - tapAt.y) < 7 && performance.now() - tapAt.t < 500) huntClick(e.clientX, e.clientY, e.pointerType === 'touch'); tapAt = null; });

let coachT = 0;
function coach(h) {
  const x = sim.x, wire = L.POWER_X.find(p => p > x && (p - x) / Math.max(sim.vx, 2) < 55), river = L.riverX(sim.z) - x; let m, warn = false;
  if (sim.onGround && sim.air) m = sim.vent ? 'Keep holding the vent. Let all the air out.' : 'You are down! Hold the vent open to empty the balloon.';
  else if (!sim.air) m = 'Easy does it. A short burn, then wait for it.';
  else if (sim.dry) { warn = true; m = wire && h < 90 ? 'Power line ahead and no propane. Vent now and land before it!' : h < 45 ? 'No propane left. Hold on tight and bend your knees!' : 'No propane left. We are coming down, so look for open ground.'; }
  else if (wire && h + Math.min(0, sim.vy) * Math.min(12, (wire - x) / Math.max(sim.vx, 2)) < 26) { m = `Power line in ${Math.max(0, Math.round((wire - x) * FT / 50) * 50)} ft. Burn now and go over it.`; warn = true; }
  else if (sim.warn.sink === 2) { warn = true; m = sim.vent ? 'Dropping too fast. Let go of the vent and burn!' : sim.firing || sim.plume > 4 ? (h < 20 ? 'Keep burning, and hold on tight!' : 'Good. Keep burning until the drop slows.') : 'Dropping too fast. Burn now!'; }
  else if (sim.cut) { warn = true; m = `Burner is off until the top cools to ${BURNER_BACK}°.`; }
  else if (sim.warn.heat === 2) { warn = true; m = sim.firing ? 'Too hot! Let go of the burner.' : 'Still too hot. Leave the burner alone.'; }
  else if (sim.warn.climb === 2) { warn = true; m = sim.firing ? 'Climbing too fast. Let go of the burner!' : 'Climbing too fast. A short pull on the vent will settle her.'; }
  else if (sim.warn.vent) { warn = true; m = 'Let go of the vent. Three seconds at a time is plenty.'; }
  else if (h > 14 && sim.warn.sink && !sim.firing && sim.plume < 3) m = h < 60 ? 'Sinking quickly for this height. A burn now will catch it.' : 'Picking up speed on the way down. Burn soon.';
  else if (h < 14 && sim.vy < 0 && river < -60) m = sim.vy < -1.4 ? 'A quick burn to soften it.' : 'Lovely. Let her settle.';
  else if (river > 700) m = h < 60 ? 'Climb a bit and look around. Short burns, then wait.' : 'Heat takes a few seconds to work. Try to float level.';
  else if (river > 60) m = 'River ahead. Stay high for the view, or drop low and skim it.';
  else if (river > -60) m = 'Over the river.';
  else {
    const f = L.INVITED.find(f => f.x + f.hw * .5 > x);
    if (!f) m = 'Past the last invited field. Any cut field or meadow will do.';
    else {
      const eta = Math.max(5, (f.x - x) / Math.max(sim.vx, 2)), need = (f.z - sim.z) / eta, off = f.z - (sim.z + sim.vz * eta), here = L.invitedAt(x, sim.z), d = Math.round((f.x - x) * FT / 100) * 100;
      if (here) m = h > 60 ? sim.vy < -2.3 ? `Right over ${here.name} and dropping quickly. Be ready to burn.` : `Right over ${here.name}, but still high. Vent, or save it for the next field.` : `This is ${here.name}. Bring her down gently.`;
      else if (Math.abs(off) < f.hz * .75) m = eta < h / 2 + 20 ? `${cap(f.name)} is dead ahead. Start down now.` : `On line for ${f.name}, ${d.toLocaleString()} ft ahead.`;
      else if (need > 4.4 || need < -1.7) { const n = L.INVITED[L.INVITED.indexOf(f) + 1]; m = n ? `Can't reach ${f.name} from here. Try ${n.name} next.` : 'Pick any cut field or meadow and settle in.'; }
      else m = off > 0 ? `${cap(f.name)} is off to the right. Climb to drift right.` : `${cap(f.name)} is off to the left. Go lower to drift left.`;
    }
  }
  if (sim.warn.fuel === 2 && !warn && sim.air && !sim.onGround) { warn = true; m = 'Low fuel! ' + (river > -60 ? 'Any cut field or meadow will do.' : m); }
  if ($('coach').textContent !== m) $('coach').textContent = m; $('coach').classList.toggle('warn', warn);
}
const cap = s => s[0].toUpperCase() + s.slice(1);

// ---------- down and packing up ----------
function landed() {
  phase = 'pack'; $('danger').classList.remove('on'); bal.st.dent = 0; setBurn(false); setVent(false); toggleFast(false); sim.hold = null; audio.done(); setCam('pack'); if (view === 'basket') toggleView();
  bal.st.fill = Math.max(.5, sim.fill); tw.add(bal.st, 'fill', .06, 8); tw.add(bal.st, 'up', 0, 7); $('hud').hidden = true; $('cam').hidden = $('fast').hidden = true; truckGoal = { x: sim.x - 4, z: sim.z + 9 }; resize();
  const inv = L.invitedAt(sim.x, sim.z), type = L.TYPE_NAME[L.typeAt(sim.x, sim.z)]; g.where = inv ? inv.name : `a ${type}`.replace('a wheat', 'wheat').replace('a standing', 'standing'); g.inv = inv; g.type = type;
  const farmer = inv ? `Good morning! Welcome to ${inv.name}. Coffee's on.` : type === 'standing corn' ? "That's my corn you're standing in! Well, no harm done, but you're helping me pick it." : type === 'cow pasture' ? 'You gave the cows something to talk about. Close the gate on your way out.' : type === 'ploughed field' ? 'Hope you brought your boots. It is muddy out here.' : 'Well, I did not expect visitors. You are welcome to pack up here.';
  tw.add({ a: 0 }, 'a', 1, 6.5, () => {
    say('The farmer', farmer, 9000); $('card').hidden = false; $('cardStep').textContent = 'Safely down'; $('skip').hidden = true; $('cardTitle').textContent = 'Pack her up'; $('cardText').textContent = 'What goes up has to go back in the bag. The truck is on its way with help.'; $('cardNext').hidden = true;
    const box = $('cardBody'); box.replaceChildren(); const jobs = [['Shut off the propane', () => audio.clip()], ['Squeeze the last air out', () => { audio.bag(); tw.add(bal.st, 'fill', 0, 3); }], ['Stuff the envelope in its bag', () => { audio.bag(); tw.add(bal.st, 'out', 0, 4, () => { audio.done(); setTimeout(logbook, 900); }); }]];
    const w = document.createElement('div'); w.className = 'checks'; box.append(w); jobs.forEach(([t, fn], i) => { const b = document.createElement('button'); b.textContent = t; b.disabled = i > 0; b.onclick = () => { if (b.classList.contains('on')) return; b.classList.add('on'); fn(); if (w.children[i + 1]) setTimeout(() => w.children[i + 1].disabled = false, i ? 2800 : 300); }; w.append(b); });
  });
}
let truckGoal = null;
function logbook() {
  const n = store.get('flights', 0) + 1; store.set('flights', n); const fpm = Math.round((sim.touch || 0) * FT * 60 / 10) * 10, feel = fpm < 110 ? 'Soft as a feather' : fpm < 230 ? 'A nice gentle one' : fpm < 400 ? 'A good solid bump' : fpm < 700 ? 'They felt that one' : 'Well, you are down';
  const d = $('log'), tens = v => (Math.round(v / 10) * 10).toLocaleString(), row = (a, b, red) => { const w = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; if (red) v.className = 'over'; w.append(t, v); return w; };
  const h = document.createElement('h2'); h.textContent = feel; const p = document.createElement('p'); p.textContent = `Flight ${n} in your logbook. You landed in ${g.where}.` + (g.inv ? ' The farmer is glad you came.' : '') + (braced ? ' Your passengers were ready for it.' : ' Next time, tell the passengers to bend their knees.');
  const dl = document.createElement('dl'), m = Math.floor(sim.t / 60); dl.append(row('In the air', `${m}:${String(Math.floor(sim.t % 60)).padStart(2, '0')}`), row('Distance', (sim.dist / 1609.34).toFixed(1) + ' miles'), row('Highest', Math.round(sim.maxAgl * FT / 10) * 10 + ' ft'), row('Touchdown', fpm + ' ft/min'), row('Propane used', (g.fill.reduce((a, b) => a + b * 15, 0) - sim.fuel[0] - sim.fuel[1]).toFixed(1) + ' gal', sim.dry), row('Burner on', Math.round(sim.burnTime) + ' sec'),
    row('Fastest climb', tens(sim.maxUp) + ' ft/min', over.climb), row('Fastest drop', tens(sim.maxDown) + ' ft/min', over.sink), row('Hottest', Math.round(sim.maxT) + '°F', over.heat));
  const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times', bad = [over.climb && `climbed too fast ${times(over.climb)}`, over.sink && `dropped too fast ${times(over.sink)}`, over.heat && `ran too hot ${times(over.heat)}`, sim.dry && 'ran the tanks dry'].filter(Boolean);
  const notes = document.createElement('p'); notes.className = 'notes'; notes.textContent = bad.length ? `Crew notes: ${bad.join(', ')}.` + (sim.strip ? ' The heat strip melted, so the balloon goes in for an inspection.' : '') : 'Crew notes: stayed inside the limits the whole way. Good hands.';
  const s = document.createElement('p'); s.className = 'seen'; s.textContent = seen.size ? 'Seen along the way: ' + [...seen.values()].map((t, i) => i ? t[0].toLowerCase() + t.slice(1) : t).join(', ') + '.' : 'You flew right past the sights this time. Look around more on the next one.';
  const hp = document.createElement('p'), names = l => l.map(f => f.short).join(', '), left = FINDS.filter(f => !found.has(f.id)); hp.className = 'hunt';
  hp.textContent = `Scavenger hunt: ${found.size} of ${FINDS.length}. ` + (left.length ? (found.size ? `You found ${names(FINDS.filter(f => found.has(f.id)))}. ` : '') + `Still out there: ${names(left)}.` : 'You found every single one!');
  const b = document.createElement('button'); b.className = 'big'; b.textContent = 'Fly again'; b.onclick = () => location.reload(); $('card').hidden = true; d.replaceChildren(h, p, dl, hp, notes, s, b); d.addEventListener('cancel', e => e.preventDefault()); d.showModal();
}

// ---------- every frame ----------
let hudT = 0, snapT = 0;
function tick(dt) {
  T += dt; tw.tick(dt); ctl?.tick?.(dt);
  if (phase === 'fly') {
    const n = Math.max(1, Math.round(dt * 60)) * (fast ? 3 : 1), d = dt * (fast ? 3 : 1) / n; for (let i = 0; i < n && phase === 'fly'; i++) step(sim, d);
    const f = L.floorAt(sim.x, sim.z), h = sim.y - (f.kind === 'river' ? 0 : height(sim.x, sim.z)); simT = sim.t;
    if ((snapT -= dt) < 0) { snapT = 3; snaps.push({ x: sim.x, y: sim.y, z: sim.z, vx: sim.vx, vz: sim.vz }); if (snaps.length > 60) snaps.shift(); }
    if (fast && h < 32 && sim.vy < 0) toggleFast(false);
    watchLimits(dt); huntTick(); events(h);
    if (phase === 'fly') { $('brace').hidden = braced || !(h < 45 && sim.vy < .3 && sim.x > L.riverX(sim.z) + 60); $('burn').classList.toggle('held', !!sim.firing); if ((hudT -= dt) < 0) { hudT = .12; gauges(sim, h); drawMap(sim, truckX); drawLadder(sim); } if ((coachT -= dt) < 0) { coachT = .7; coach(h); } }
    const w = windAt(layers, h, sim.x); bal.root.rotation.z = sim.onGround ? -clamp(sim.vx * .035, 0, .16) : -clamp((w.x - sim.vx) * .012, -.05, .05); bal.root.rotation.x = clamp((w.z - sim.vz) * .012, -.05, .05);
  } else bal.root.rotation.set(0, 0, 0);
  if (phase === 'prep' && STEPS[stepN]?.last) { const l = g.light; bal.root.rotation.z = Math.sin(T * 1.7) * .012 * l; bal.root.rotation.x = Math.sin(T * 1.3) * .012 * l; }
  bal.root.position.set(sim.x, sim.y + (phase === 'prep' && STEPS[stepN]?.last ? Math.max(0, Math.sin(T * 1.3)) * .16 * g.light : 0), sim.z);

  if (g.pibal.on) { const p = g.pibal; p.h += dt * 30; const w = windAt(layers, p.h); p.x += w.x * dt * 6; p.z += w.z * dt * 6; pib.position.set(p.x - 3, sim.y + 1.5 + p.h, p.z - 2); pib.scale.setScalar(1 + p.h / 45); if (p.h > 460) { p.on = false; pib.visible = false; if (camName === 'pibal') setCam('wide'); } }

  // chase truck keeps pace on the road, then drives over to help
  const tr = world.truck, was = tr.position.x, wz = tr.position.z;
  if (phase === 'title' || phase === 'prep') tr.position.set(-15, 0, 3);
  else if (truckGoal) { const dx = truckGoal.x - tr.position.x, dz = truckGoal.z - tr.position.z, d = Math.hypot(dx, dz), v = Math.min(d, dt * Math.max(14, d * .35)); if (d > .3) { tr.position.x += dx / d * v; tr.position.z += dz / d * v; } else if (!truckGoal.ok) { truckGoal.ok = true; audio.horn(); bal.crew.forEach((c, i) => { c.position.set(sim.x - 5 + i * 9, height(sim.x - 5 + i * 9, sim.z - 5), sim.z - 5); }); } }
  else if (T - launchedAt > 9) { const gx = sim.x - 20, k = dt * (fast ? 3 : 1); tr.position.x += clamp(gx - tr.position.x, 0, 16 * k); tr.position.z += clamp(L.ROAD_Z - tr.position.z, -8 * k, 8 * k); }
  truckX = tr.position.x; const mx = tr.position.x - was, mz = tr.position.z - wz; if (Math.hypot(mx, mz) > .002) { const want = -Math.atan2(mz, mx), df = Math.atan2(Math.sin(want - tr.rotation.y), Math.cos(want - tr.rotation.y)); tr.rotation.y += df * Math.min(1, dt * 4); }
  const bridge = L.riverDist(tr.position.x, L.ROAD_Z) < 63 && Math.abs(tr.position.z - L.ROAD_Z) < 5; tr.position.y = bridge ? 2.5 : height(tr.position.x, tr.position.z);

  day += ((phase === 'title' ? .12 : phase === 'prep' ? .12 + stepN * .025 : clamp(.34 + simT / 560, 0, 1)) - day) * Math.min(1, dt);
  const firing = phase === 'fly' ? !!sim.firing : g.fire || (phase === 'title' && T % 9 < 1.6);
  bal.update(T, dt, firing, (dx, dz) => height(sim.x + dx, sim.z + dz) - sim.y);
  if (phase === 'fly') steerLook(dt); placeCamera(dt); world.update(T, dt, camera, bal.root.position, day);
  audio.update(dt, { burn: firing && phase !== 'title', fan: Math.max(bal.st.spin, g.hiss), vent: sim.vent, height: phase === 'fly' ? sim.y - height(sim.x, sim.z) : 0 });
}
let last = performance.now(), slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; if ($('helpBox').open) return; tick(dt); renderer.render(scene, camera);
  if (++frames > 60 && dt > .034) { if (++slow > 50 && renderer.getPixelRatio() > 1) { slow = 0; frames = 0; renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * .75)); resize(); } } else slow = Math.max(0, slow - .5);
}
startHunt(); ready(); bal.bags.forEach(b => b.visible = false); resize(); tick(.016); renderer.render(scene, camera); $('wait').remove(); requestAnimationFrame(frame);
window.dawn = { g, marks, found, get hides() { return hides; }, world, sim, tick, render: () => renderer.render(scene, camera), info: renderer.info, get phase() { return phase; }, begin, showStep, launch, setCam, scene, camera };
