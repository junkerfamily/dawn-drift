// Trees: a trunk with branches, a dark core, and a coat of leafy cards lit as one soft crown.
// Each kind comes in three versions: full for nearby (0), lighter for the middle distance (1), bare minimum for far away (2). Everything is drawn here, no image files.
import * as THREE from '../vendor/three.module.js';
import { hash, lerp, clamp, smooth } from './land.js';

const S = 256, V3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0);
let seed = 1; const rnd = () => hash(seed++, 77.7, 3.3), span = (a, b) => a + rnd() * (b - a);

// one 512 picture in four parts: leaf spray, fir bough, solid foliage, bark
function picture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = S * 2; const c = cv.getContext('2d', { willReadFrequently: true });
  const leaf = (x, y, len, a, b) => { const g = Math.round(b * 255); c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = `rgb(${g},${g},${Math.round(g * .9)})`; c.beginPath(); c.moveTo(-len, 0); c.quadraticCurveTo(0, -len * .75, len, 0); c.quadraticCurveTo(0, len * .75, -len, 0); c.fill(); c.strokeStyle = `rgba(40,45,25,${.25})`; c.lineWidth = 1; c.beginPath(); c.moveTo(-len, 0); c.lineTo(len * .8, 0); c.stroke(); c.restore(); };
  for (let i = 0; i < 300; i++) { const k = i / 300, a = rnd() * 6.283, r = Math.sqrt(rnd()) * (112 - 20 * k) * (.8 + .2 * hash(Math.floor(a * 3.2), 5)); leaf(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, span(9, 14), a + span(-1.2, 1.2), lerp(.6, 1, k) * span(.9, 1)); }
  // fir bough: the stem runs left to right and the needles sweep forward
  c.save(); c.translate(S, 0); c.beginPath(); c.rect(0, 0, S, S); c.clip(); c.lineCap = 'round';
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 26; i++) { const x = 10 + i * 8.6, w = Math.sin(clamp((x + 26) / 262, 0, 1) * Math.PI) ** .7 * 92; for (const s of [-1, 1]) { const L = w * span(.72, 1.05), ex = x + L * .5, ey = S / 2 + s * L; for (let n = 0; n < 12; n++) { const t = n / 12, g = Math.round(255 * lerp(.6, 1, pass / 2) * span(.8, 1)); c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = 3.4; const px = lerp(x, ex, t), py = lerp(S / 2, ey, t); c.beginPath(); c.moveTo(px, py); c.lineTo(px + span(8, 16), py + span(-9, 9)); c.stroke(); } } }
  c.restore();
  c.save(); c.beginPath(); c.rect(0, S, S, S); c.clip(); c.fillStyle = '#9a9a8c'; c.fillRect(0, S, S, S); for (let i = 0; i < 620; i++) leaf(rnd() * S, S + rnd() * S, span(8, 14), rnd() * 6.3, lerp(.55, .95, i / 620)); c.restore();
  c.fillStyle = '#b5a99b'; c.fillRect(S, S, S, S); for (let i = 0; i < 420; i++) { const g = span(70, 215) | 0; c.fillStyle = `rgba(${g},${g * .93 | 0},${g * .85 | 0},.45)`; c.fillRect(S + rnd() * S, S + rnd() * S, span(2, 6), span(20, 80)); }
  const im = c.getImageData(0, 0, S * 2, S * 2), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 128) d[i] = d[i + 1] = d[i + 2] = 205;   // no dark fringe where leaves end
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S * 2, S * 2, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const CELL = { leaf: [0, 0], fir: [.5, 0], solid: [0, .5], bark: [.5, .5] }, uvIn = (c, u, v) => [CELL[c][0] + .008 + u * .484, CELL[c][1] + .008 + v * .484];

