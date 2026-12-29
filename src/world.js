import * as THREE from '../vendor/three.module.js';
import { merge, box, cyl, ball, paint, gable } from './geo.js';
import * as L from './land.js';
import { makeTrees } from './trees.js';
import { envelopeTexture, envelopeGeometry, SCHEMES } from './balloon.js';

export const SUN = new THREE.Vector3(-0.72, 0.40, -0.5).normalize();
const { hash, height, lerp, smooth } = L;
const C = h => new THREE.Color(h);

const PAL = ['#86b04c', '#cfc566', '#4d8038', '#94694a', '#94ba58', '#3f6234', '#e2ba5c', '#84b052'];

function groundMaterial() {
  const data = new Uint8Array(L.NX * L.NZ * 4);
  for (let k = 0; k < L.cells.length; k++) {
    const i = k % L.NX, j = Math.floor(k / L.NX), id = L.ids[k];
    data.set([L.cells[k], id >= 244 ? hash(id, 9) * 255 : hash(i, j, 7) * 255, id >= 244 ? 0 : hash(i, j, 8) * 255, id], k * 4);
  }
  const tex = new THREE.DataTexture(data, L.NX, L.NZ, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const mat = new THREE.MeshLambertMaterial();
  const U = mat.userData.u = {
    uMap: { value: tex }, uPal: { value: PAL.map(C) }, uTime: { value: 0 }, uSkyCol: { value: C('#f2b8a0') }, uSun: { value: SUN },
    uRoads: { value: L.ROADS_X },
  };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform sampler2D uMap; uniform vec3 uPal[8]; uniform float uTime; uniform vec3 uSkyCol; uniform vec3 uSun; uniform float uRoads[5];
      float h2(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      vec4 cellv(vec2 c){ return texture2D(uMap,(c+.5)/vec2(${L.NX}.,${L.NZ}.))*255.; }
      float rows(float ph){ float a = 1.-smoothstep(.5,2.2,fwidth(ph)); return sin(ph)*a; }
      float gWater;`)
      .replace('#include <color_fragment>', `
      vec2 w = vW.xz, cs = vec2(${L.CELL_X}.,${L.CELL_Z}.), uv = (w-vec2(${L.ORG_X}.,${L.ORG_Z.toFixed(1)}))/cs, ci = floor(uv), f = (uv-ci)*cs;
      vec4 c = cellv(ci); int ty = int(c.r+.5); float rnd = c.g/255., big = vn(w*.012), nearK = 1.-smoothstep(20.,130.,distance(cameraPosition,vW)), fine = vn(w*.35)*.6+vn(w*1.7)*.4, blade = (vn(w*vec2(7.,5.))*.6+vn(w*17.)*.4-.5)*nearK;
      float an = floor(c.b/255.*4.)*.7854; vec2 dir = vec2(cos(an),sin(an)); float across = dot(w,dir);
      vec3 col = uPal[0];
      for(int q=0;q<8;q++) if(q==ty) col = uPal[q];
      col *= .84+.3*rnd;
      if(ty==1){ col *= 1.+.10*rows(across*.62)+.05*rows(across*3.1); }
      else if(ty==2){ col *= 1.+.24*rows(across*2.6); col = mix(col, vec3(.62,.50,.16), .38*step(.45,rnd)); }
      else if(ty==3){ col *= 1.+.16*rows(across*2.0); }
      else if(ty==6){ col *= 1.+.10*rows(across*1.6)+.06*rows(across*.42); }
      else if(ty==5){ col *= .8+.4*vn(w*.12); }
      col *= .82+.26*big+.24*fine+.55*blade;
      col = mix(col, col*vec3(1.35,1.22,.8), nearK*.5*smoothstep(.55,.85,vn(w*.09+7.)));
      // hedgerows where the neighbouring field is a different one
      float e = 9.; vec2 n;
      if(f.x<4.) { n=ci+vec2(-1,0); if(abs(cellv(n).a-c.a)>.5) e=min(e,f.x); }
      if(cs.x-f.x<4.) { n=ci+vec2(1,0); if(abs(cellv(n).a-c.a)>.5) e=min(e,cs.x-f.x); }
      if(f.y<4.) { n=ci+vec2(0,-1); if(abs(cellv(n).a-c.a)>.5) e=min(e,f.y); }
      if(cs.y-f.y<4.) { n=ci+vec2(0,1); if(abs(cellv(n).a-c.a)>.5) e=min(e,cs.y-f.y); }
      col = mix(vec3(.10,.17,.06)*(.7+.7*fine), col, smoothstep(1.4,3.4,e+fine));
      // roads
      float rd = abs(w.y-${L.ROAD_Z}.); for(int q=0;q<5;q++) rd = min(rd, abs(w.x-uRoads[q])+1.2);
      col = mix(vec3(.33,.31,.30)*(.9+.2*fine), col, smoothstep(3.6,4.2,rd));
      col = mix(vec3(.75,.68,.5), col, smoothstep(.10,.2+fwidth(rd),abs(rd))*1.);
      col = mix(vec3(.45,.42,.25), col, smoothstep(4.2,6.,rd));
      // river
      float d = abs(w.x-(1150.+90.*sin(w.y*.0035)+40.*sin(w.y*.0081+2.))) + (vn(w*.09)-.5)*7.;
      col = mix(vec3(.60,.50,.33)*(.8+.4*fine), col, smoothstep(50.,57.,d));
      gWater = 1.-smoothstep(45.5,47.,d);
      if(rd<4. && abs(w.y-${L.ROAD_Z}.)<4.) gWater = 0.;
      vec3 V = normalize(cameraPosition-vW);
      vec2 wv = vec2(vn(w*.22+uTime*.35)-vn(w*.22+3.1-uTime*.3), vn(w*.22+9.+uTime*.3)-vn(w*.22+5.7-uTime*.35));
      vec3 WN = normalize(vec3(wv.x*.16,1.,wv.y*.16));
      float fr = .16+.84*pow(1.-clamp(dot(V,WN),0.,1.),3.);
      vec3 wc = mix(vec3(.05,.17,.20), uSkyCol, fr);
      wc = mix(wc*1.25+vec3(.06,.08,.05), wc, smoothstep(47.,33.,d));
      diffuseColor.rgb = mix(col, wc*.25, gWater);`)
      .replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance += wc*.72*gWater + vec3(1.,.78,.5)*gWater*1.6*pow(clamp(dot(reflect(-V,WN),uSun),0.,1.),220.);`);
  };
  return mat;
}

