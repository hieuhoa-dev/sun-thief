// The thief: a fox in a gull-winged racer, towing a stolen sun in a brass cage.
import * as THREE from 'three';
import { V3, TAU, clamp, lerp, wob } from './math.js';
import { gmat, ID } from './gbuffer.js';
import { Kit, wing, catmull, lathe, Ribbon, cast } from './build.js';
import { meshSDF, smin, smax, sphere, ell, cap } from './sdf.js';

const RED = '#e8371f', CREAM = '#fff0d6', DARK = '#33233f', BRASS = '#f0a92e', TEAL = '#14b7ad';

function foxGeometry() {
  const f = (x, y, z) => {
    const X = Math.abs(x);
    let d = ell(x, y, z, 0, 0, 0, .34, .32, .34);
    d = smin(d, ell(X, y, z, .19, -.1, -.1, .19, .15, .19), .12);           // cheek ruff
    d = smin(d, cap(x, y, z, 0, -.08, -.22, 0, -.13, -.52, .15, .065), .14); // muzzle
    d = Math.min(d, sphere(x, y, z, 0, -.085, -.575, .055));                   // nose
    let e = cap(X, y, z, .19, .2, .04, .31, .6, .1, .14, .02);               // ears
    e = smax(e, -cap(X, y, z, .2, .22, -.09, .31, .56, -.03, .085, .012), .03);
    d = smin(d, e, .06);
    d = smin(d, cap(X, y, z, .02, -.25, .1, 0, -.6, .14, .17, .2), .08);     // neck
    return d;
  };
  return meshSDF(f, [-.6, -.72, -.75], [.6, .75, .55], .021, (x, y, z) => {
    const X = Math.abs(x);
    if (z < -.535) return DARK;
    if (y < -.3) return TEAL;
    if (y > .46 + X * .1) return DARK;
    if (y > .2 && z < .07 && X > .13 && X < .33 && y > .27) return '#ffd9b0';
    if (z > -.1 + Math.max(0, y) * -.35 && y < .3 && !(X > .3 && y < -.02)) return '#7a4326';  // leather helmet
    if (y < -.06 - z * -.09 || (X > .24 && y < 0)) return CREAM;
    return '#ff8a2b';
  });
}

