// Mesh kitbash helpers: merge coloured parts, loft wings, update ribbons.
import * as THREE from 'three';
import { V3 } from './math.js';
const m4 = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V3(...(typeof s === 'number' ? [s, s, s] : s)));
export class Kit {
  constructor() { this.P = []; this.N = []; this.C = []; }
  add(g, color, p, r, s, mirror) {
    const go = (M, flip) => {
      const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(M);
      const P = q.attributes.position.array, N = q.attributes.normal.array, c = new THREE.Color();
      for (let i = 0; i < P.length; i += 9) {
        c.set(typeof color === 'function' ? color((P[i] + P[i + 3] + P[i + 6]) / 3, (P[i + 1] + P[i + 4] + P[i + 7]) / 3, (P[i + 2] + P[i + 5] + P[i + 8]) / 3) : color);
        for (const k of flip ? [0, 6, 3] : [0, 3, 6]) { this.P.push(P[i + k], P[i + k + 1], P[i + k + 2]); this.N.push(N[i + k], N[i + k + 1], N[i + k + 2]); this.C.push(c.r, c.g, c.b); }
      }
    };
    const M = m4(p, r, s); go(M, false);
    if (mirror) go(new THREE.Matrix4().makeScale(-1, 1, 1).multiply(M), true);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    return g;
  }
}
// sections: [x, y, z(leading edge), chord, thickness, twistUp]; lofted along x
export function wing(sections, n = 10, vertical = false) {
  const foil = []; // closed loop, 0..1 chord
  for (let i = 0; i <= n; i++) { const t = i / n, x = .5 - .5 * Math.cos(Math.PI * t); foil.push([x, 2.6 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4)]); }
  const loop = [...foil.map(([x, y]) => [x, y]), ...foil.slice(1, -1).reverse().map(([x, y]) => [x, -y * .6])];
  const P = [], I = [], m = loop.length;
  for (const [x, y, z, c, t] of sections) for (const [a, b] of loop) vertical ? P.push(b * t, x, z + a * c + y) : P.push(x, y + b * t, z + a * c);
  for (let s = 0; s < sections.length - 1; s++) for (let i = 0; i < m; i++) { const a = s * m + i, b = s * m + (i + 1) % m, c = a + m, d = b + m; vertical ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); }
  const e = (sections.length - 1) * m; for (let i = 1; i < m - 1; i++) vertical ? I.push(e, e + i, e + i + 1) : I.push(e, e + i + 1, e + i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export const catmull = (rows, sub) => { // refine wing sections smoothly
  const out = []; for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < sub; k++) {
    const t = k / sub, p = [rows[Math.max(0, i - 1)], rows[i], rows[i + 1], rows[Math.min(rows.length - 1, i + 2)]];
    out.push(p[1].map((_, j) => .5 * (2 * p[1][j] + (p[2][j] - p[0][j]) * t + (2 * p[0][j] - 5 * p[1][j] + 4 * p[2][j] - p[3][j]) * t * t + (3 * p[1][j] - p[0][j] - 3 * p[2][j] + p[3][j]) * t ** 3)));
  } out.push(rows.at(-1)); return out;
};
export function lathe(profile, seg = 28) { // [[z, r]...] -> body of revolution along z
  const g = new THREE.LatheGeometry(profile.map(([z, r]) => new THREE.Vector2(Math.max(r, .0001), z)), seg); g.rotateX(Math.PI / 2); return g;
}
export class Ribbon { // camera-independent two-sided strip, refilled every frame
  constructor(n, material, parent, caster) {
    this.n = n; this.p = new Float32Array(n * 6); this.nn = new Float32Array(n * 6);
    const g = new THREE.BufferGeometry(), I = [], uv = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nn, 3));
    for (let i = 0; i < n; i++) { uv.push(0, i / (n - 1), 1, i / (n - 1)); if (i < n - 1) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; if (caster) this.mesh.layers.enable(1); parent.add(this.mesh);
  }
  // f(t, P, W): centre into P, half-width vector into W
  fill(f) {
    const P = V3(), W = V3(), Q = V3(), N = V3(), pr = V3();
    for (let i = 0; i < this.n; i++) {
      f(i / (this.n - 1), P, W); const o = i * 6;
      this.p[o] = P.x - W.x; this.p[o + 1] = P.y - W.y; this.p[o + 2] = P.z - W.z; this.p[o + 3] = P.x + W.x; this.p[o + 4] = P.y + W.y; this.p[o + 5] = P.z + W.z;
      if (i) { Q.copy(P).sub(pr); N.crossVectors(W, Q).normalize(); for (let k = i === 1 ? 0 : i; k <= i; k++) for (let j = 0; j < 2; j++) { this.nn[k * 6 + j * 3] = N.x; this.nn[k * 6 + j * 3 + 1] = N.y; this.nn[k * 6 + j * 3 + 2] = N.z; } }
      pr.copy(P);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}
export const cast = m => { m.layers.enable(1); m.frustumCulled = false; return m; };