function groundMesh() {
  const axis = (a, b, c, d, e) => { const o = []; for (let v = a; v < b; v += e) o.push(v); for (let v = b; v < c; v += 25) o.push(v); for (let v = c; v <= d; v += e) o.push(v); return o; };
  const xs = axis(-5000, -1000, 6200, 11200, 250), zs = axis(-7000, -1200, 1700, 7500, 200);
  const pos = [], idx = [];
  for (const z of zs) for (const x of xs) {
    const far = smooth(1900, 5200, Math.abs(z - 250)) + smooth(6300, 9500, x) + smooth(-1400, -4500, x);
    pos.push(x, height(x, z) + far * (90 + 130 * Math.sin(x * .0011 + z * .0006 + 1) ** 2) * smooth(60, 500, L.riverDist(x, z)), z);
  }
  const n = xs.length;
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, groundMaterial()); m.receiveShadow = true; return m;
}

// Instances grouped by stretch of country, so what is behind you isn't drawn.
function scatter(group, geo, items, { tint = null, shadow = false, mat = paint() } = {}) {
  const chunks = new Map();
  for (const it of items) { const k = Math.floor(it.x / 700) * 100 + Math.floor(it.z / 900); (chunks.get(k) || chunks.set(k, []).get(k)).push(it); }
  const o = new THREE.Object3D();
  for (const list of chunks.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, n) => {
      o.position.set(it.x, (it.y ?? height(it.x, it.z)) - (it.sink ?? 0), it.z); o.rotation.set(0, it.turn ?? 0, 0);
      const s = it.s ?? 1; o.scale.set(s, s * (it.tall ?? 1), s); o.updateMatrix(); im.setMatrixAt(n, o.matrix);
      if (tint) im.setColorAt(n, tint(it, n));
    });
    im.castShadow = shadow; im.computeBoundingSphere(); group.add(im);
  }
}

