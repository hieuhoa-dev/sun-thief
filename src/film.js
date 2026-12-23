// Turns a time into a picture.
import * as THREE from 'three';
import { V3, wob, clamp, lerp } from './math.js';
import { G, Plates } from './gbuffer.js';
import { Print, STYLE } from './post.js';
import { Hero } from './hero.js';
import { Serpent } from './serpent.js';
import { World, seaHeight } from './world.js';
import { evaluate } from './shots.js';

export class Film {
  constructor(canvas) {
    THREE.ColorManagement.enabled = false;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = true; r.setPixelRatio(1);
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new THREE.PerspectiveCamera(50, 16 / 9, .25, 5200);
    this.plates = new Plates(4, 4); this.print = new Print(r);
    this.world = new World(this.scene); this.hero = new Hero(this.scene); this.serpent = new Serpent(this.scene);
  }
  size(w, h) { this.r.setSize(w, h, false); this.plates.size(w, h); this.print.size(w, h); this.cam.aspect = w / h; }
  aim(cam, s, shake, T, centre) {
    const P = s.pos.clone(), t = T * 11; cam.up.copy(s.up || V3(0, 1, 0)); cam.position.copy(P); cam.lookAt(s.look); cam.rotateZ(s.roll || 0);
    cam.rotateX(wob(t, 1) * .012 * shake); cam.rotateY(wob(t, 2) * .012 * shake); cam.rotateZ(wob(t * .8, 3) * .016 * shake); cam.translateX(wob(t, 4) * .12 * shake); cam.translateY(wob(t, 5) * .12 * shake);
    const a = cam.aspect; cam.fov = a < 1.7 ? 2 * Math.atan(Math.tan(s.fov * Math.PI / 360) * Math.min(1.35, 1.7 / a)) * 180 / Math.PI : s.fov;
    if (centre !== undefined) { const W = 1000 * a; cam.setViewOffset(W, 1000, (.5 - centre) * W, 0, W, 1000); } else cam.clearViewOffset();
    if (this.c?.set.sea !== undefined) { const h = this.c.set.sea + seaHeight(cam.position.x, cam.position.z, this.c.set.seaAmp) + 4, y = cam.position.y, k = 7; cam.position.y = Math.max(y, h) + Math.max(k - Math.abs(y - h), 0) ** 2 / (4 * k); }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  }
  project(p) { const q = p.clone().project(this.cam); const s = Math.sign(1 - q.z) || 1; return q.z < 1 ? [q.x * .5 + .5, q.y * .5 + .5] : [.5, .5]; }
  render(T) {
    const c = this.c = evaluate(T), u = this.print.u, r = this.r, w = c.wipe, wp = w ? clamp((c.tau - w.t0) / w.d) : 0; if (w && wp > .5 && w.pal) c.pal = { ...w.pal };
    const p = c.pal, sh = (c.shake ?? .15) * (this.calm ? .15 : 1); this.aim(this.cam, c.cam, sh, T);
    G.uT.value = u.uT.value = T; G.uT12.value = u.uT12.value = c.t12; G.uSun.value.copy(c.light || p.light).normalize(); G.uOrbI.value = c.orbI ?? 1; G.uOrbR.value = c.orbR ?? 9;
    this.world.update(c, this.cam); this.hero.update(c, this.cam); this.serpent.update(c); G.uOrb.value.copy(this.hero.orb.position); this.world.sky.position.set(0, 0, 0);
    // plates
    this.scene.updateMatrixWorld(true); this.plates.drawShadow(r, this.scene, c.hero.p.clone().lerp(this.cam.position, .35), G.uSun.value);
    r.setRenderTarget(this.plates.rt); r.clear();
    if (c.panelCams) {
      const P = c.shot.panels; u.uPanels.value = 1; G.uPanelB.value.set(.335, .665, .14, 0); u.uPanelB.value.copy(G.uPanelB.value); const pin = P.reveal.map(t => { const k = clamp((c.tau - t) / .22); return 1.02 * (1 - (1 - k) ** 3); }); u.uPanelIn.value.set(...pin);
      r.autoClear = false; c.panelCams.forEach((s, i) => { this.aim(this.cam, s, sh, T + i * 5, P.centre[i]); if (i) r.clearDepth(); G.uPanel.value = i; this.hero.rays.quaternion.copy(this.cam.quaternion); r.setRenderTarget(this.plates.rt); r.render(this.scene, this.cam); }); r.autoClear = true; G.uPanel.value = -1; u.uOrbV.value = 0;
    } else { u.uPanels.value = 0; r.render(this.scene, this.cam); }
    // development
    u.uCamW.value.copy(this.cam.matrixWorld); u.uCamP.value.copy(this.cam.position); u.uProj.value.set(this.cam.projectionMatrix.elements[0], this.cam.projectionMatrix.elements[5]);
    u.uShade.value.set(p.shade); u.uFog.value.set(p.fog); u.uFogD.value = p.fogD; u.uRim.value.set(p.rim); u.uLine.value.set(p.line); u.uOrbC.value.set(p.orb); u.uGlow.value = c.glow ?? .75;
    const vpF = () => { const v = u.uVP.value, d = Math.max(Math.abs(v.x - .5), Math.abs(v.y - .5)); return lerp(1, .3, clamp((d - .5) / .5)); }; u.uVP.value.set(...this.project(this.cam.position.clone().addScaledVector(c.hero.v, 1).addScaledVector(c.hero.v, c.hero.v.dot(V3(0, 0, -1).applyQuaternion(this.cam.quaternion)) < 0 ? -2 : 0)));
    u.uSpeed.value = (c.speed || 0) * vpF();
    const o = this.project(this.hero.orb.position), sunS = p.sunP.clone().normalize().multiplyScalar(500).add(this.cam.position); u.uOrbS.value.set(...((c.orbScale === 0) ? this.project(sunS) : c.burst ? o.map(v => clamp(v, .05, .95)) : o)); if (!c.panelCams) u.uOrbV.value = c.orbScale === 0 ? 0 : 1;
    const force = this.force ?? -1, st = k => force >= 0 && k !== STYLE.VOID ? force : k, flash = c.flash && !this.calm; u.uFlashInv.value = c.flash === 2 ? 1 : 0; u.uW.value = wp;
    const jobs = flash ? [[STYLE.FLASH, 0]] : c.panelCams ? c.shot.panels.styles.map((k, i) => [st(k), 0, i]) : wp <= 0 ? [[st(c.style), 0]] : wp >= 1 ? [[st(w.to), 0]] : [[st(c.style), 1], [st(w.to), 2]]; if (w) { u.uWT.value = w.type; u.uWC.value.set(...(w.c === 'orb' ? o : w.c || [.5, .5])); u.uWSeed.value = c.shot.t0; }
    u.uSunBurst.value = c.burst || 0; this.print.f.uFade.value = c.fade || 0; this.print.f.uFadeC.value.set(c.fadeC || '#05040c'); this.print.f.uAb.value = flash ? 0 : Math.min(1, Math.max(0, sh - .5));
    this.print.render(this.plates, jobs); return c;
  }
}
