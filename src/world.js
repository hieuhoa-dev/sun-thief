// Everything that whips past: sky, cloud sea, cumulus, stone needles, star-rings, birds, debris.
import * as THREE from 'three';
import { V3, TAU, clamp, lerp, rng, noise3, fbm3, step01 } from './math.js';
import { gmat, ID, G } from './gbuffer.js';
import { Kit, cast } from './build.js';
import { cloudGeometry } from './sdf.js';

let SEA; // CPU copy, so cameras can skim without diving in
export const seaHeight = (x, z, amp = 1) => { const f = (u, v) => { u = (u - Math.floor(u)) * 512; v = (v - Math.floor(v)) * 512; const i = u | 0, j = v | 0, a = u - i, b = v - j, g = (p, q) => SEA[(q & 511) * 512 + (p & 511)]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; }; return (f(x / 520, z / 520) * 30 + f(z / 170 + .37, x / 170 + .37) * 7 - 20) * amp; };
const DUM = new THREE.Object3D();
function place(im, i, p, s, ry = 0, rx = 0, rz = 0) { DUM.position.copy(p); DUM.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); DUM.rotation.set(rx, ry, rz); DUM.updateMatrix(); im.setMatrixAt(i, DUM.matrix); }

function seaTexture(N = 512) { // tileable field of domes: cauliflower cloud-tops seen from above
  const h = new Float32Array(N * N), r = rng(11);
  const layer = (count, R0, R1, amp, sit) => { for (let q = 0; q < count; q++) {
    const cx = r() * N, cy = r() * N, R = (R0 + (R1 - R0) * r()) * N, base = sit ? h[(cy | 0) * N + (cx | 0)] : 0, a = amp * (.75 + .5 * r());
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) { const d = Math.hypot(x - cx, y - cy) / R; if (d >= 1) continue; const k = ((y + N) % N) * N + (x + N) % N, v = base + a * ((1 - d * d) - (sit ? .35 : 0)); if (v > h[k]) h[k] = v; }
  } };
  layer(110, .08, .16, 1, false); layer(900, .025, .05, .26, true); layer(3600, .010, .019, .09, true);
  const mx = h.reduce((a, b) => Math.max(a, b), 0); for (let i = 0; i < h.length; i++) h[i] /= mx; SEA = h;
  const d = new Uint16Array(N * N); for (let i = 0; i < h.length; i++) d[i] = THREE.DataUtils.toHalfFloat(h[i]);
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