function plantTrees(g) {
  const trees = [];
  const add = (x, z, r, s) => {
    if (L.riverDist(x, z) < 58 || Math.abs(z - L.ROAD_Z) < 9 || L.ROADS_X.some(a => Math.abs(x - a) < 9) || Math.hypot(x, z) < 72 || L.villageAt(x, z) || L.nearFarm(x, z, 24)) return;
    const q = hash(x * 1.7, z * .9); trees.push({ x, z, s: s * (.72 + hash(z, x, 5) * .5), turn: r * 6.3, tall: .9 + hash(x, z) * .3, r: hash(z, x), kind: r > .8 ? 'poplar' : q < .16 ? 'fir' : q < .55 ? 'maple' : 'oak' });
  };
  for (let j = 4; j < 28; j++) for (let i = 4; i < 48; i++) {
    const k = j * L.NX + i, x0 = L.ORG_X + i * L.CELL_X, z0 = L.ORG_Z + j * L.CELL_Z;
    if (L.cells[k] === L.WOODS) for (let n = 0; n < 48; n++) add(x0 + 6 + hash(n, i, j) * (L.CELL_X - 12), z0 + 6 + hash(i, n, j) * (L.CELL_Z - 12), hash(n, j, i), 1.05);
    if (L.ids[k] !== L.ids[k + 1] && hash(i, j, 21) < .42) for (let n = 0; n < 7; n++) if (hash(n, i, j + 50) < .7) add(x0 + L.CELL_X + hash(n, j) * 3 - 1.5, z0 + n * 19 + hash(i, n) * 9, hash(i, j, n), .72);
    if (L.ids[k] !== L.ids[k + L.NX] && hash(i, j, 22) < .42) for (let n = 0; n < 8; n++) if (hash(n, j, i + 50) < .7) add(x0 + n * 19 + hash(j, n) * 9, z0 + L.CELL_Z + hash(n, i) * 3 - 1.5, hash(j, i, n), .72);
  }
  for (let z = -1250; z < 1700; z += 13) for (const s of [-1, 1]) if (hash(z, s) < .5) add(L.riverX(z) + s * (64 + hash(z, s, 3) * 22), z, hash(z, s, 4), .85);
  for (const h of L.HOUSES) trees.push({ x: h.x + 11, z: h.z + (h.turn ? 9 : -9), s: .6, r: h.r, turn: h.r * 6, tall: 1, kind: h.r < .5 ? 'maple' : 'oak' });
  const made = makeTrees(g, trees, height);
  // long morning shadows, painted on the ground
  const sh = new THREE.PlaneGeometry(1, 1); sh.rotateX(-Math.PI / 2);
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 6, 32, 32, 32);
  gr.addColorStop(0, 'rgba(16,24,12,.55)'); gr.addColorStop(.6, 'rgba(16,24,12,.4)'); gr.addColorStop(1, 'rgba(16,24,12,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const sm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const sg = sh.clone(); sg.scale(17, 1, 7.4); sg.translate(7.5, .35, 0); sg.rotateY(-Math.atan2(-SUN.z, -SUN.x));
  scatter(g, sg, trees.map(t => ({ x: t.x, z: t.z, s: t.s })), { mat: sm });
  return made;
}

