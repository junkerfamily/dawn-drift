import * as THREE from '../vendor/three.module.js';
import { merge, box, cyl, ball, paint } from './geo.js';
import { clamp, lerp, smooth } from './land.js';

export const SCHEMES = [
  { id: 'sunrise', name: 'Sunrise', cols: ['#e8402a', '#ff7a2f', '#ffc233', '#fff1cf'], at: (g, v) => { const z = v * 12 + Math.abs((g % 4) - 2) * .9; return z < 3.4 ? 0 : z < 5.4 ? 2 : z < 6.4 ? 3 : z < 8.6 ? 1 : 0; } },
  { id: 'fiesta', name: 'Fiesta', cols: ['#e23b34', '#ff8c2b', '#ffd02e', '#36a852', '#2477c9', '#7a3fa8'], at: (g, v) => Math.floor(g / 2 + v * 11) % 6 },
  { id: 'heron', name: 'Blue heron', cols: ['#1f4e8c', '#5fb3d9', '#ffffff', '#ffb629'], at: (g, v) => { const z = v * 12 + ((g % 6) < 3 ? (g % 3) * .7 : (2 - g % 3) * .7); return z > 5 && z < 6.3 ? 3 : z > 6.3 && z < 7.6 ? 2 : g % 2 && z > 7.6 ? 1 : 0; } },
  { id: 'berry', name: 'Berry patch', cols: ['#8c1f5b', '#e0457b', '#ffb3a7', '#fff0dc'], at: (g, v) => (Math.floor(v * 9) + g) % 2 ? (v > .62 ? 1 : 0) : (v > .62 ? 3 : v > .34 ? 2 : 1) },
];
const GORES = 24;
export function envelopeTexture(s) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 768; const x = c.getContext('2d'), R = 48, w = c.width / GORES, h = c.height / R;
  for (let g = 0; g < GORES; g++) for (let r = 0; r < R; r++) { x.fillStyle = r === 0 ? '#3a2a33' : s.cols[s.at(g, r / R)]; x.fillRect(Math.floor(g * w), Math.floor(c.height - (r + 1) * h), Math.ceil(w) + 1, Math.ceil(h) + 1); }
  x.fillStyle = 'rgba(40,20,30,.28)'; for (let g = 0; g < GORES; g++) x.fillRect(g * w - 1, 0, 2, 768);
  x.fillStyle = 'rgba(40,20,30,.13)'; for (let r = 0; r < R; r += 4) x.fillRect(0, r * h, 768, 1.5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// little flat picture of the envelope for the chooser
export function drawSwatch(cv, s) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height; x.clearRect(0, 0, W, H);
  for (let py = 0; py < H * .86; py++) { const v = 1 - py / (H * .86), r = radiusAt(v) / 8.7 * W * .48; for (let px = -r; px < r; px++) { const g = Math.floor((Math.asin(px / r) / Math.PI + .5) * 12); x.fillStyle = s.cols[s.at(clamp(g, 0, 11), v)]; x.fillRect(W / 2 + px, py, 1.2, 1.2); if (px > r * .35) { x.fillStyle = `rgba(40,10,40,${.3 * (px / r - .35)})`; x.fillRect(W / 2 + px, py, 1.2, 1.2); } } }
  x.fillStyle = '#7a4c2b'; x.fillRect(W / 2 - W * .07, H * .92, W * .14, H * .08); x.fillStyle = '#5a4450'; for (const k of [-1, 1]) x.fillRect(W / 2 + k * W * .06 - .7, H * .85, 1.4, H * .08);
}
const curve = new THREE.CatmullRomCurve3([[1.7, 0], [3.7, 2.7], [6.1, 6.3], [8.0, 10.3], [8.6, 13.2], [8.15, 15.9], [6.5, 18.2], [3.7, 19.8], [0.02, 20.35]].map(([r, y]) => new THREE.Vector3(r, y, 0)));
export const ENV_H = 20.35;
function radiusAt(v) { let a = 0, b = 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; curve.getPoint(m).y / ENV_H < v ? a = m : b = m; } return curve.getPoint(a).x; }
export function envelopeGeometry(around = 96, up = 30) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= up; j++) { const p = curve.getPoint(j / up); for (let i = 0; i <= around; i++) { const a = i / around, bulge = 1 + .022 * Math.abs(Math.sin(a * Math.PI * GORES)) * Math.min(1, p.x / 4); pos.push(Math.cos(a * 6.28319) * p.x * bulge, p.y, Math.sin(a * 6.28319) * p.x * bulge); uv.push(a, p.y / ENV_H); } }
  for (let j = 0; j < up; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i, b = a + around + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function wicker() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#7d5230'; x.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) { const o = (i + j) % 2; x.fillStyle = o ? '#c08a52' : '#94643a'; x.beginPath(); x.roundRect(i * 16 + 1, j * 8 + 1, 14, 6, 3); x.fill(); x.fillStyle = 'rgba(255,225,170,.35)'; x.fillRect(i * 16 + 3, j * 8 + 2, 10, 1.4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); return t;
}
function person(shirt, hair, skin) {
  return new THREE.Mesh(merge([[box(.3, .75, .26), '#3a4258', 0, .4], [cyl(.17, .2, .62, 8), shirt, 0, 1.06], [ball(.15, 2), skin, 0, 1.55], [ball(.16, 1), hair, -.02, 1.61], [cyl(.05, .05, .55, 6), shirt, .13, 1.12, .2, 0, 0, .9], [cyl(.05, .05, .55, 6), shirt, .13, 1.12, -.2, 0, 0, .9]]), paint());
}
export const BASKET_H = 1.15, MOUTH_Y = 3.7;