function builder() {
  const p = [], n = [], col = [], uv = [], leaf = [];
  const vert = (a, nn, k, t, l) => { p.push(a.x, a.y, a.z); n.push(nn.x, nn.y, nn.z); col.push(k[0], k[1], k[2]); uv.push(t[0], t[1]); leaf.push(l); };
  const B = {
    limb(a, b, r0, r1, sides, tone = [.42, .33, .27]) {
      const ax = b.clone().sub(a).normalize(), s = V3(0, 0, 1).cross(ax); if (s.lengthSq() < .01) s.set(1, 0, 0); s.normalize(); const t = ax.clone().cross(s), len = a.distanceTo(b);
      const ring = (o, r, i) => { const g = i / sides * 6.28319, d = s.clone().multiplyScalar(Math.cos(g)).addScaledVector(t, Math.sin(g)); return [o.clone().addScaledVector(d, r), d]; };
      for (let i = 0; i < sides; i++) { const [a0, n0] = ring(a, r0, i), [a1, n1] = ring(a, r0, i + 1), [b0] = ring(b, r1, i), [b1] = ring(b, r1, i + 1), u0 = i / sides, u1 = (i + 1) / sides, v = Math.min(1, len / 5), q = (x, m, u, w) => vert(x, m, tone, uvIn('bark', u, w), 0); q(a0, n0, u0, 0); q(b0, n0, u0, v); q(a1, n1, u1, 0); q(a1, n1, u1, 0); q(b0, n0, u0, v); q(b1, n1, u1, v); }
    },
    core(c, r, sy, detail, tone, mid) {
      const g = new THREE.IcosahedronGeometry(1, detail), q = g.attributes.position;
      for (let i = 0; i < q.count; i++) { const d = V3().fromBufferAttribute(q, i), x = V3(c.x + d.x * r, c.y + d.y * r * sy, c.z + d.z * r); vert(x, x.clone().sub(mid).normalize(), [tone, tone, tone], uvIn('solid', [.05, .95, .5][i % 3], [.08, .2, .95][i % 3]), 1); }
    },
    // a flat spray of leaves at c; it is lit by the crown's direction, not its own, which is what makes the crown look soft
    card(c, face, size, cell, light, tone, long = 1) {
      const s = UP.clone().cross(face); if (s.lengthSq() < .01) s.set(1, 0, 0); s.normalize(); const t = face.clone().cross(s), a = cell === 'leaf' ? rnd() * 6.283 : 0, u = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a)), v = face.clone().cross(u);
      B.quad(c, u.multiplyScalar(size * .5 * long), v.multiplyScalar(size * .5), cell, light, tone);
    },
    quad(c, u, v, cell, light, tone) { const q = (a, b) => vert(c.clone().addScaledVector(u, a).addScaledVector(v, b), light, tone, uvIn(cell, a * .5 + .5, b * .5 + .5), 1); q(-1, -1); q(1, -1); q(1, 1); q(-1, -1); q(1, 1); q(-1, 1); },
    done() { const g = new THREE.BufferGeometry(), f = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); f('position', p, 3); f('normal', n, 3); f('color', col, 3); f('uv', uv, 2); f('leaf', leaf, 1); return g; },
  };
  return B;
}

