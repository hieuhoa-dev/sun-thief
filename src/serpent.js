// The Night: a porcelain-masked sky serpent. Head is sculpted in SDFs, the body is a
// tube re-lofted every frame along the path the head has already flown.
import * as THREE from 'three';
import { V3, TAU, clamp, lerp, step01, wob, rng } from './math.js';
import { gmat, ID } from './gbuffer.js';
import { Kit, Ribbon, cast } from './build.js';
import { meshSDF, smin, smax, sphere, ell, cap } from './sdf.js';

const IVORY = '#fff4e2', VERM = '#e5321f', INDIGO = '#2a2166', GOLD = '#f2b134', GUM = '#c4213f', BLACK = '#1c1238';
export const RINGS = 150, SEG = 18, LEN = 300;

const lip = z => -.55 + .5 * Math.sin((z + 1) * .42) * (z < 0 ? 1 : .6) + (z < -6 ? (z + 6) * -.12 : 0);
function skull() {
  const f = (x, y, z) => {
    const X = Math.abs(x);
    let d = ell(x, y, z, 0, 1.2, 2.2, 3.1, 2.7, 4.2);
    d = smin(d, ell(x, y, z, 0, .7, -3.6, 1.95, 1.35, 5), 1.6);
    d = smin(d, ell(X, y, z, .75, 1.35, -7.3, .95, .85, 1.25), .8);              // nose
    d = smin(d, ell(X, y, z, 2.6, .1, 1.6, 1.25, 1.35, 2.6), .9);               // cheekbone
    d = smin(d, cap(X, y, z, .7, 2.35, -4, 3.1, 3.5, 1.2, .42, .75), .7);       // furious brow
    d = smin(d, cap(X, y, z, 3.1, 3.5, 1.2, 4.3, 4.3, 4, .7, .1), .5);
    d = smin(d, cap(x, y, z, 0, 2.2, -5.5, 0, 3.5, 1.5, .25, .45), .7);         // ridge
    d = smax(d, -ell(X, y, z, 2.35, 1.95, -1.55, 1, .78, 1.35), .25);           // socket
    d = smax(d, -sphere(X, y, z, .85, 1.55, -8.6, .5), .2);                     // nostril
    d = smax(d, lip(z) - y, .18);                                             // mouth line
    d = smax(d, -ell(x, y, z, 0, -.9, -3.2, 1.35, 1.5, 5), .25);                // palate
    return d;
  };
  return meshSDF(f, [-5, -2.6, -9.4], [5, 5, 7], .15, (x, y, z, nx, ny) => {
    const X = Math.abs(x);
    if (y < lip(z) + .12 && (X < 1.5 && ny < -.2)) return GUM;
    const ex = X - 2.35, ey = y - 1.95, ez = z + 1.55, r = Math.hypot(ex * .4, ey * 1.15, ez * .8);
    if (r < 1.02) return BLACK;
    if (r < 1.42) return VERM;
    if (Math.abs(y - 1.1 - .12 * (z - 2) - .25 * Math.sin(z * .8)) < .2 && z > .2 && X > 1.6) return VERM;
    if (y < lip(z) + .42 && z < 1.5) return VERM;
    if (z < -7.4 && y > 1.5) return VERM;
    if (X < .55 && y > 1.6 && Math.abs(((z + 20) % 1.6) - .8) < .32 && z > -5.5 && z < 2) return GOLD;
    if (z > 3.4 + .5 * Math.sin(y * 3)) return INDIGO;
    return IVORY;
  });
}
function jaw() {
  const f = (x, y, z) => {
    let d = ell(x, y, z, 0, -.35, -3, 1.75, 1.35, 5.3);
    d = smin(d, ell(x, y, z, 0, -.9, -7.1, .8, .8, 1), .7);
    d = smin(d, ell(Math.abs(x), y, z, 2.1, -.2, .8, .95, 1.2, 2.2), .8);
    d = smax(d, y - (lip(z) - .12), .15);
    d = smax(d, -ell(x, y, z, 0, .55, -3.2, 1.25, 1.35, 4.9), .2);
    return d;
  };
  return meshSDF(f, [-3.6, -2.6, -9], [3.6, 1, 3.6], .15, (x, y, z, nx, ny) => (ny > .35 && Math.abs(x) < 1.55) ? GUM : y > lip(z) - .55 ? VERM : (y < -1.1 && z > -5 ? INDIGO : IVORY));
}
const tooth = (h, r) => { const g = new THREE.ConeGeometry(r, h, 9, 4); g.translate(0, h / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h; p.setZ(i, p.getZ(i) + y * y * h * .28); } g.computeVertexNormals(); return g; };
function horn(pts, r0) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), n = 26, m = 9, g = new THREE.TubeGeometry(c, n, 1, m), p = g.attributes.position, q = V3();
  for (let i = 0; i <= n; i++) { c.getPointAt(i / n, q); const r = r0 * Math.pow(1 - i / n, .7) * (1 + .1 * Math.sin(i * 2.4)) + .015; for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j; p.setXYZ(k, q.x + (p.getX(k) - q.x) * r, q.y + (p.getY(k) - q.y) * r, q.z + (p.getZ(k) - q.z) * r); } }
  g.computeVertexNormals(); return g;
}
function blade(len, w) { // mane tuft: curved leaf pointing +z
  const n = 8, P = [], I = []; for (let i = 0; i <= n; i++) { const t = i / n, h = w * Math.sin(Math.pow(t, .6) * Math.PI) * .5 + .03 * (1 - t), y = Math.sin(t * 2.4) * len * .16; P.push(-h, y - h * .3, t * len, 0, y + h * .5, t * len, h, y - h * .3, t * len); if (i < n) { const a = i * 3; for (const o of [0, 1]) I.push(a + o, a + o + 3, a + o + 1, a + o + 1, a + o + 3, a + o + 4); I.push(a, a + 2, a + 3, a + 2, a + 5, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

const HS = 1.85;
export function headPose(c, u = c.u) { // shared with the cameras, which like to sit in its mouth
  const a = c.serp(u, V3()), dir = V3().subVectors(a, c.serp(u - .07, V3())).normalize();
  if (c.serpAim) dir.lerp(V3().subVectors(c.serpAim, a).normalize(), c.aimW ?? .55).normalize();
  const X = V3().crossVectors(dir, c.serpUp || V3(0, 1, 0)).normalize(), Y = V3().crossVectors(X, dir).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, dir.clone().negate())); if (c.serpRoll) q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), c.serpRoll));
  const p = a.clone().addScaledVector(dir, 5.6); return { p, q, dir, at: (x, y, z) => V3(x, y, z).multiplyScalar(HS).applyQuaternion(q).add(p) };
}