function needle(seed) { // karst pillar
  const nr = 40, ny = 90, P = [], C = [], I = [], c = new THREE.Color();
  const lean = [noise3(seed, 1, 1) * .16, noise3(seed, 2, 2) * .16];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nr; i++) {
    const t = j / ny, a = (i % nr) / nr * TAU, ca = Math.cos(a), sa = Math.sin(a), y = t * 2 - 1;
    let r = .15 + .06 * noise3(seed * 3, y * 2.2, 0) + .035 * (1 - t);
    const v = Math.abs(noise3(ca * 2.4 + seed * 9, y * 1.1, sa * 2.4)); r *= 1 - .42 * Math.pow(1 - v, 5);     // vertical clefts
    const ledge = (y * 9 + noise3(ca + seed, y * 3, sa) * 1.4) % 1; r *= 1 + .1 * Math.abs(ledge) ** 3;                        // strata
    r += .035 * fbm3(ca * 3 + seed, y * 7, sa * 3 + 4, 3); r *= t > .97 ? Math.sqrt(Math.max(0, (1 - t) / .03)) : 1;
    P.push(ca * r + lean[0] * y * y, y, sa * r + lean[1] * y * y);
    c.set('#c98a72').lerp(new THREE.Color(((y * 9 | 0) & 1) ? '#a8607a' : '#eab68c'), .5 + .5 * noise3(ca * 2, y * 14, sa * 2 + seed)); if (t > .955) c.set('#3f8f6b'); C.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nr; i++) { const a = j * (nr + 1) + i, b = a + nr + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return [g, V3(lean[0], 1, lean[1])];
}
function shrine() {
  const k = new Kit(); const roof = (y, s) => { const g = new THREE.ConeGeometry(s, s * .62, 4, 6, false, Math.PI / 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = 1 - (p.getY(i) / (s * .62) + .5), q = t * t; p.setX(i, p.getX(i) * (.35 + .75 * q) / Math.max(t, .01) * t); p.setZ(i, p.getZ(i) * (.35 + .75 * q)); } g.computeVertexNormals(); k.add(g, '#1f8f94', [0, y, 0]); };
  for (let i = 0; i < 3; i++) { const s = 1 - i * .24, y = i * 1.25; k.add(new THREE.BoxGeometry(1.35 * s, .8, 1.35 * s), '#d8402c', [0, y + .4, 0]); for (let q = 0; q < 4; q++) k.add(new THREE.PlaneGeometry(.5 * s, .45), '#ffd36b', [Math.sin(q * 1.5708) * .69 * s, y + .4, Math.cos(q * 1.5708) * .69 * s], [0, q * 1.5708, 0]); roof(y + 1.08, 1.5 * s); }
  k.add(new THREE.ConeGeometry(.07, 1.2, 6), '#f2b134', [0, 4.1, 0]); return k.geometry();
}
function starRing() {
  const k = new Kit(), gold = '#f2b134'; k.add(new THREE.TorusGeometry(1, .009, 8, 128), gold); k.add(new THREE.TorusGeometry(.93, .006, 6, 128), gold); k.add(new THREE.TorusGeometry(1.06, .005, 6, 128), gold);
  for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, l = i % 6 ? .035 : .075; k.add(new THREE.BoxGeometry(l, .006, .014), gold, [Math.cos(a) * (.965 - (i % 6 ? 0 : .012)), Math.sin(a) * (.965 - (i % 6 ? 0 : .012)), 0], [0, 0, a]); }
  [[.4, .05, '#e5553f'], [2.3, .034, '#37c0b7'], [4.4, .064, '#fff0d6']].forEach(([a, r, c]) => k.add(new THREE.SphereGeometry(r, 18, 12), c, [Math.cos(a), Math.sin(a), 0])); return k.geometry();
}
function birdGeometry() { // folded-paper swallow, wings along x
  const P = [0, 0, -1.1, .22, .05, .1, 0, .16, .1, 0, 0, -1.1, 0, .16, .1, -.22, .05, .1, 0, 0, -1.1, 0, -.14, .2, .22, .05, .1, 0, 0, -1.1, -.22, .05, .1, 0, -.14, .2,
    .22, .05, .1, .3, 0, 1.2, 0, .16, .1, -.22, .05, .1, 0, .16, .1, -.3, 0, 1.2,
    .1, .06, -.55, .15, .06, .35, 1.0, .1, -.35, 1.0, .1, -.35, .15, .06, .35, 1.9, .06, .5, -.1, .06, -.55, -1.0, .1, -.35, -.15, .06, .35, -1.0, .1, -.35, -1.9, .06, .5, -.15, .06, .35];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}