// blobs = [x, y, z, radius, squash]. The crown is the leafy skin over all of them.
function broadleaf(blobs, { fork, trunk = .42, cards, size, far }) {
  const B = builder(), lo = Math.min(...blobs.map(b => b[1] - b[3] * b[4])), hi = Math.max(...blobs.map(b => b[1] + b[3] * b[4])), mid = V3(0, lerp(lo, hi, .38), 0), base = V3(0, -.6, 0), f = V3(0, fork, 0);
  if (far > 1) B.limb(base, f, trunk * 1.2, trunk, 3); else { B.limb(base, V3(0, .7, 0), trunk * 1.7, trunk, far ? 4 : 7); B.limb(V3(0, .7, 0), f, trunk, trunk * .72, far ? 4 : 7); }
  if (!far) for (const b of blobs.slice(1, 7)) B.limb(f.clone().setY(fork - span(0, .8)), V3(b[0] * .8, b[1] - b[3] * .2, b[2] * .8), trunk * .5, .07, 4);
  blobs.forEach((b, i) => { if (i < [9, 5, 3][far]) B.core(V3(b[0], b[1], b[2]), b[3] * ([.78, .9, 1][far]), b[4], i || far > 1 ? 0 : 1, far ? .74 : .6, mid); });
  const area = blobs.reduce((s, b) => s + b[3] ** 2, 0);
  for (const b of blobs) for (let i = 0, n = Math.round(cards * b[3] ** 2 / area); i < n; i++) {
    const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + b[0] * 3, r = Math.sqrt(1 - y * y), d = V3(Math.cos(a) * r, y, Math.sin(a) * r), c = V3(b[0] + d.x * b[3], b[1] + d.y * b[3] * b[4], b[2] + d.z * b[3]).add(V3(span(-.2, .2), span(-.2, .2), span(-.2, .2)));
    if (blobs.some(o => o !== b && Math.hypot(c.x - o[0], (c.y - o[1]) / o[4], c.z - o[2]) < o[3] * .78)) continue;                                                     // hidden inside another part of the crown
    const light = c.clone().sub(mid).normalize().addScaledVector(d, .55).add(V3(0, .18, 0)).normalize(), face = d.clone().add(V3(span(-.8, .8), span(-.5, .7), span(-.8, .8))).normalize(), k = lerp(.68, 1.1, smooth(lo, hi, c.y)) * lerp(.82, 1, d.y * .5 + .5) * span(.93, 1.07);
    B.card(c, face, size * span(.8, 1.2), 'leaf', light, [k * span(.95, 1.1), k, k * span(.8, 1)]);
  }
  return B.done();
}
function fir(far) {
  const B = builder(), H = 12.5, tiers = [12, 5, 4][far], mid = V3(0, 4, 0);
  B.limb(V3(0, -.6, 0), V3(0, H * .9, 0), .34, .05, far ? 4 : 6);
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - .3), y = lerp(1.7, H - .5, k), R = lerp(3.1, .55, k ** .9) * span(.93, 1.05), n = far ? 5 - far : Math.round(lerp(9, 4, k)), off = rnd() * 6.3;
    for (let i = 0; i < n; i++) {
      const a = off + i / n * 6.283 + span(-.15, .15), out = V3(Math.cos(a), 0, Math.sin(a)), dir = out.clone().multiplyScalar(R * .5).add(V3(0, -R * span(.16, .26), 0)), side = V3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(Math.min(R * .5, 1.25) * [1, 1.7, 2.1][far]), c = V3(0, y, 0).add(dir), tone = lerp(.62, 1.1, k) * span(.85, 1.1), light = out.clone().add(V3(0, .75, 0)).normalize();
      B.quad(c, dir, side, 'fir', light, [tone, tone, tone]);
      if (far < 2) B.quad(c.clone().add(V3(0, -.12, 0)), dir, V3(0, 1, 0).multiplyScalar(R * .3).addScaledVector(side, .35), 'fir', light, [tone * .8, tone * .8, tone * .8]);
    }
  }
  const g = new THREE.ConeGeometry(1.55, H * .84, 7, 1, true).toNonIndexed(), q = g.attributes.position;                                                                 // dark heart, so you can't see through it
  const geo = B.done(), P = [...geo.attributes.position.array], N = [...geo.attributes.normal.array], K = [...geo.attributes.color.array], T = [...geo.attributes.uv.array], F = [...geo.attributes.leaf.array];
  for (let i = 0; i < q.count; i++) { const d = V3(q.getX(i), .4, q.getZ(i)).normalize(); P.push(q.getX(i), q.getY(i) + H * .42 + 1.4, q.getZ(i)); N.push(d.x, d.y, d.z); K.push(.42, .42, .42); T.push(...uvIn('solid', [.05, .95, .5][i % 3], [.08, .2, .95][i % 3])); F.push(1); }
  const out = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['color', K, 3], ['uv', T, 2], ['leaf', F, 1]]) out.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return out;
}

const OAK = [[0, 6.3, 0, 2.7, .85], [2.3, 5.2, .6, 1.9, .82], [-2.1, 5.4, -.9, 2, .82], [.5, 5.1, 2.3, 1.8, .85], [-.5, 5.3, -2.4, 1.8, .85], [1.1, 7.7, -.8, 1.7, .85], [-1.1, 7.5, .9, 1.6, .85], [-1.9, 4.7, 1.6, 1.4, .8]];
const MAPLE = [[0, 6.2, 0, 2.5, 1.15], [1.5, 5, .9, 1.7, 1], [-1.5, 5.2, .7, 1.7, 1], [.1, 4.9, -1.7, 1.7, 1], [.7, 8.1, .4, 1.6, 1.05], [-.6, 8, -.6, 1.5, 1.05], [0, 9.3, 0, 1.1, 1.1]];
const POPLAR = [[0, 5.6, 0, 1.5, 1.7], [.35, 3.7, .3, 1.35, 1.3], [-.35, 4.2, -.25, 1.3, 1.4], [.2, 7.9, -.2, 1.25, 1.6], [-.15, 9.7, .15, .95, 1.7]];
const KINDS = {
  oak: far => broadleaf(OAK, { fork: 3.4, cards: [330, 48, 20][far], size: [1.45, 2.6, 3.7][far], far }),
  maple: far => broadleaf(MAPLE, { fork: 3, trunk: .34, cards: [290, 42, 18][far], size: [1.3, 2.4, 3.4][far], far }),
  poplar: far => broadleaf(POPLAR, { fork: 2.6, trunk: .28, cards: [240, 36, 16][far], size: [1.05, 1.8, 2.6][far], far }),
  fir,
};