export function makeBalloon(scene) {
  const root = new THREE.Group(), rig = new THREE.Group(); scene.add(root); root.add(rig);
  // basket (open box of wicker)
  const wk = new THREE.MeshLambertMaterial({ map: wicker(), side: THREE.DoubleSide }), basket = new THREE.Group(); rig.add(basket);
  const side = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(box(w, h, .09), wk); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; basket.add(m); };
  side(1.9, BASKET_H, 0, BASKET_H / 2 + .06, .72, 0); side(1.9, BASKET_H, 0, BASKET_H / 2 + .06, -.72, 0); side(1.44, BASKET_H, .95, BASKET_H / 2 + .06, 0, Math.PI / 2); side(1.44, BASKET_H, -.95, BASKET_H / 2 + .06, 0, Math.PI / 2);
  const steel = '#8d939c', trim = merge([
    [box(2, .1, 1.55), '#6b4426', 0, .06], [cyl(.09, .09, 2, 8), '#5a2f22', 0, BASKET_H + .08, .72, 0, 0, Math.PI / 2], [cyl(.09, .09, 2, 8), '#5a2f22', 0, BASKET_H + .08, -.72, 0, 0, Math.PI / 2], [cyl(.09, .09, 1.5, 8), '#5a2f22', .95, BASKET_H + .08, 0, Math.PI / 2], [cyl(.09, .09, 1.5, 8), '#5a2f22', -.95, BASKET_H + .08, 0, Math.PI / 2],
    ...[[-.85, -.62], [.85, -.62], [-.85, .62], [.85, .62]].map(([x, z]) => [cyl(.045, .045, 1.55, 6), '#5a2f22', x, 1.9, z]),
    [box(1.8, .07, .07), steel, 0, 2.66, .62], [box(1.8, .07, .07), steel, 0, 2.66, -.62], [box(.07, .07, 1.3), steel, .85, 2.66], [box(.07, .07, 1.3), steel, -.85, 2.66], [box(.07, .07, 1.3), steel, 0, 2.66],
  ]), tm = new THREE.Mesh(trim, paint()); tm.castShadow = true; basket.add(tm);
  const burner = new THREE.Mesh(merge([...[-.33, .33].flatMap(z => [[cyl(.24, .2, .42, 14, true), '#c9ced6', 0, 2.92, z], [cyl(.12, .12, .14, 10), '#5b6068', 0, 2.68, z], [new THREE.TorusGeometry(.2, .03, 6, 16), '#d9a441', 0, 2.95, z, Math.PI / 2], [new THREE.TorusGeometry(.2, .03, 6, 16), '#d9a441', 0, 2.83, z, Math.PI / 2]])]), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); basket.add(burner);
  const tanks = [-.62, .62].map(x => { const t = new THREE.Mesh(merge([[cyl(.19, .19, .8, 14), '#d8dce2', 0, .5], [ball(.19, 2), '#d8dce2', 0, .9], [cyl(.07, .07, .14, 8), '#c23b2a', 0, 1.12], [cyl(.2, .2, .1, 14), '#e8502f', 0, .62]]), paint()); t.position.set(x, 0, -.48); basket.add(t); return t; });
  const hoses = new THREE.Mesh(merge([-.62, .62].map((x, i) => [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, 1.15, -.48), new THREE.Vector3(x * 1.3, 1.7, -.6), new THREE.Vector3(x * 1.2, 2.4, -.55), new THREE.Vector3(0, 2.66, i ? .33 : -.33)]), 14, .025, 5), '#2b2730'])), paint()); basket.add(hoses);
  const bags = [[-1.12, .35], [-1.12, -.3], [1.12, .35], [1.12, -.3], [.4, .9], [-.4, .9]].map(([x, z]) => { const b = new THREE.Mesh(merge([[ball(.25, 2), '#cdb583', 0, .62], [cyl(.06, .1, .16, 8), '#a88d5a', 0, .9], [cyl(.012, .012, .4, 4), '#4b382c', 0, 1.1]]), paint()); b.position.set(x, 0, z); b.castShadow = true; basket.add(b); return b; });
  const people = [person('#2f7f86', '#3b2a22', '#c98f6b'), person('#ffc233', '#6a3b22', '#efc3a0'), person('#d9482f', '#1f1a1c', '#8a5a3e')]; people[0].position.set(-.15, .1, .2); people[1].position.set(.6, .1, .38); people[2].position.set(-.62, .1, .42); people[2].rotation.y = -1.2; people[1].rotation.y = .5; basket.add(...people);

  // flames
  const fm = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 u; uniform float t,k; void main(){ u=uv; vec3 p=position; float w=uv.y*uv.y; p.x+=sin(t*31.+uv.y*7.)*.13*w; p.z+=cos(t*27.+uv.y*6.)*.13*w; p.y*=.35+.65*k+.06*sin(t*47.); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: 'varying vec2 u; uniform float k; void main(){ vec3 c=mix(vec3(.30,.50,1.),vec3(1.,.80,.36),smoothstep(.02,.20,u.y)); c=mix(c,vec3(1.,.42,.07),smoothstep(.25,.85,u.y)); gl_FragColor=vec4(c*1.25,k*(1.-smoothstep(.3,1.,u.y))*.8); }' });
  const flames = [-.33, .33].flatMap(z => [[.3, 3.6], [.15, 2.4]].map(([r, h]) => { const g = new THREE.CylinderGeometry(.02, r, h, 14, 8, true); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, fm); m.position.set(0, 3.05, z); m.renderOrder = 5; basket.add(m); return m; }));
  const glow = new THREE.PointLight('#ff9a45', 0, 30, 1.6); glow.position.set(0, 5.5, 0); basket.add(glow);

  // envelope: reshaped point by point while it is being laid out, blown up and packed away
  const geo = envelopeGeometry(), rest = geo.attributes.position.array.slice(), envMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: .12 });
  const env = new THREE.Mesh(geo, envMat); env.castShadow = true; env.frustumCulled = false; root.add(env);
  const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 6), 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: '#40363c' })); lines.frustumCulled = false; root.add(lines);
  const bag = new THREE.Mesh(merge([[cyl(.75, .8, 1.1, 14), '#33507a', 0, .55], [cyl(.5, .74, .25, 14), '#28405f', 0, 1.2]]), paint()); bag.position.set(4.4, 0, 0); bag.castShadow = true; root.add(bag);
  const fan = new THREE.Group(), blade = new THREE.Mesh(merge([[box(.08, 1.15, .2), '#ffffff'], [box(.08, .2, 1.15), '#ffffff']]), paint()); fan.add(new THREE.Mesh(merge([[new THREE.TorusGeometry(.72, .06, 8, 26), '#e8502f', 0, .95, 0, 0, Math.PI / 2], [box(.6, .4, .5), '#3b3c46', -.4, .6], [box(.9, .08, 1.2), '#3b3c46', -.1, .2]]), paint()), blade); blade.position.y = .95; fan.position.set(.2, 0, -2.3); fan.rotation.y = -.75; root.add(fan);
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.9, 1, 0), new THREE.Vector3(-6.5, .45, 1.5), new THREE.Vector3(-12.4, .85, 3)]), new THREE.LineBasicMaterial({ color: '#ffd9a0' })); root.add(rope);
  const crew = [person('#ffc233', '#33241d', '#d9a07c'), person('#ffc233', '#8a4a22', '#f0c8a8')]; crew.forEach(c => { c.castShadow = true; root.add(c); }); crew[0].position.set(-2.6, 0, -2.4); crew[1].position.set(-3.4, 0, 1.6); crew[1].rotation.y = -.4;

  // state of the envelope: out 0-1 unrolled, fill 0-1 air, up 0-1 standing, tip 0-1 basket on its side
  const st = { out: 0, fill: 0, up: 0, tip: 1, burn: 0, spin: 0, dent: 0 };
  let last = '';
  function shape(t, ground) {
    const key = [st.out, st.fill, st.up, st.tip].map(v => v.toFixed(3)).join() + (st.fill > 0 && st.up < 1 || st.dent > .01 ? (t * 30 | 0) : '');
    if (key === last) return; last = key;
    const a = st.tip * Math.PI / 2; rig.position.set(.95, 0, 0); rig.rotation.z = -a; basket.position.x = -.95;
    const ca = Math.cos(a), sa = Math.sin(a), rx = .95 + (-.95 * ca + MOUTH_Y * sa), ry = .95 * sa + MOUTH_Y * ca;   // where the mouth is
    const flat = lerp(.03, 1, st.fill), wide = lerp(1.12, 1, st.fill), len = lerp(.03, 1, st.out);
    const lay = Math.PI / 2 - Math.atan2(8.6 * flat - ry, 12.5), b = lay * (1 - smooth(0, 1, st.up)), cb = Math.cos(b), sb = Math.sin(b);
    const p = geo.attributes.position.array, loose = 1 - st.fill, slack = Math.sin(Math.PI * clamp(st.fill, 0, 1)) * .35 * (1 - st.up);
    for (let i = 0; i < p.length; i += 3) {
      const X = rest[i], Y = rest[i + 1], Z = rest[i + 2], v = Y / ENV_H;
      let x = X * lerp(flat, 1, st.up * st.fill), y = Y * len, z = Z * wide * lerp(.25, 1, st.out);
      const flap = slack * v * Math.sin(Y * .9 + Z * .7 + t * 5) + loose * .13 * v * Math.sin(Y * 2.3 + Z * 1.7);
      x += flap;
      if (st.dent > .01 && v > .8) y -= st.dent * smooth(.8, 1, v) * (2.3 + .5 * Math.sin(t * 21 + Z));   // a fast climb pushes the crown in
      let wx = rx + x * cb + y * sb, wy = ry - x * sb + y * cb;
      const floor = .07 + (st.up < 1 ? .10 * Math.max(0, Math.sin(Y * 1.9 + Z * 1.3)) * (1 - st.up) + (X < 0 ? .02 : .0) : 0) + ground(wx, z);
      if (wy < floor) wy = floor;
      p[i] = wx; p[i + 1] = wy; p[i + 2] = z;
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    const L = lineGeo.attributes.position.array, corner = [[-.85, -.62], [.85, -.62], [.85, .62], [-.85, .62]];
    for (let i = 0; i < 16; i++) { const an = Math.floor(i * 6) * 3, [cx, cz] = corner[Math.floor(((i / 16) * 4 + 2.5) % 4)], lx = cx, ly = 2.68; L.set([.95 + (lx - .95) * ca + ly * sa, -(lx - .95) * sa + ly * ca, cz, p[an], p[an + 1], p[an + 2]], i * 6); }
    lineGeo.attributes.position.needsUpdate = true;
  }
  return {
    root, st, bags, tanks, hoses, people, crew, fan, rope, bag, env, lines, basket,
    setScheme(s) { envMat.map?.dispose(); envMat.map = envMat.emissiveMap = envelopeTexture(s); envMat.needsUpdate = true; },
    update(t, dt, firing, ground = () => 0) {
      st.burn += ((firing ? 1 : 0) - st.burn) * Math.min(1, dt * (firing ? 14 : 7));
      fm.uniforms.t.value = t; fm.uniforms.k.value = st.burn; flames.forEach(f => f.visible = st.burn > .02);
      glow.intensity = st.burn * 90; envMat.emissiveIntensity = .13 + st.burn * (st.up > .5 ? .42 : .25) * (.92 + .08 * Math.sin(t * 40));
      blade.rotation.x += st.spin * dt * 30;
      if (fan.parent === root) { fan.visible = st.out > .5; const m = smooth(.1, .6, st.up); fan.position.set(lerp(.2, -6.5, m), 0, lerp(-2.3, -3.2, m)); }
      env.visible = st.out > .01; lines.visible = st.out > .3; bag.visible = st.out < .02;
      shape(t, ground);
    },
  };
}