export class World {
  constructor(scene) {
    this.scene = scene; const add = o => { scene.add(o); return o; };
    // --- sky: palette-driven, drawn on a dome round the camera
    this.pal = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSunR: { value: .1 }, uSunP: { value: V3(0, 0, -1) }, uStreak: { value: 1 }, uSunEmi: { value: .85 } };
    this.sky = add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), gmat({ side: THREE.BackSide, id: ID.SKY, depthWrite: false, depthTest: false, uniforms: this.pal,
      world: 'w=vec4(cameraPosition+position,1.);', decl: 'uniform vec3 uTop,uMid,uHor,uSunC,uSunP; uniform float uSunR,uStreak,uSunEmi;', surface: `
      lit=false; z=6000.; vec3 d=normalize(vP); float h=d.y; float az=atan(d.x,-d.z);
      float st=fbm(vec2(d.x*4.+d.z*3.+h*4.,h*26.+d.z))-.5; float hh=h+st*.10*uStreak;
      alb=mix(uHor,uMid,smoothstep(-.02,.24,hh)); alb=mix(alb,uTop,smoothstep(.18,.75,hh)); alb=mix(alb,uHor*1.02,smoothstep(.0,-.25,hh));
      float cir=smoothstep(.60,.63,fbm(vec2(d.x*2.6+d.z*1.4+3.,h*17.-d.x*.9+d.z*2.)))*smoothstep(.03,.12,h)*smoothstep(.7,.3,h)*uStreak; alb=mix(alb,mix(uHor,uSunC,.45),cir*.7);
      float a=acos(clamp(dot(d,normalize(uSunP)),-1.,1.)); 
      if(a<uSunR){ alb=mix(uSunC,vec3(1.,.985,.86),floor(smoothstep(uSunR,0.,a)*4.+.6)/4.); emi=uSunEmi; } else { float ring=exp(-(a-uSunR)*5.); alb=mix(alb,uSunC,floor(ring*4.+.35)/4.*.55*step(.001,uSunR)); }` })));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    // --- cloud sea
    const tex = seaTexture(), n = 260, P = [], I = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const f = v => { v = v / n * 2 - 1; return Math.sign(v) * Math.pow(Math.abs(v), 2.1) * 2600; }; P.push(f(i), 0, f(j)); if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); sg.setIndex(I);
    this.seaU = { uSea: { value: tex }, uAmp: { value: 1 }, uCol: { value: new THREE.Color('#fff4ea') } };
    const H = `uniform sampler2D uSea; uniform float uAmp; float seaH(vec2 p,float lod){ float a=textureLod(uSea,p/520.,lod).r, b=textureLod(uSea,p.yx/170.+.37,lod+1.6).r; return (a*30.+b*7.-20.)*uAmp; }`;
    this.sea = add(new THREE.Mesh(sg, gmat({ id: ID.CLOUD, uniforms: this.seaU, side: THREE.DoubleSide, vdecl: H, decl: H + 'uniform vec3 uCol;', world: 'w.y+=seaH(w.xz,0.);', surface: `
      float e=max(1.1,z*.014); float lod=clamp(log2(e)+1.2,0.,6.); float h0=seaH(vW.xz,lod); float dx=seaH(vW.xz+vec2(e,0.),lod)-h0, dz=seaH(vW.xz+vec2(0.,e),lod)-h0; vec3 nn=normalize(vec3(-dx*1.9,e,-dz*1.9)); N=nn; alb=uCol; Lmul=.9;` }))); this.sea.frustumCulled = false;
    // --- clouds
    const r = rng(5), shapes = [[1.5, .5, 1], [1, 1.25, 1], [1.8, .35, 1.1], [.9, 1.7, .9], [1.2, .8, 1.2]];
    this.cg = shapes.map(([w, h, d], i) => ({ hi: cloudGeometry(rng(100 + i * 7), { w, h, d, res: 54 }), lo: cloudGeometry(rng(100 + i * 7), { w, h, d, res: 28 }) }));
    this.cloudU = { uCol: { value: new THREE.Color('#fff4ea') } };
    const cm = gmat({ id: ID.CLOUD, uniforms: this.cloudU, decl: 'uniform vec3 uCol;', surface: 'alb=uCol;' });
    const field = (list) => { const g = new THREE.Group(); shapes.forEach((_, v) => ['hi', 'lo'].forEach(l => { const L = list.filter(c => c.v === v && (c.near ? 'hi' : 'lo') === l); if (!L.length) return; const im = new THREE.InstancedMesh(this.cg[v][l], cm, L.length); L.forEach((c, i) => place(im, i, c.p, c.s, c.r, c.rx || 0, c.rz || 0)); im.frustumCulled = false; g.add(im); })); g.visible = false; return add(g); };
    let L = []; // open sky corridor along -z
    for (let i = 0; i < 230; i++) { const near = i < 110, side = r() < .5 ? -1 : 1, x = near ? side * (26 + r() * 95) : side * (150 + Math.pow(r(), 1.3) * 900), s = near ? 9 + r() * 24 : 50 + r() * 120; L.push({ v: r() * 5 | 0, near, p: V3(x, near ? -22 + r() * 62 : -30 + r() * 60, 260 - r() * 1700), s, r: r() * TAU }); }
    this.field = add(new THREE.Group()); this.sides = [-1, 1].map(s => { const g = field(L.filter(c => c.p.x * s > 0)); g.visible = true; this.field.add(g); return g; });
    L = []; for (let i = 0; i < 210; i++) { const near = i < 130, a = r() * TAU, R = near ? 82 + r() * 70 : 190 + r() * 560, s = near ? 12 + r() * 26 : 50 + r() * 110; L.push({ v: r() * 5 | 0, near, p: V3(Math.cos(a) * R, -160 + r() * 760, Math.sin(a) * R), s, r: r() * TAU }); }
    this.tower = field(L); // vertical shaft for the climb
    L = []; for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + r() * .2, R = 10 + r() * 34, y = r() * 58 - 26; L.push({ v: [1, 3, 4][r() * 3 | 0], near: true, p: V3(Math.cos(a) * R * 1.9, y - 14 + (1 - R / 44) * 14, Math.sin(a) * 12), s: 15 + r() * 13, r: r() * TAU }); }
    this.wall = field(L); // the bank the serpent detonates out of
    L = []; for (let i = 0; i < 150; i++) { const near = i < 80, side = r() < .5 ? -1 : 1, x = near ? side * (62 + r() * 90) : side * (190 + r() * 700), s = near ? 12 + r() * 26 : 60 + r() * 120; L.push({ v: r() * 5 | 0, near, p: V3(x, (r() < .5 ? -1 : 1) * (38 + r() * 60), 260 - r() * 1500), s, r: r() * TAU, rx: r() < .5 ? Math.PI : 0 }); }
    this.under = field(L);
    // --- needles
    const nv = [1, 2, 3, 4].map(needle), bush = cloudGeometry(rng(100), { w: 1.5, h: .5, d: 1, res: 15 }), pil = [], rr = rng(77);
    for (let i = 0; i < 150; i++) { const near = i < 74, s = near ? 60 + rr() * 55 : 80 + rr() * 90, z = 200 - rr() * 1500; let x = (rr() < .5 ? -1 : 1) * (near ? 20 + rr() * 100 : 130 + rr() * 520); pil.push({ v: i % 4, p: V3(x, -40 + rr() * 26, z), s, w: s * (.8 + rr() * .5), r: rr() * TAU }); }
    this.pilG = add(new THREE.Group()); const rm = gmat({ id: ID.ROCK, vcol: true }), lm = gmat({ id: ID.LEAF, vcol: true, color: '#ffffff', surface: 'alb=mix(vec3(.10,.42,.40),vec3(.30,.62,.42),smoothstep(-.2,.6,N.y));' }), leaves = [], homes = [];
    nv.forEach(([g, top], v) => { const L = pil.filter(p => p.v === v), im = new THREE.InstancedMesh(g, rm, L.length); L.forEach((p, i) => { place(im, i, p.p, [p.w, p.s, p.w], p.r); const c = Math.cos(p.r), s = Math.sin(p.r), t = V3(p.p.x + (top.x * c + top.z * s) * p.w, p.p.y + p.s, p.p.z + (-top.x * s + top.z * c) * p.w); for (let b = 0; b < 5; b++) leaves.push([t.clone().add(V3((rr() - .5) * p.w * .24, -p.s * .015 - b * p.s * .012, (rr() - .5) * p.w * .24)), p.w * (.07 + rr() * .07)]); if (i % 3 === 0) homes.push([t.clone().add(V3(0, p.s * .015, 0)), p.w * .032, rr() * 6]); }); im.frustumCulled = false; im.layers.enable(1); this.pilG.add(im); });
    const li = new THREE.InstancedMesh(bush, lm, leaves.length); leaves.forEach(([p, s], i) => place(li, i, p, s, i)); li.frustumCulled = false; li.layers.enable(1);
    const hi = new THREE.InstancedMesh(shrine(), gmat({ id: ID.ROCK, vcol: true, surface: 'if(vC.r>.95&&vC.g>.8) emi=.8;' }), homes.length); homes.forEach(([p, s, q], i) => place(hi, i, p, s, q)); hi.frustumCulled = false; hi.layers.enable(1); this.pilG.add(li, hi);
    // hand-placed gate for the knife-edge gag: hero slips the gap, serpent does not
    this.gate = add(new THREE.Group()); [[-13, 1], [13, 0]].forEach(([x, v]) => { const m = cast(new THREE.Mesh(nv[v][0], rm)); m.position.set(x, -20, 0); m.scale.set(62, 90, 62); m.rotation.y = v * 2; this.gate.add(m); });
    // --- star-rings
    this.rings = add(new THREE.InstancedMesh(starRing(), gmat({ id: ID.BRASS, vcol: true }), 24)); this.rings.frustumCulled = false;
    // --- birds
    this.NB = 900; const bg = birdGeometry(), ph = new Float32Array(this.NB); for (let i = 0; i < this.NB; i++) ph[i] = r() * TAU; bg.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
    this.birdU = { uBird: { value: new THREE.Color('#fff8ec') } };
    this.birds = add(new THREE.InstancedMesh(bg, gmat({ id: ID.BIRD, emi: .55, side: THREE.DoubleSide, uniforms: this.birdU, decl: 'uniform vec3 uBird;', vdecl: 'attribute float aPh;', local: 'float fl=sin(uT12*17.+aPh)*.75+.25; float ax=abs(p.x); p.y+=fl*max(0.,ax-.1)*.75; p.x*=1.-.18*abs(fl); n=normalize(vec3(-sign(p.x)*fl*.6*step(.25,ax),1.,.1));', surface: 'alb=uBird*vC;' }), this.NB)); this.birds.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.NB * 3).fill(1), 3); this.birds.frustumCulled = false;
    // --- puffs, debris, wind
    this.NP = 520; this.puffU = { uCol: { value: new THREE.Color('#ffffff') } };
    const pg = cloudGeometry(rng(41), { w: .5, h: .75, d: .5, res: 24, buds: 4, flat: false }); pg.computeBoundingSphere(); pg.translate(...pg.boundingSphere.center.clone().negate().toArray()); pg.scale(...Array(3).fill(1.12 / pg.boundingSphere.radius));
    this.puffs = add(new THREE.InstancedMesh(pg, gmat({ id: ID.CLOUD, uniforms: this.puffU, decl: 'uniform vec3 uCol;', surface: 'alb=uCol*vC;' }), this.NP)); this.puffs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.NP * 3).fill(1), 3); this.puffs.frustumCulled = false;
    const rg = new THREE.IcosahedronGeometry(1, 1), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const k = .75 + .4 * noise3(rp.getX(i) * 2, rp.getY(i) * 2, rp.getZ(i) * 2 + 9); rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k, rp.getZ(i) * k); } rg.computeVertexNormals();
    this.rocks = add(new THREE.InstancedMesh(rg, gmat({ id: ID.ROCK, color: '#c98a72' }), 260)); this.rocks.frustumCulled = false; this.rocks.layers.enable(1);
    this.wind = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1).rotateX(Math.PI / 2), gmat({ id: ID.WIND, color: '#ffffff', emi: .2, surface: 'lit=false;' }), 90)); this.wind.frustumCulled = false;
  }
  update(c, cam) {
    const { u, t12, set = {} } = c, p = c.pal, P = this.pal, M = new THREE.Matrix4(), H = c.frame(u);
    P.uTop.value.set(p.top); P.uMid.value.set(p.mid); P.uHor.value.set(p.hor); P.uSunC.value.set(p.sun); P.uSunR.value = c.sunR ?? p.sunR; P.uSunP.value.copy(c.sunP || p.sunP); P.uStreak.value = p.streak ?? 1; P.uSunEmi.value = p.sunEmi ?? .8;
    this.seaU.uCol.value.set(p.sea || p.cloud); this.cloudU.uCol.value.set(p.cloud); this.puffU.uCol.value.set(p.cloud);
    this.sea.visible = set.sea !== undefined; if (this.sea.visible) { this.sea.position.set(cam.position.x, set.sea, cam.position.z); this.seaU.uAmp.value = set.seaAmp ?? 1; }
    for (const k of ['field', 'tower', 'wall', 'under']) { this[k].visible = !!set[k]; if (set[k]) { const o = set[k] === true ? [0, 0, 0] : set[k]; this[k].position.set(...o); } }
    this.sides[1].visible = !set.leftOnly; this.pilG.visible = !!set.needles; if (set.needles) this.pilG.position.set(...(set.needles === true ? [0, 0, 0] : set.needles));
    this.gate.visible = !!set.gate; if (set.gate) { this.gate.position.set(...set.gate); this.gate.children.forEach((m, i) => { m.visible = !(c.smash > 0 && i === 0); }); }
    this.rings.visible = !!set.rings; if (set.rings) { for (let i = 0; i < 24; i++) { const g = i / 3 | 0, k = i % 3, s = [36, 50, 68][k]; const q = c.path(set.rings.u0 + g * set.rings.du); place(this.rings, i, q, s, (k ? wobble(k, u) : 0), k ? wobble(k + 3, u) : 0, u * (k % 2 ? .5 : -.4) + g); } this.rings.instanceMatrix.needsUpdate = true; }
    // birds
    const N = c.birds?.n || 0; this.birds.count = N; this.birds.visible = N > 0;
    if (N) { const pos = V3(), nx = V3(), up = V3(0, 1, 0), q = new THREE.Quaternion(), s = V3(), col = new THREE.Color(), m = new THREE.Matrix4(); for (let i = 0; i < N; i++) { const sc = c.birds.f(i, u, pos, col.set(1, 1, 1)), k = c.birds.f(i, u + .03, nx, null); if (sc <= 0 || k <= 0) { M.makeScale(0, 0, 0); } else { m.lookAt(pos, nx, up); q.setFromRotationMatrix(m); M.compose(pos, q, s.setScalar(sc)); } this.birds.setMatrixAt(i, M); this.birds.instanceColor.setXYZ(i, col.r, col.g, col.b); } this.birds.instanceMatrix.needsUpdate = this.birds.instanceColor.needsUpdate = true; }
    // puffs: engine smoke + bursts, all stateless
    let n = 0; const pv = V3(), col = this.puffs.instanceColor; const put = (x, y, z, s, r = 1, g = 1, b = 1) => { if (n < this.NP && s > .01) { DUM.rotation.set(n * 1.7, n * 2.3, n); DUM.position.set(x, y, z); DUM.scale.set(s, s, s); DUM.updateMatrix(); M.copy(DUM.matrix); this.puffs.setMatrixAt(n, M); col.setXYZ(n++, r, g, b); } };
    const sm = c.smoke ?? 1; if (sm > 0) for (let i = 0; i < 130; i++) { const born = (Math.floor(u * 96) - i) / 96, age = u - born; if (age < .06) continue; const f = c.frame(born), h = Math.floor(u * 96) - i, sd = h % 2 ? 1 : -1, j = k => Math.sin(h * 12.9898 + k * 78.2) * .5; pv.set(sd * 1.05 + j(1) * age * 2.4, -.86 + j(2) * age * 2.4 + age * .8, 1.6).applyQuaternion(f.q).add(f.p); const k = clamp(age / (1.3 * Math.max(sm, .4))); put(pv.x, pv.y, pv.z, (.3 + 1.35 * Math.sqrt(k)) * (1 - k * k) * (.45 + .95 * (j(3) + .5)) * step01(.08, .32, age) * Math.max(1, sm * 1.3), 1, .96, .92); }
    for (const b of c.bursts || []) { const a = u - b.u; if (a < 0 || a > b.life) continue; const r = rng(b.seed || 3); for (let i = 0; i < b.n; i++) { const th = r() * TAU, y = r() * 2 - 1, q = Math.sqrt(1 - y * y), k = a / b.life, e = 1 - Math.pow(1 - k, 3), R = b.r * (.35 + r() * .65) * e, sz = b.size * (.4 + r() * .9) * Math.sin(Math.min(1, k * 5) * 1.57) * (1 - k * k); const S = b.squash || [1, 1, 1]; put(b.p.x + Math.cos(th) * q * R * S[0] + (b.v ? b.v.x * a : 0), b.p.y + y * R * S[1] + (b.v ? b.v.y * a : 0), b.p.z + Math.sin(th) * q * R * S[2] + (b.v ? b.v.z * a : 0), sz < b.size * .16 ? 0 : sz, ...(b.col || [1, 1, 1])); } }
    this.puffs.count = n; this.puffs.instanceMatrix.needsUpdate = col.needsUpdate = true;
    // debris
    const D = c.debris; this.rocks.visible = !!D && u > D.u; if (this.rocks.visible) { const a = u - D.u, r = rng(9); for (let i = 0; i < 260; i++) { const y = r() * 2 - 1, th = r() * TAU, s = Math.pow(r(), 3) * 5.2 + .35, vx = Math.cos(th) * (8 + r() * 34), vz = -r() * 88 + 8, vy = r() * 30 - 4; pv.set(D.p.x + Math.cos(th) * 7 * r() + vx * a, D.p.y + y * 38 + vy * a - 22 * a * a, D.p.z + Math.sin(th) * 7 * r() + vz * a); place(this.rocks, i, pv, s, a * (r() * 9 - 4), a * (r() * 9 - 4)); } this.rocks.instanceMatrix.needsUpdate = true; }
    // wind lines wrap in a box about the camera, aligned with travel
    const W = c.windLines ?? 0; this.wind.visible = W > 0; if (W > 0) { const dir = H.v.clone(), sp = dir.length(); dir.normalize(); const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, -1), dir), iq = q.clone().invert(), o = cam.position.clone().applyQuaternion(iq), r = rng(31), wrap = (v, c, s) => c + (((v - c) % s) + s * 1.5) % s - s / 2; const s = V3(); for (let i = 0; i < 90; i++) { pv.set(wrap(r() * 90, o.x, 90), wrap(r() * 60, o.y, 60), wrap(r() * 220 + u * sp * -.35, o.z, 220)); const off = Math.hypot(pv.x - o.x, pv.y - o.y), th = off < 9 ? 0 : .022 + r() * .05; pv.applyQuaternion(q); M.compose(pv, q, s.set(th, th, (5 + r() * 22) * W)); this.wind.setMatrixAt(i, M); } this.wind.instanceMatrix.needsUpdate = true; }
  }
}
const wobble = (k, u) => Math.sin(k * 2.1) * .9 + u * (.25 + k * .06) * (k % 2 ? 1 : -1);