function buildings(g) {
  const barn = merge([
    [box(12, 6, 18), '#a83a2c', 0, 3], [gable(13.4, 5, 19), '#5b4a4c', 0, 6], [box(4, 4.2, .3), '#f3e9da', 0, 2.1, 9.05], [box(4, 4.2, .3), '#f3e9da', 0, 2.1, -9.05],
    [box(12.2, .35, 18.2), '#f3e9da', 0, 6],
    [cyl(2.6, 2.6, 13, 14), '#cfd3d6', 10.5, 6.5, -5], [ball(2.62, 2), '#9aa4ad', 10.5, 13, -5],
    [box(9, 5, 8), '#f6efe2', -20, 2.5, 6], [gable(10, 3.4, 9), '#6b5a63', -20, 5, 6], [box(1, 2.6, .8), '#8d4b3a', -22, 8, 5], [box(1.4, 2.4, .2), '#33607a', -20, 1.2, 10.1],
    [box(1.2, 1.3, .2), '#5a6d82', -22.6, 3, 10.1], [box(1.2, 1.3, .2), '#5a6d82', -17.4, 3, 10.1],
  ]);
  scatter(g, barn, L.FARMS.map(f => ({ ...f, turn: Math.floor(f.r * 4) * Math.PI / 2 })), { mat: paint() });
  const house = merge([[box(9, 5.4, 8), '#ffffff', 0, 2.7], [gable(10, 3.6, 9), '#6d5660', 0, 5.4], [box(1, 2.6, .9), '#8d4b3a', 2.6, 8], [box(1.4, 2.4, .2), '#4a6076', 0, 1.2, 4.05], [box(1.3, 1.3, .2), '#5a6d82', -2.8, 3, 4.05], [box(1.3, 1.3, .2), '#5a6d82', 2.8, 3, 4.05]]);
  const hc = ['#f7efe0', '#e9c9a0', '#c9dbe0', '#f1d8d0', '#e8e2c4'].map(C);
  scatter(g, house, L.HOUSES, { tint: it => hc[Math.floor(it.r * 5)] });
  const v = L.VILLAGE, church = new THREE.Mesh(merge([[box(9, 8, 19), '#f8f3e8', 0, 4], [gable(10, 5, 20), '#5a5668', 0, 8], [box(5, 15, 5), '#f8f3e8', 0, 7.5, 12], [new THREE.ConeGeometry(3.8, 12, 4), '#5a5668', 0, 21, 12, 0, Math.PI / 4], [box(1.6, 3, .2), '#7a4634', 0, 1.5, 14.6]]), paint());
  church.position.set(v.x, height(v.x, v.z + 42), v.z + 42); g.add(church);
  // bridge
  const bx = L.riverX(L.ROAD_Z), parts = [[box(124, 1, 8.4), '#b9a68e', 0, 1.1], [box(124, 1, .5), '#d6c5a8', 0, 2, 4.2], [box(124, 1, .5), '#d6c5a8', 0, 2, -4.2]];
  for (let i = -2; i < 3; i++) parts.push([box(3, 5, 8), '#a08d76', i * 21, -1.2]);
  const br = new THREE.Mesh(merge(parts), paint()); br.position.set(bx, .9, L.ROAD_Z); g.add(br);
}