const C = h => new THREE.Color(h);
const GREEN = ['#7ea24a', '#64903f', '#8fae4e', '#6f9740', '#a3ad52'].map(C), FALL = ['#d9a63a', '#e08a33', '#cd5f30', '#c2482f', '#dcb94c'].map(C), FIR = ['#4d7550', '#446b48', '#5b8258'].map(C);
const mixOf = (list, k, j) => list[Math.floor(k * list.length) % list.length].clone().lerp(list[Math.floor(j * list.length) % list.length], .4).multiplyScalar(lerp(.9, 1.12, hash(k * 91, j * 37)));

function leafy(sway) {
  const map = picture(), u = { uTime: { value: 0 }, uSway: { value: sway } }, mat = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: .45, alphaToCoverage: true });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float leaf; uniform float uTime, uSway;')
      .replace('#include <color_vertex>', `vColor = vec4(color, 1.);
        #ifdef USE_INSTANCING_COLOR
          if (leaf > .5) vColor.rgb *= instanceColor.rgb * 1.55;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * .07 + instanceMatrix[3].z * .05, bend = uSway * leaf * position.y * .012;
          transformed.x += (sin(uTime * 1.1 + ph) + .5 * sin(uTime * 2.7 + ph * 3. + position.z)) * bend; transformed.z += cos(uTime * .9 + ph * 2. + position.x * .6) * bend;
        #endif`);
    s.fragmentShader = s.fragmentShader
      // leaves thin out in small pictures of themselves; put the lost coverage back so far trees stay full
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 tx = vMapUv * 512.; diffuseColor.a *= 1. + .3 * max(0., .5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx)))));')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  return { mat, u };
}

// items: { x, z, y, s, tall, turn, r, kind }. Grouped by stretch of country; far groups switch to the light version.
export function makeTrees(group, items, height) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, { mat, u } = leafy(calm ? 0 : 1), o = new THREE.Object3D(), sets = [], chunks = new Map(), geo = {};
  for (const k in KINDS) { seed = 1000; geo[k] = [0, 1, 2].map(KINDS[k]); }
  for (const it of items) { const k = `${it.kind}|${Math.floor(it.x / 480)}|${Math.floor(it.z / 480)}`; (chunks.get(k) || chunks.set(k, []).get(k)).push(it); }
  for (const [key, list] of chunks) {
    const kind = key.split('|')[0], im = new THREE.InstancedMesh(geo[kind][2], mat, list.length);
    list.forEach((it, n) => {
      o.position.set(it.x, height(it.x, it.z), it.z); o.rotation.set(0, it.turn, 0); o.scale.set(it.s, it.s * it.tall, it.s); o.updateMatrix(); im.setMatrixAt(n, o.matrix);
      const j = hash(it.x * 3.1, it.z); im.setColorAt(n, kind === 'fir' ? mixOf(FIR, it.r, j) : mixOf(it.r > .58 ? FALL : GREEN, hash(it.z, it.x * 2.3), j));
    });
    im.geometry = geo[kind][0]; im.computeBoundingSphere(); im.geometry = geo[kind][2]; group.add(im); sets.push({ im, geo: geo[kind], at: 2, c: im.boundingSphere.center, r: im.boundingSphere.radius });
  }
  const EDGE = [180, 620];                                  // where each version takes over; a little slack stops it flipping back and forth
  return { count: items.length, update(t, cam) {
    u.uTime.value = t;
    for (const s of sets) { const d = s.c.distanceTo(cam.position) - s.r; let k = 0; while (k < 2 && d > EDGE[k] + (s.at <= k ? 30 : 0)) k++; if (k !== s.at) s.im.geometry = s.geo[s.at = k]; }
  } };
}