export class Serpent {
  constructor(scene) {
    this.dawn = { value: 0 }; this.dawnFrom = { value: 0 };
    const uDawn = { uDawn: this.dawn };
    // dawn wash: skin turns from night-indigo to gold as uDawn sweeps head -> tail
    const wash = `if(uDawn<.001){} else if(DAWNPOS<uDawn){ float lum=dot(alb,vec3(.3,.6,.1)); alb=lum<.25?mix(vec3(1.,.70,.22),vec3(1.,.5,.28),smoothstep(.05,.2,lum)):alb; } else if(DAWNPOS<uDawn+.03){ alb=vec3(1.,.97,.8); emi=1.; }`;
    const H = this.h = new THREE.Group(); scene.add(H);
    const mk = (g, o = {}) => cast(new THREE.Mesh(g, gmat({ vcol: true, id: ID.MASK, uniforms: uDawn, decl: 'uniform float uDawn;', surface: wash.replaceAll('DAWNPOS', '0.'), ...o })));
    H.add(mk(skull(), { surface: `
      if(!(vC.g<.2&&vC.b>.2&&vC.b<.3)){ float X=abs(vP.x),y=vP.y,z=vP.z; vec3 verm=vec3(.90,.20,.12),gold=vec3(.95,.69,.2);
        float lp=-.55+.5*sin((z+1.)*.42)*(z<0.?1.:.6)+(z<-6.?(z+6.)*-.12:0.); float r=length(vec3((X-2.35)*.4,(y-1.95)*1.15,(z+1.55)*.8)); alb=vec3(1.,.957,.886);
        if(z>3.4+.5*sin(y*3.)) alb=vec3(.165,.13,.4);
        if(X<.5&&y>1.6&&abs(mod(z+20.,1.6)-.8)<.30&&z>-5.5&&z<2.) alb=gold;
        if(z<-7.4&&y>1.5) alb=verm; if(y<lp+.42&&z<1.5) alb=verm;
        if(abs(y-1.1-.12*(z-2.)-.25*sin(z*.8))<.2&&z>.2&&X>1.6) alb=verm; if(abs(y-.45-.1*(z-2.)-.2*sin(z*.8))<.1&&z>.6&&X>1.6) alb=verm;
        if(r<1.42) alb=verm; if(r<1.02) alb=vec3(.11,.07,.22); }
      ${wash.replaceAll('DAWNPOS', '0.')}` }));
    const J = this.j = new THREE.Group(); J.position.set(0, -.4, 1.8); H.add(J); const J2 = new THREE.Group(); J2.position.set(0, .4, -1.8); J.add(J2); J2.add(mk(jaw()));
    const up = new Kit(), lo = new Kit();
    for (let i = 0; i < 9; i++) { const z = -7.6 + i * .95, big = i === 1 || i === 4, w = 1.5 - Math.max(0, -5.6 - z) * .48; up.add(tooth(big ? 2.1 : .95, big ? .32 : .22), IVORY, [w * .86, lip(z) + .25, z], [Math.PI, 0, .12], 1, true); if (i < 8) lo.add(tooth(i === 0 ? 1.8 : .85, i === 0 ? .28 : .2), IVORY, [w * .8, lip(z) - .35, z + .45], [0, 0, 0], 1, true); }
    H.add(mk(up.geometry())); J2.add(mk(lo.geometry()));
    // tongue
    const tk = new Kit(); tk.add(horn([[0, -.9, 1], [0, -.55, -2.5], [0, -.5, -5], [0, .3, -7.5]], .8), '#ff5a6e', [0, 0, 0], [0, 0, 0], [1, .5, 1]); this.tongue = mk(tk.geometry()); J2.add(this.tongue);
    // eyes
    const ek = new Kit(); ek.add(new THREE.SphereGeometry(.72, 20, 14), '#ffd84a', [2.05, 1.9, -1.4], [0, 0, 0], [1, .85, 1.1], true);
    this.eyes = new THREE.Mesh(ek.geometry(), gmat({ vcol: true, id: ID.GLOW, emi: .9, surface: 'vec3 d=(vec3(abs(vP.x),vP.yz)-vec3(2.05,1.9,-1.4)); lit=false; if(abs(d.z+.18)<.11+.1*smoothstep(.5,.0,abs(d.y))) {alb=vec3(.12,.02,.1);emi=0.;} else if(length(d.yz-vec2(.0,-.18))>.52) alb=vec3(1.,.42,.1);' })); H.add(this.eyes);
    // horns, ear fins
    const hk = new Kit();
    hk.add(horn([[1.4, 3.2, 1.6], [2.3, 5, 3.4], [2.6, 6.3, 6], [3.6, 7.8, 8], [3.3, 9.4, 9.6]], .62), GOLD, [0, 0, 0], [0, 0, 0], 1, true);
    hk.add(horn([[2.45, 5.6, 4.6], [3.6, 6.2, 5], [4.8, 7.4, 5.6]], .36), GOLD, [0, 0, 0], [0, 0, 0], 1, true);
    hk.add(horn([[3, 7, 7], [2.1, 8, 7.8], [1.6, 9.4, 8]], .28), GOLD, [0, 0, 0], [0, 0, 0], 1, true);
    H.add(mk(hk.geometry(), { id: ID.BRASS }));
    const r = rng(7), mane = new Kit();
    for (let i = 0; i < 74; i++) {
      const a = r() * TAU, k = .75 + r() * .5, R = 2.5, up = Math.sin(a), z = 2.2 + r() * 3;
      mane.add(blade((5.5 + 3.5 * Math.max(0, up)) * k, 1.5 * k), ['#10a3a0', '#0c6f8c', '#17c3b2', VERM, '#0c6f8c', '#10a3a0'][i % 6], [Math.cos(a) * R, up * R + .9, z], [-up * .5 - .1, Math.cos(a) * .55, a - Math.PI / 2, 'YXZ']);
    }
    this.mane = mk(mane.geometry(), { id: ID.BODY, side: THREE.DoubleSide, local: 'float k=max(0.,p.z-3.); float s=sin(p.z*.7-uT12*13.+p.x*.8); p.y+=s*k*.10; p.x+=cos(p.z*.6-uT12*11.+p.y)*k*.08;' }); H.add(this.mane);
    // whiskers
    const wm = gmat({ color: GOLD, id: ID.BRASS, side: THREE.DoubleSide }); this.wh = [new Ribbon(40, wm, scene, true), new Ribbon(40, wm, scene, true)];
    // body
    const n = RINGS * (SEG + 1); this.p = new Float32Array(n * 3); this.nn = new Float32Array(n * 3);
    const uv = [], I = []; for (let i = 0; i < RINGS; i++) for (let j = 0; j <= SEG; j++) { uv.push(j / SEG, i / (RINGS - 1)); if (i < RINGS - 1 && j < SEG) { const a = i * (SEG + 1) + j, b = a + SEG + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } }
    const bg = this.bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(this.nn, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(I);
    this.body = cast(new THREE.Mesh(bg, gmat({ id: ID.BODY, uniforms: uDawn, decl: 'uniform float uDawn;', surface: `
      float a=vUv.x, v=vUv.y*${LEN.toFixed(1)}; float side=abs(a-.5)*2.; // 0 = back, 1 = belly
      vec2 c=vec2(a*22.,v*.56); float row=floor(c.y); c.x+=mod(row,2.)*.5; vec2 f=vec2(fract(c.x)-.5,fract(c.y));
      float d=length(vec2(f.x,(f.y-.1)*.8)); float w=fwidth(c.y)+fwidth(c.x); float fade=smoothstep(.55,.12,w);
      vec3 deep=vec3(.13,.09,.36), mid=vec3(.23,.17,.58);
      alb=mix(mid,deep,smoothstep(.75,.15,side));
      alb=mix(alb,alb*(d>.5?.45:(f.y<.35?1.35:1.)),fade);
      float band=abs(fract(v/30.)-.5); if(band<.05&&side<.62) alb=vec3(.06,.64,.63); if(band<.018&&side<.62) alb=vec3(.95,.69,.2);
      if(side>.62){ float pl=fract(v*.26); alb=vec3(1.,.93,.80); if(pl<.14) alb=mix(alb,vec3(.86,.35,.22),max(fade,.35)); }
      else if(side>.575) alb=vec3(.9,.2,.12);
      ${wash.replaceAll('DAWNPOS', 'vUv.y')}` }))); scene.add(this.body);
    const fm = gmat({ id: ID.BODY, side: THREE.DoubleSide, uniforms: uDawn, decl: 'uniform float uDawn;', surface: `float k=fract(vUv.y*${((RINGS - 1) / 2).toFixed(1)}); alb=mix(vec3(.93,.22,.12),vec3(1.,.62,.16),vUv.x*vUv.x); if(abs(k-.5)<.06) alb*=.7; ${wash.replaceAll('DAWNPOS', 'vUv.y')}` });
    this.fin = new Ribbon(RINGS * 2, fm, scene, true); this.sf = [new Ribbon(RINGS, fm, scene, true), new Ribbon(RINGS, fm, scene, true)];
    this.sp = Array.from({ length: RINGS }, () => V3()); this.up = Array.from({ length: RINGS }, () => V3()); this.tan = Array.from({ length: RINGS }, () => V3());
    this.all = [H, this.body, this.fin.mesh, ...this.sf.map(s => s.mesh), ...this.wh.map(s => s.mesh)];
  }
  radius(t) { return 1.68 * (2.55 + 1.15 * step01(0, .12, t)) * (1 - Math.pow(t, 2.2)) + .06; }
  update(c) {
    const on = !!c.serp && c.serpVisible !== false; this.all.forEach(o => o.visible = on); if (!on) return;
    this.dawn.value = c.dawn ?? 0;
    const { u, t12 } = c, Q = c.serp, step = LEN / (RINGS - 1), S = this.sp;
    // walk back along the flown path at even arc length
    const du = c.serpStep || .012; let a = Q(u, V3()), b = V3(), k = 1, acc = 0, q = u; S[0].copy(a);
    for (let i = 0; i < 6000 && k < RINGS; i++) { q -= du; Q(q, b); let d = a.distanceTo(b); if (d < 1e-5) continue; while (acc + d >= step && k < RINGS) { const f = (step - acc) / d; a.lerp(b, f); S[k++].copy(a); d = a.distanceTo(b); acc = 0; } acc += d; a.copy(b); }
    while (k < RINGS) { S[k].copy(S[k - 1]).add(V3(0, 0, step)); k++; }
    const T = this.tan, U = this.up;
    for (let i = 0; i < RINGS; i++) T[i].subVectors(S[Math.max(0, i - 1)], S[Math.min(RINGS - 1, i + 1)]).normalize();
    const head = headPose(c), dir = head.dir;
    const u0 = (c.serpUp || V3(0, 1, 0)).clone(); U[0].copy(u0).addScaledVector(T[0], -u0.dot(T[0])).normalize();
    for (let i = 1; i < RINGS; i++) U[i].copy(U[i - 1]).addScaledVector(T[i], -U[i - 1].dot(T[i])).normalize();
    const R = V3(), N = V3();
    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1), r = this.radius(t); R.crossVectors(T[i], U[i]).normalize();
      for (let j = 0; j <= SEG; j++) { const g = (j / SEG - .5) * TAU, s = Math.sin(g), k = Math.cos(g), o = (i * (SEG + 1) + j) * 3; // j mid = back
        N.set(0, 0, 0).addScaledVector(R, s).addScaledVector(U[i], k); const rr = r * (1 + .1 * Math.max(0, k)), sx = .92;
        this.p[o] = S[i].x + (R.x * s * sx + U[i].x * k) * rr; this.p[o + 1] = S[i].y + (R.y * s * sx + U[i].y * k) * rr; this.p[o + 2] = S[i].z + (R.z * s * sx + U[i].z * k) * rr;
        this.nn[o] = N.x; this.nn[o + 1] = N.y; this.nn[o + 2] = N.z; }
    }
    this.bg.attributes.position.needsUpdate = this.bg.attributes.normal.needsUpdate = true;
    const at = (t, out, arr) => { const x = clamp(t) * (RINGS - 1), i = Math.min(RINGS - 2, x | 0); return out.lerpVectors(arr[i], arr[i + 1], x - i); };
    const p0 = V3(), u1 = V3(), t1 = V3(); let i = 0;
    this.fin.fill((t, P, W) => { at(t, p0, S); at(t, u1, U); at(t, t1, T); const r = this.radius(t), spike = (i++ & 1) ? 1 : .32, h = (2.6 * Math.sin(Math.pow(clamp(t * 1.02), .45) * Math.PI) + 1.2 * (1 - t)) * spike * 1.7; R.crossVectors(t1, u1); W.copy(u1).multiplyScalar(h * .5).addScaledVector(t1, -h * .35).addScaledVector(R, Math.sin(t * 60 - t12 * 9) * h * .12); P.copy(p0).addScaledVector(u1, r * .95).add(W); });
    this.sf.forEach((f, s) => { const sg = s ? -1 : 1; let i = 0; f.fill((t, P, W) => { at(t, p0, S); at(t, u1, U); at(t, t1, T); R.crossVectors(t1, u1); const env = Math.exp(-Math.pow((t - .13) / .055, 2)) * 12 + Math.exp(-Math.pow((t - .52) / .05, 2)) * 8 + 8 * step01(.9, .985, t), h = env * ((i++ & 1) ? 1 : .72) + .02; W.copy(R).multiplyScalar(sg * h * .5).addScaledVector(u1, Math.sin(t * 40 - t12 * 7) * h * .16 + h * .12).addScaledVector(t1, -h * .4); P.copy(p0).addScaledVector(R, sg * this.radius(t) * .85).add(W); }); });
    // head
    const X = V3(1, 0, 0).applyQuaternion(head.q), Y = V3(0, 1, 0).applyQuaternion(head.q);
    this.h.quaternion.copy(head.q); this.h.position.copy(head.p); this.h.scale.setScalar(HS);
    this.j.rotation.x = -(c.jaw ?? .25) * .76 - Math.max(0, wob(t12 * 5, 4)) * .04; this.tongue.rotation.x = wob(t12 * 3, 8) * .06; this.eyes.visible = !c.blink;
    this.h.updateMatrixWorld(true);
    this.wh.forEach((w, s) => { const sg = s ? -1 : 1, o = V3(sg * 1.5, .9, -7.2).applyMatrix4(this.h.matrixWorld), w0 = V3(); w.fill((t, P, W) => { const L = t * 29, a = t * 9 - t12 * 7 + s; P.copy(o).addScaledVector(X, sg * (6 * Math.sin(Math.min(1, t * 2.2) * 1.57) + Math.sin(a) * t * 1.3)).addScaledVector(Y, Math.cos(a * .9) * t * 1.8 + 1.2 * Math.sin(t * 3)).addScaledVector(dir, 2.2 * Math.sin(t * 3.14) * (1 - t) - L); W.copy(Y).multiplyScalar(.27 * (1 - t) + .03).addScaledVector(X, .1 * (1 - t)); }); });
  }
}