function fieldThings(g) {
  const bales = [], cows = [], markers = [];
  for (let j = 4; j < 28; j++) for (let i = 4; i < 48; i++) {
    const k = j * L.NX + i, x0 = L.ORG_X + i * L.CELL_X, z0 = L.ORG_Z + j * L.CELL_Z, t = L.cells[k];
    const ok = (x, z) => L.riverDist(x, z) > 60 && Math.abs(z - L.ROAD_Z) > 9 && !L.nearFarm(x, z, 30) && !L.villageAt(x, z);
    if (t === L.HAY) for (let n = 0; n < 9; n++) { const x = x0 + 25 + (n % 3) * 48 + hash(n, i) * 10, z = z0 + 24 + Math.floor(n / 3) * 40 + hash(n, j) * 8; if (ok(x, z)) bales.push({ x, z, turn: hash(i, j) * 3 }); }
    if (t === L.COWS) for (let n = 0; n < 8; n++) { const x = x0 + 20 + hash(n, i, 3) * 105, z = z0 + 18 + hash(n, j, 3) * 90; if (ok(x, z)) cows.push({ x, z, turn: hash(n, i, j) * 6.3, r: hash(j, n, i) }); }
  }
  scatter(g, merge([[cyl(.95, .95, 1.6, 14), '#d8b45e', 0, .95, 0, Math.PI / 2], [cyl(.6, .6, 1.64, 12), '#b98f41', 0, .95, 0, Math.PI / 2]]), bales, { shadow: true });
  const cow = merge([[box(2.1, 1, .85), '#ffffff', 0, 1.25], [box(.7, .6, .55), '#f4f0ea', 1.35, 1.5], [box(.3, .35, .4), '#d9a7a0', 1.75, 1.38], [box(.7, 1.02, .87), '#4a3a36', -.3, 1.26], ...[[-.8, -.3], [-.8, .3], [.8, -.3], [.8, .3]].map(([x, z]) => [box(.2, .85, .2), '#54443e', x, .42, z])]);
  const cc = ['#ffffff', '#d9b08c', '#b98563', '#ffffff'].map(C);
  scatter(g, cow, cows, { tint: it => cc[Math.floor(it.r * 4)] });
  // a white cross laid out in each field whose owner said yes
  for (const f of L.INVITED) markers.push({ x: f.x, z: f.z });
  scatter(g, merge([[box(22, .12, 3.4), '#ffffff', 0, .25, 0, 0, Math.PI / 4], [box(22, .12, 3.4), '#ffffff', 0, .27, 0, 0, -Math.PI / 4]]), markers);
  return cows;
}