export class Hero {
  constructor(scene) {
    const g = this.g = new THREE.Group(); scene.add(g);
    const k = new Kit();
    const hull = lathe([[2.9, .02], [2.75, .16], [2, .33], [1, .52], [0, .66], [-1, .72], [-1.7, .74], [-2, .74]].map(([z, r]) => [z, r]).reverse(), 32);
    k.add(hull, RED, [0, 0, 0], [0, 0, 0], [.92, 1, 1]);
    k.add(lathe([[-2.52, .55], [-2.62, .66], [-2.5, .78], [-2.1, .82], [-1.75, .8], [-1.66, .74]], 32), (x, y, z) => z < -2.42 ? CREAM : '#ff5a2a', [0, 0, 0], [0, 0, 0], [.95, 1, 1]);
    k.add(new THREE.CircleGeometry(.62, 24), DARK, [0, 0, -2.45], [0, Math.PI, 0]);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; k.add(new THREE.CapsuleGeometry(.075, .3, 3, 8), '#8a7a86', [Math.cos(a) * .38, Math.sin(a) * .38, -2.45], [0, 0, a + Math.PI / 2]); }
    const W = catmull([[.3, -.18, -1.35, 2.05, .26], [1.05, -.62, -1.3, 1.95, .24], [2.3, -.3, -1.05, 1.6, .19], [3.5, .18, -.7, 1.1, .12], [3.95, .4, -.35, .5, .05]], 5);
    k.add(wing(W), RED, [0, 0, 0], [0, 0, 0], 1, true);
    k.add(wing(catmull([[.1, 0, 1.75, 1.05, .12], [.9, .12, 1.95, .8, .09], [1.45, .3, 2.3, .42, .05]], 4)), (x) => Math.abs(x) > 1.05 ? CREAM : RED, [0, .12, 0], [0, 0, .35], 1, true);
    k.add(wing(catmull([[.1, 0, 1.6, 1.3, .13], [.75, .15, 1.85, .95, .1], [1.35, .35, 2.2, .5, .05]], 4), 10, true), (x, y) => y > 1.1 ? CREAM : RED, [0, .1, 0]);
    k.add(lathe([[-.9, .26], [-1.05, .3], [-.8, .34], [.5, .3], [1.15, .2]], 16), '#5b4358', [1.05, -.86, 0], [0, 0, 0], 1, true); // underslung jets
    k.add(new THREE.TorusGeometry(.42, .075, 8, 24), '#7a4326', [0, .56, .12], [Math.PI / 2 - .12, 0, 0], [.95, 1.25, 1]); // cockpit rim
    k.add(new THREE.SphereGeometry(.42, 16, 10), DARK, [0, .42, .12], [0, 0, 0], [.92, .3, 1.2]);
    k.add(new THREE.SphereGeometry(.3, 14, 10), TEAL, [0, .62, .28], [0, 0, 0], [1.05, .8, .8]); // shoulders
    k.add(lathe([[.35, .3], [.9, .28], [1.7, .05]], 14), '#ff5a2a', [0, .42, 0], [-.06, 0, 0]); // headrest fairing
    const paint = `
      vec3 q=vP; float ax=abs(q.x);
      if(uColor.r>.5 && vC.r>.7 && vC.g<.3){
        if(ax<.9 && abs(q.y)<.9 && q.z<1.7 && q.z>-1.7 && ax>.35 && abs(q.y-.02-(q.z+1.)*.035)<.085) alb=vec3(1.,.94,.84);
        if(ax>1.2){ float r=length(vec2(ax-2.35,q.z+.42)); if(r<.52) alb=vec3(1.,.94,.84); if(r<.34) alb=vec3(1.,.72,.12); if(ax>3.25) alb=vec3(1.,.94,.84); }
        if(ax>1.1&&ax<3.2&&abs(q.z-.33+ (ax-1.1)*.1)<.022) alb*=.5;
        if(abs(fract(q.z*.8)-.5)<.018&&ax<.8) alb*=.72;
      }`;
    this.body = cast(new THREE.Mesh(k.geometry(), gmat({ vcol: true, id: ID.HERO, surface: paint }))); g.add(this.body);
    const ws = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 8, Math.PI * 1.08, Math.PI * .84, .5, .95), gmat({ color: '#bff3f0', id: ID.HERO, side: THREE.DoubleSide, emi: .12 })); ws.position.set(0, .5, -.22); ws.scale.set(.85, 1, .7); g.add(ws);
    // prop: smeared, animator-style blades
    this.prop = new THREE.Group(); this.prop.position.z = -2.62; g.add(this.prop);
    const pk = new Kit();
    for (let i = 0; i < 3; i++) { for (const [a, b, c] of [[.2, 1.18, '#4a3550'], [1.18, 1.42, '#ffc53a']]) pk.add(new THREE.RingGeometry(a, b, 10, 1, i / 3 * TAU, .5), c, [0, 0, 0], [0, Math.PI, 0]); }
    this.prop.add(new THREE.Mesh(pk.geometry(), gmat({ vcol: true, id: ID.HERO, side: THREE.DoubleSide })));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(.25, .55, 18).rotateX(-Math.PI / 2).translate(0, 0, -2.85), gmat({ color: CREAM, id: ID.HERO })));
    // pilot
    this.head = new THREE.Group(); this.head.position.set(0, 1.08, .16); this.head.scale.setScalar(1.08); g.add(this.head);
    this.head.add(cast(new THREE.Mesh(foxGeometry(), gmat({ vcol: true, id: ID.HERO }))));
    const gk = new Kit();
    gk.add(new THREE.TorusGeometry(.115, .034, 10, 22), BRASS, [.135, .085, -.315], [-.12, .3, 0], 1, true);
    gk.add(new THREE.CapsuleGeometry(.025, .05, 3, 6), BRASS, [0, .1, -.355], [0, 0, Math.PI / 2]);
    gk.add(new THREE.TorusGeometry(.345, .03, 6, 30), DARK, [0, .07, 0], [Math.PI / 2 + .05, 0, 0], [1, 1.02, 1.5]);
    this.head.add(new THREE.Mesh(gk.geometry(), gmat({ vcol: true, id: ID.HERO })));
    const gl = new Kit(); gl.add(new THREE.SphereGeometry(.115, 16, 10), '#0e5f6e', [.135, .085, -.3], [-.12, .3, 0], [1, 1, .55], true);
    this.head.add(new THREE.Mesh(gl.geometry(), gmat({ vcol: true, id: ID.HERO, surface: 'vec2 e=vec2(abs(vP.x)-.135,vP.y-.085); if(length(e-vec2(-.03,.035))<.034||length(e-vec2(.035,-.04))<.014) {alb=vec3(1.);emi=.5;} else if(e.y<-.01+e.x*.4) alb=vec3(.1,.62,.66);' })));
    // jets
    this.fl = [1, -1].map(s => { const m = new THREE.Mesh(new THREE.ConeGeometry(.24, 1, 12, 1).rotateX(Math.PI / 2).translate(0, 0, .5), gmat({ color: '#ff9a26', id: ID.GLOW, emi: 1 })); m.position.set(s * 1.05, -.86, 1.1); g.add(m); return m; });
    // scarf, wing-tip trails, tow line
    const sm = gmat({ color: TEAL, id: ID.HERO, side: THREE.DoubleSide, surface: 'if(vUv.y>.82) alb=fract(vUv.y*28.)<.5?vec3(1.,.94,.84):alb;' });
    this.scarf = [new Ribbon(26, sm, scene, true), new Ribbon(22, sm, scene, true)];
    const tm = gmat({ color: '#ffffff', id: ID.WIND, emi: .25, side: THREE.DoubleSide, surface: 'lit=false; L=1.;'.replace('L=1.;', '') });
    this.trails = [new Ribbon(70, tm, scene), new Ribbon(70, tm, scene)];
    this.line = new Ribbon(24, gmat({ color: DARK, id: ID.BRASS, side: THREE.DoubleSide }), scene);
    // the sun
    const o = this.orb = new THREE.Group(); scene.add(o);
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(.62, 4), gmat({ color: '#fff3b0', id: ID.GLOW, emi: 1, surface: 'lit=false;' })); o.add(this.core);
    const cage = new Kit(); for (let i = 0; i < 3; i++) cage.add(new THREE.TorusGeometry(.92, .036, 6, 36), BRASS, [0, 0, 0], [0, i * Math.PI / 3, 0]);
    cage.add(new THREE.TorusGeometry(.93, .055, 6, 36), BRASS, [0, 0, 0], [Math.PI / 2, 0, 0]); cage.add(new THREE.ConeGeometry(.2, .35, 10), BRASS, [0, 1.05, 0]); cage.add(new THREE.ConeGeometry(.2, .35, 10), BRASS, [0, -1.05, 0], [Math.PI, 0, 0]);
    this.cage = cast(new THREE.Mesh(cage.geometry(), gmat({ vcol: true, id: ID.BRASS }))); o.add(this.cage);
    const S = [], n = 16; for (let i = 0; i < n; i++) { const a = i / n * TAU, w = i % 2 ? .1 : .16, r = i % 2 ? 1.75 : 2.5; S.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a - w) * 1.08, Math.sin(a - w) * 1.08, 0, Math.cos(a + w) * 1.08, Math.sin(a + w) * 1.08, 0); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(S, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(S.map((_, i) => i % 3 === 2 ? 1 : 0), 3));
    this.rays = new THREE.Mesh(sg, gmat({ color: '#ffc21f', id: ID.GLOW, emi: .9, side: THREE.DoubleSide, surface: 'lit=false;' })); scene.add(this.rays);
  }
  // c: evaluated shot context (see shots.js)
  update(c, cam) {
    const { u, t12, T } = c, F = c.frame(u), g = this.g;
    g.position.copy(F.p); g.quaternion.copy(F.q); g.scale.setScalar(1);
    g.rotateZ(wob(t12 * 3, 5) * .05); g.rotateX(wob(t12 * 2.6, 6) * .025);
    this.prop.rotation.z = t12 * 41;
    const boost = c.boost ?? 1;
    this.fl.forEach((m, i) => { const s = (1.5 + wob(t12 * 9, i + 1) * .7) * boost; m.scale.set(.9 + boost * .1, .9 + boost * .1, Math.max(.05, s)); m.visible = boost > .02; });
    const L = c.look || [0, 0]; this.head.rotation.set(L[1] + wob(t12 * 2, 9) * .06, L[0], wob(t12 * 1.7, 3) * .08, 'YXZ');
    g.updateMatrixWorld(true);
    const R = V3(1, 0, 0).applyQuaternion(g.quaternion), U = V3(0, 1, 0).applyQuaternion(g.quaternion), B = V3(0, 0, 1).applyQuaternion(g.quaternion);
    const wind = c.wind ?? 1;
    this.scarf.forEach((s, j) => { const len = j ? 2.6 : 3.6; s.fill((t, P, W) => {
      const a = t * 7.5 - t12 * 15 + j * 2, w = t * t * .55 + t * .12;
      P.copy(g.position).addScaledVector(U, .72 + t * (.5 + j * .35) + Math.sin(a) * w * .8 + (1 - wind) * t * 1.6).addScaledVector(R, (j ? .22 : -.12) + Math.cos(a * .8) * w * .7).addScaledVector(B, .42 + t * len * (.35 + .65 * wind));
      W.copy(U).multiplyScalar(.17 * (1 - .25 * t)).addScaledVector(R, Math.sin(a * .7) * .14);
    }); });
    this.trails.forEach((r, j) => { const s = j ? -1 : 1, dur = c.trail ?? .9, X = V3(); r.mesh.visible = dur > 0; if (dur > 0) r.fill((t, P, W) => {
      const f = c.frame(u - t * t * dur); X.set(s * 3.95, .4, .1).applyQuaternion(f.q); P.copy(f.p).add(X); W.set(s, .25, 0).applyQuaternion(f.q).multiplyScalar(.085 * (1 - t) * (1 + .35 * wob(t * 30 - t12 * 7, j)) + .004);
    }); });
    // sun follows the plane's wake, swinging
    const o = this.orb;
    if (c.orbPos) o.position.copy(c.orbPos); else { const f = c.frame(u - .115); const sw = 1 - .35 * wind; o.position.copy(f.p).add(V3(wob(u * 1.4, 21) * 1.3, -.7 + wob(u * 1.7, 22) * .9, 0).applyQuaternion(f.q)).addScaledVector(B, (1 - wind) * 6 * sw); }
    const os = (c.orbScale ?? 1) * 1.3; o.scale.setScalar(os); o.rotation.set(t12 * 1.1, t12 * 1.9, .3); this.cage.visible = !c.uncaged; this.core.scale.setScalar(1 + wob(t12 * 6, 2) * .05);
    this.rays.position.copy(o.position); this.rays.quaternion.copy(cam.quaternion); this.rays.rotateZ(t12 * .9); this.rays.scale.setScalar(os * (1 + .12 * Math.sin(t12 * 19)));
    const tail = V3(0, .1, 2.8).applyMatrix4(g.matrixWorld); this.line.mesh.visible = !c.uncaged;
    const tc = V3().subVectors(cam.position, tail).normalize(), dir = V3().subVectors(o.position, tail), wv = V3().crossVectors(dir, tc).normalize().multiplyScalar(.035);
    this.line.fill((t, P, W) => { P.lerpVectors(tail, o.position, t); P.y -= Math.sin(t * Math.PI) * .25; P.addScaledVector(wv, Math.sin(t * 9 - t12 * 20) * 3 * Math.sin(t * Math.PI)); W.copy(wv); });
    const vis = c.heroVisible !== false; g.visible = vis; this.scarf.forEach(s => s.mesh.visible = vis); if (!vis) { this.trails.forEach(s => s.mesh.visible = false); this.line.mesh.visible = false; }
    o.visible = this.rays.visible = os > .01;
  }
}
