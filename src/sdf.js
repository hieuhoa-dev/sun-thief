// Sculpting: signed-distance shapes turned into smooth meshes with naive surface nets.
import * as THREE from 'three';
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const sphere = (x, y, z, cx, cy, cz, r) => Math.hypot(x - cx, y - cy, z - cz) - r;
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  x -= cx; y -= cy; z -= cz;
  const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
export const cap = (x, y, z, ax, ay, az, bx, by, bz, r0, r1) => {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(px - dx * h, py - dy * h, pz - dz * h) - (r0 + (r1 - r0) * h);
};

export function meshSDF(f, min, max, cell, colorFn) {
  const n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / cell) + 1);
  const [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz);
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++)
    F[q] = f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  return netsFromField(F, n, min, cell, colorFn, f);
}

export function netsFromField(F, [nx, ny, nz], min, cell, colorFn, f) {
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], sy = nx, sz = nx * ny;
  const co = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = i + j * sy + k * sz; let m = 0;
    for (let c = 0; c < 8; c++) if (F[q + co[c]] < 0) m |= 1 << c;
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, w = 0;
    for (const [a, b] of E) {
      if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      const A = F[q + co[a]], B = F[q + co[b]], t = A / (A - B);
      x += (a & 1) + ((b & 1) - (a & 1)) * t;
      y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; w++;
    }
    id[q] = pos.length / 3;
    pos.push(min[0] + (i + x / w) * cell, min[1] + (j + y / w) * cell, min[2] + (k + z / w) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = i + j * sy + k * sz, s = F[q] < 0;
    if (s !== F[q + 1] < 0) quad(id[q - sy - sz], id[q - sz], id[q], id[q - sy], !s);
    if (s !== F[q + sy] < 0) quad(id[q - 1 - sz], id[q - 1], id[q], id[q - sz], !s);
    if (s !== F[q + sz] < 0) quad(id[q - 1 - sy], id[q - sy], id[q], id[q - 1], !s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (f) {
    const N = new Float32Array(pos.length), e = cell * .5;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1;
      N[i] = a / l; N[i + 1] = b / l; N[i + 2] = c / l;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  } else g.computeVertexNormals();
  if (colorFn) {
    const C = new Float32Array(pos.length), c = new THREE.Color(), N = g.attributes.normal.array;
    for (let i = 0; i < pos.length; i += 3) { c.set(colorFn(pos[i], pos[i + 1], pos[i + 2], N[i], N[i + 1], N[i + 2])); C[i] = c.r; C[i + 1] = c.g; C[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  }
  return g;
}

// Billowing cumulus: spheres budding off spheres, splatted into a field.
export function cloudGeometry(rand, { w = 1, h = .7, d = 1, res = 44, buds = 5, base = .12, flat = true } = {}) {
  const S = [];
  const core = 6 + (rand() * 4 | 0);
  for (let i = 0; i < core; i++) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * .55, up = Math.pow(rand(), .8) * h * (1 - r);
    const R = .26 + .2 * (1 - r) * rand() + .05;
    S.push([Math.cos(a) * r * w, base + up, Math.sin(a) * r * d, R, 0]);
  }
  for (let g = 0, s = 0; g < 2; g++) {
    const e = S.length;
    for (; s < e; s++) for (let b = 0; b < (g ? 4 : buds + 2); b++) {
      const p = S[s], a = rand() * 6.283, y = rand() * 1.25 - .25, q = Math.sqrt(Math.max(0, 1 - y * y));
      const R = p[3] * (.38 + .24 * rand());
      S.push([p[0] + Math.cos(a) * q * p[3] * .86, p[1] + y * p[3] * .86, p[2] + Math.sin(a) * q * p[3] * .86, R, g + 1]);
    }
  }
  let X = 0, Y = 0, Z = 0;
  for (const p of S) { X = Math.max(X, Math.abs(p[0]) + p[3]); Y = Math.max(Y, p[1] + p[3]); Z = Math.max(Z, Math.abs(p[2]) + p[3]); }
  const cell = 2 * Math.max(X, Z) / res, m = cell * 2.5, min = [-X - m, -m - .1, -Z - m];
  const n = [2 * X + 2 * m, Y + 2 * m + .1, 2 * Z + 2 * m].map(v => Math.ceil(v / cell) + 1);
  const F = new Float32Array(n[0] * n[1] * n[2]).fill(cell * 3);
  for (const [x, y, z, r, lvl] of S) {
    const R = r + cell * 3, k = lvl ? r * .22 : .12;
    const lo = [x, y, z].map((v, i) => Math.max(0, Math.floor((v - R - min[i]) / cell))), hi = [x, y, z].map((v, i) => Math.min(n[i] - 1, Math.ceil((v + R - min[i]) / cell)));
    for (let c = lo[2]; c <= hi[2]; c++) for (let b = lo[1]; b <= hi[1]; b++) for (let a = lo[0]; a <= hi[0]; a++) {
      const q = a + n[0] * (b + n[1] * c);
      F[q] = smin(F[q], Math.hypot(min[0] + a * cell - x, min[1] + b * cell - y, min[2] + c * cell - z) - r, k);
    }
  }
  if (flat) for (let c = 0, q = 0; c < n[2]; c++) for (let b = 0; b < n[1]; b++) for (let a = 0; a < n[0]; a++, q++) F[q] = smax(F[q], -(min[1] + b * cell), .12);
  return netsFromField(F, n, min, cell);
}