// Things to find on the scavenger hunt. They are put in place at the start of each flight.
function hiddenThings(g) {
  const cow = new THREE.Mesh(merge([[box(2.1, 1, .85), '#8b45d6', 0, 1.25], [box(.7, .6, .55), '#a266e6', 1.35, 1.5], [box(.3, .35, .4), '#f2b6d8', 1.75, 1.38], [box(.7, 1.02, .87), '#5d2a9e', -.3, 1.26], [box(.08, .22, .08), '#fff2cf', 1.3, 1.9, .2], [box(.08, .22, .08), '#fff2cf', 1.3, 1.9, -.2], [box(.2, .24, .24), '#ffc233', 1.12, 1.02],
    ...[[-.8, -.3], [-.8, .3], [.8, -.3], [.8, .3]].map(([x, z]) => [box(.2, .85, .2), '#6f38b5', x, .42, z])]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a1468', emissiveIntensity: .6 })); cow.scale.setScalar(2.3);
  const scarecrow = new THREE.Mesh(merge([[cyl(.09, .11, 4, 6), '#6b4a30', 0, 2], [box(.14, .14, 3.2), '#6b4a30', 0, 3], [box(.5, 1.3, 1), '#c8402f', 0, 2.75], [box(.4, .42, 1), '#c8402f', 0, 3.05, .95], [box(.4, .42, 1), '#c8402f', 0, 3.05, -.95], [box(.42, .9, .8), '#3f5f8f', 0, 1.75], [box(.2, .3, .35), '#e3bd5a', 0, 3.02, 1.6], [box(.2, .3, .35), '#e3bd5a', 0, 3.02, -1.6], [ball(.42, 2), '#ef9a3c', 0, 3.85], [cyl(.75, .75, .07, 14), '#d9b04a', 0, 4.12], [cyl(.28, .42, .5, 12), '#d9b04a', 0, 4.38]]), paint()); scarecrow.scale.setScalar(1.7);
  const heart = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  const sh = [cow, scarecrow].map((m, i) => { const s = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#141c0c', transparent: true, opacity: .4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); s.scale.set(i ? 5 : 4, 1, i ? .8 : 1.5); s.rotation.y = -Math.atan2(-SUN.z, -SUN.x); return s; });
  g.add(cow, scarecrow, heart, ...sh);
  const stand = (m, s, p, reach) => { m.position.set(p.x, height(p.x, p.z), p.z); const x = p.x - SUN.x * reach, z = p.z - SUN.z * reach; s.position.set(x, height(x, z) + .35, z); };
  return {
    cow, scarecrow, heart,
    placeCow(p) { cow.rotation.y = hash(p.x, p.z) * 6.3; stand(cow, sh[0], p, 2.6); },
    place(p) {
      this.placeCow(p.cow); scarecrow.rotation.y = Math.PI; stand(scarecrow, sh[1], p.scarecrow, 5);
      const RINGS = 14, AROUND = 64, pos = [], col = [], idx = [], pinks = ['#e8488a', '#f06ba3', '#d9367a', '#f58bb8'].map(C);
      for (let r = 0; r <= RINGS; r++) for (let a = 0; a < AROUND; a++) { const t = a / AROUND * 6.28319, k = r / RINGS * 2.1, x = p.heart.x + (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k, z = p.heart.z + 16 * Math.sin(t) ** 3 * k, c = pinks[Math.floor(hash(r, a) * 4)]; pos.push(x, height(x, z) + .25, z); col.push(c.r, c.g, c.b); }
      for (let r = 0; r < RINGS; r++) for (let a = 0; a < AROUND; a++) { const i = r * AROUND + a, j = r * AROUND + (a + 1) % AROUND; idx.push(i, j, i + AROUND, j, j + AROUND, i + AROUND); }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); q.setIndex(idx); heart.material.side = THREE.DoubleSide; heart.geometry.dispose(); heart.geometry = q; heart.at = { x: p.heart.x, y: height(p.heart.x, p.heart.z), z: p.heart.z };
    },
  };
}

function wires(g) {
  const poles = [], pts = [];
  for (const x of L.POWER_X) for (let z = -1250; z < 1700; z += 50) {
    poles.push({ x, z });
    for (const o of [-1.6, 0, 1.6]) for (let k = 0; k < 6; k++) for (const t of [k / 6, (k + 1) / 6]) {
      const a = height(x, z), b = height(x, z + 50); pts.push(x + o, lerp(a, b, t) + L.POWER_H - .4 - 4 * 1.4 * t * (1 - t), z + t * 50);
    }
  }
  scatter(g, merge([[cyl(.2, .28, L.POWER_H + .6, 6), '#5b463b', 0, L.POWER_H / 2], [box(4, .25, .25), '#5b463b', 0, L.POWER_H - .7]]), poles);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#2e2a35' })));
}

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 16; i++) { const a = hash(i, 1) * 6.3, r = hash(i, 2) * 26, px = 64 + Math.cos(a) * r, py = 68 + Math.sin(a) * r * .5, R = 18 + hash(i, 3) * 18, g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  return new THREE.CanvasTexture(c);
}

export function makeWorld(scene) {
  const g = new THREE.Group(); scene.add(g);
  const ground = groundMesh(); g.add(ground);
  const trees = plantTrees(g); buildings(g); const cows = fieldThings(g); wires(g); const hidden = hiddenThings(g);

  // sky
  const su = { top: { value: C('#3f6fb5') }, mid: { value: C('#f0a58f') }, low: { value: C('#ffd9ae') }, sun: { value: SUN } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 20), new THREE.ShaderMaterial({
    uniforms: su, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top, mid, low, sun; void main(){ vec3 n = normalize(d); float h = max(n.y,0.);
      vec3 c = mix(low, mid, smoothstep(0.,.13,h)); c = mix(c, top, smoothstep(.08,.62,h));
      float s = max(dot(n,sun),0.); c += vec3(1.,.72,.42)*(pow(s,7.)*.28 + pow(s,60.)*.35) + vec3(1.,.93,.8)*smoothstep(.9992,.9996,s)*2.;
      gl_FragColor = vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  scene.fog = new THREE.FogExp2('#f3c3a4', .00021);

  const hemi = new THREE.HemisphereLight('#cfdcf5', '#7d7048', 1.5), sun = new THREE.DirectionalLight('#ffd3a0', 3.1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 2600 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .12;
  scene.add(hemi, sun, sun.target);

  // clouds, river mist
  const pt = puffTexture(), clouds = [], mist = [];
  for (let i = 0; i < 44; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthWrite: false, opacity: .75, color: '#ffe9dc', fog: false, rotation: hash(i, 8) * .5 - .25 }));
    const n = Math.floor(i / 4), a = hash(n, 1) * 6.283, r = 3200 + hash(n, 2) * 3200, w = 700 + hash(i, 4) * 700;
    s.userData = { x: Math.cos(a) * r + hash(i, 5) * 800, y: 950 + hash(n, 3) * 700 + hash(i, 6) * 90, z: Math.sin(a) * r + hash(i, 7) * 800 }; s.scale.set(w, w * .34, 1); clouds.push(s); scene.add(s);
  }
  for (let i = 0; i < 46; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthWrite: false, opacity: .42, color: '#ffe7da' }));
    const z = -1300 + i * 62; s.position.set(L.riverX(z) + (hash(i, 9) - .5) * 90, 6 + hash(i, 10) * 6, z); s.scale.set(150, 34, 1); mist.push(s); scene.add(s);
  }

  // other balloons out this morning
  const others = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Group(), sc = SCHEMES[(i * 3 + 1) % SCHEMES.length], tx = envelopeTexture(sc);
    const e = new THREE.Mesh(envelopeGeometry(24, 14), new THREE.MeshLambertMaterial({ map: tx, emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: .2, side: THREE.DoubleSide })); e.position.y = 3.6;
    m.add(e, new THREE.Mesh(merge([[box(1.5, 1.2, 1.5), '#8a5a35', 0, .6], ...[[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]].map(([x, z]) => [cyl(.04, .04, 2.6, 4), '#444444', x, 2.4, z])]), paint()));
    m.userData = { x: 330 + i * 560 + hash(i, 40) * 200, z: (i % 2 ? 1 : -1) * (210 + hash(i, 41) * 380) + 160, y: 90 + hash(i, 42) * 230, e, ph: hash(i, 43) * 20 };
    others.push(m); scene.add(m);
  }

  // geese
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .3, 0, 0, -.35, 1.5, 0, -.1], 3));
  const gm = new THREE.MeshBasicMaterial({ color: '#4c4350', side: THREE.DoubleSide }), geese = new THREE.Group(), body = ball(.28, 0); body.scale(1, 1, 3.2);
  for (let i = 0; i < 11; i++) { const b = new THREE.Group(), l = new THREE.Mesh(wing, gm), r = new THREE.Mesh(wing, gm); r.scale.x = -1; b.add(l, r, new THREE.Mesh(body, gm)); const k = Math.ceil(i / 2); b.position.set((i % 2 ? 1 : -1) * k * 2.2, k * .15, -k * 2.6); b.userData = { l, r }; geese.add(b); }
  scene.add(geese);

  // someone fishing
  const boat = new THREE.Mesh(merge([[box(4.6, .6, 1.6), '#2f6f73', 0, .3], [box(4.2, .1, 1.3), '#c79a62', 0, .62], [box(.5, .9, .6), '#d9482f', -.5, 1.1], [ball(.26, 1), '#e2b08f', -.5, 1.8], [cyl(.42, .42, .08, 10), '#e8cf82', -.5, 1.98], [cyl(.02, .04, 3.4, 4), '#4b382c', 1, 2.1, 0, 0, 0, -1]]), paint());
  boat.position.set(L.riverX(250) + 12, 0, 250); boat.rotation.y = .8; scene.add(boat);

  // chase truck and trailer
  const truck = new THREE.Group();
  const wheel = (x, z) => [cyl(.42, .42, .3, 12), '#26232b', x, .42, z, Math.PI / 2];
  const cab = new THREE.Mesh(merge([[box(5.2, .9, 2), '#e8502f', 0, 1], [box(2.2, .95, 1.86), '#e8502f', .1, 1.9], [box(2.24, .6, 1.7), '#33485c', .1, 1.95], [box(1.7, .6, 1.89), '#33485c', .1, 1.95], [box(.1, .3, 1.5), '#fff2c9', 2.62, 1.1], wheel(1.6, .95), wheel(1.6, -.95), wheel(-1.6, .95), wheel(-1.6, -.95)]), paint());
  const trailer = new THREE.Mesh(merge([[box(4, .3, 2.1), '#3b3c46', 0, .75], [box(4, .7, .1), '#ffc233', 0, 1.2, 1], [box(4, .7, .1), '#ffc233', 0, 1.2, -1], [box(.1, .7, 2), '#ffc233', 2, 1.2], [box(1.6, .1, .12), '#3b3c46', 2.7, .7], wheel(0, 1.1), wheel(0, -1.1)]), paint());
  trailer.position.x = -5.6; cab.castShadow = trailer.castShadow = true; truck.add(cab, trailer); scene.add(truck);

  const a = new THREE.Color(), dawn = { top: C('#4b76b8'), mid: C('#e9a0a0'), low: C('#ffcf9f'), sun: C('#ffbe85') }, morn = { top: C('#3f86d6'), mid: C('#9fcbe8'), low: C('#f3e6cf'), sun: C('#ffe9c8') };
  const V = new THREE.Vector3();
  return {
    hidden, church: { x: L.VILLAGE.x, y: height(L.VILLAGE.x, L.VILLAGE.z + 42) + 13, z: L.VILLAGE.z + 50 },
    truck, trees, geese, others, boat, cows, sun,
    update(t, dt, cam, bal, day) {
      const u = ground.material.userData.u; u.uTime.value = t; trees.update(t, cam);
      su.top.value.lerpColors(dawn.top, morn.top, day); su.mid.value.lerpColors(dawn.mid, morn.mid, day); su.low.value.lerpColors(dawn.low, morn.low, day);
      a.lerpColors(su.low.value, su.mid.value, .35); scene.fog.color.copy(a); u.uSkyCol.value.lerpColors(su.mid.value, su.top.value, .25);
      sun.color.lerpColors(dawn.sun, morn.sun, day);
      sky.position.copy(cam.position);
      for (const c of clouds) { const d = c.userData; c.position.set(cam.position.x + d.x, d.y, cam.position.z + d.z); c.material.color.lerpColors(dawn.mid, new THREE.Color('#ffffff'), .55 + .45 * day); }
      mist.forEach((m, i) => { m.material.opacity = .4 * (1 - day * .75) * smooth(30, 260, cam.position.distanceTo(m.position)); m.position.x += Math.sin(t * .1 + i) * .01; });
      // centre the shadow map where the balloon's shadow falls
      const h = height(bal.x, bal.z), k = Math.max(0, bal.y + 9 - h) / SUN.y;
      V.set(bal.x - SUN.x * k, 0, bal.z - SUN.z * k); V.y = height(V.x, V.z) + 4;
      const snap = 1 / 15; V.x = Math.round(V.x / snap) * snap; V.z = Math.round(V.z / snap) * snap;
      sun.target.position.copy(V); sun.position.copy(V).addScaledVector(SUN, Math.min(2400, k + 120));
      for (const o of others) { const d = o.userData; o.position.set(d.x + t * 1.6, height(d.x, d.z) + d.y + Math.sin(t * .05 + d.ph) * 22, d.z + t * .25); const fire = (t + d.ph) % 17 < 2.4; d.e.material.emissiveIntensity += ((fire ? .75 : .2) - d.e.material.emissiveIntensity) * .1; }
      const gt = (t * 11) % 2600, gx = bal.x + 200; if (!geese.userData.on || Math.abs(geese.position.z - bal.z) > 1500) { geese.userData = { on: true, x: gx + 90, z: bal.z - 900, y: Math.max(bal.y, h + 60) + 25 }; }
      const G = geese.userData; G.z += dt * 13; geese.position.set(G.x, G.y, G.z);
      geese.children.forEach((b, i) => { const f = Math.sin(t * 8 + i) * .55; b.userData.l.rotation.z = f; b.userData.r.rotation.z = -f; });
      boat.position.y = Math.sin(t * 1.3) * .05; boat.rotation.z = Math.sin(t) * .02;
    },
  };
}
