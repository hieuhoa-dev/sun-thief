// The cut. 150 bpm, every edit on a beat. A shot = paths + cameras + set + art style.
import * as THREE from 'three';
import { V3, TAU, clamp, lerp, step01, lin, easeOut, easeIn, wob, noise3, hash3 } from './math.js';
import { STYLE as S } from './post.js';
import { headPose } from './serpent.js';
export const BEAT = .4, V = 70;

const PAL = {
  dusk: { top: '#35256f', mid: '#ee4f6b', hor: '#ffb85c', sun: '#fff2b8', sunR: .15, sunP: V3(-.28, .1, -1), light: V3(-.62, .55, -.42), cloud: '#ffe7da', shade: '#9a68c4', fog: '#ff9474', fogD: 620, rim: '#ffd894', line: '#3a1554', orb: '#ffb13b' },
  duskBack: { top: '#241a5c', mid: '#7d3f9e', hor: '#f47a86', sun: '#fff2b8', sunR: .02, sunP: V3(-.28, -.5, -1), light: V3(-.55, .5, -.55), cloud: '#ffdcd6', shade: '#7f58bd', fog: '#c05f98', fogD: 700, rim: '#ffd894', line: '#2b1050', orb: '#ffb13b' },
  ink: { top: '#ffffff', mid: '#ffffff', hor: '#ffffff', sun: '#ffffff', sunR: .16, sunP: V3(.35, .3, -1), light: V3(-.5, .7, -.1), cloud: '#ffffff', shade: '#7a6a9a', fog: '#f3f1ea', fogD: 500, rim: '#ffffff', line: '#120c1a', orb: '#ff9a3b' },
  riso: { top: '#2466cf', mid: '#5fb4ee', hor: '#ffe58a', sun: '#fff27a', sunR: .13, sunP: V3(.5, .5, .4), light: V3(.55, .45, .5), cloud: '#fffdf2', sea: '#ff84cc', shade: '#8db2f0', fog: '#a5d6f5', fogD: 900, rim: '#fff3a0', line: '#241d5c', orb: '#ffd23b' },
  night: { top: '#04081c', mid: '#0a1440', hor: '#16235c', sun: '#ffe9b0', sunR: .01, sunP: V3(0, -1, 0), light: V3(-.4, .75, .3), cloud: '#8d99d0', shade: '#3a4590', fog: '#0a1238', fogD: 400, rim: '#ffe9b0', line: '#000000', orb: '#ffc25a' },
  dawn: { top: '#2f7fd0', mid: '#8fd3dc', hor: '#ffcf86', sun: '#ffc642', sunEmi: .3, sunR: .17, sunP: V3(.05, .16, -1), light: V3(.35, .6, -.45), cloud: '#fff0da', sea: '#ffdcc0', shade: '#9aa6f2', fog: '#ffcfa0', fogD: 820, rim: '#fff0b0', line: '#4a3a86', orb: '#ffd070' },
};
const up = V3(0, 1, 0), zUp = V3(0, 0, 1);
const flight = (x, y, v = V) => (u, o) => o.set(x(u), y(u), -v * u);
const lagged = (path, gap, sway) => (u, o) => { path(u - gap(u), o); const s = sway(u); o.x += s[0]; o.y += s[1]; o.z += s[2] || 0; return o; };
const at = (pos, look, fov = 50, roll = 0, u) => ({ pos, look, fov, roll, up: u });
const flock = (n, f) => ({ n, f });
const h = (i, k) => hash3(i, k, 7);

export const SHOTS = [
  { // a red speck breaks the cloud sea with the sun in tow
    name: 'Skim', beats: 12, style: S.POSTER, pal: PAL.dusk, set: { sea: -6, field: [0, 14, 0] },
    path: flight(u => -6 * Math.sin(u * .9), u => lerp(-34, 15, step01(1.05, 2.0, u)) + 5 * Math.sin(Math.max(0, u - 2) * 1.3)),
    cams: [
      { b: 8, f: c => { const z = -V * c.u + lerp(40, 27, step01(1.2, 3, c.tau)); return at(V3(7 * Math.sin(c.u * .8), 11.5 - 2 * Math.sin(c.u * 2), z), V3(-10, lerp(8, 17, step01(1.3, 2.3, c.tau)), z - 90), lerp(74, 60, step01(1.2, 2.4, c.tau)), Math.sin(c.u * 1.1) * .09); } },
      { b: 4, f: c => { const p = c.path(3.95); return at(p.clone().add(V3(4.2, -2.6, 0)), c.hero.p.clone().lerp(c.orbAt(), .25), 58, -.12); } },
    ],
    ctx: c => ({ speed: .35 * step01(1.5, 1.9, c.tau), windLines: .7, bursts: [{ u: 1.42, p: c.path(1.5).setY(4), r: 19, size: 7, n: 80, life: 1.0, v: V3(0, 4, -58), squash: [1.2, .6, 1], seed: 4 }], shake: .5 * Math.exp(-Math.abs(c.tau - 1.5) * 4) + .9 * Math.exp(-Math.abs(c.tau - 3.95) * 9) }),
  },
  { // meet the thief
    name: 'Thief', beats: 8, style: S.POSTER, pal: PAL.dusk, set: { sea: -20, field: [30, 0, -200] },
    path: flight(u => 9 * Math.sin(u * .8 + 1), u => 14 + 3 * Math.sin(u * 1.1)),
    cams: [
      { b: 5, f: c => at(c.rig(lerp(-4.6, -3.1, c.ck), lerp(1.1, 2.3, c.ck), lerp(-6.6, -4.6, c.ck)), c.rig(.2, .75, .4), 46, .1 - .16 * c.ck) },
      { b: 3, f: c => at(c.rig(-1.5, 1.95, -2.9), c.rig(.35, 1.0, 3), 52, -.09) },
    ],
    ctx: c => ({ look: [step01(1.9, 2.2, c.tau) * 2.5, -.05], windLines: 1, shake: .12 }),
  },
  { // the night comes out of the wall behind him
    name: 'Night wakes', beats: 8, style: S.POSTER, pal: PAL.duskBack, set: { sea: -34, wall: [0, 6, 30], field: [0, 0, 170] },
    path: flight(u => 3 * Math.sin(u), u => 6 + 2 * Math.sin(u * 1.4)),
    serp: lagged(flight(u => 3 * Math.sin(u), u => 6), u => 1.78 - 1.24 * step01(1.45, 2.7, u), u => { const e = step01(1.4, 2.6, u); return [Math.sin(u * 2.4) * 9 * e, 9 * Math.sin((u - 1.6) * 1.9) * e]; }),
    cams: [
      { b: 5, f: c => { const s = step01(1.6, 1.75, c.tau); return at(c.rig(-6 + c.tau * 1.2, 1.2, -15 - s * 5), c.rig(4, 3 + s * 5, 40), lerp(40, 47, s), .05); } },
      { b: 3, f: c => at(c.rig(7, -2.2, -11), c.rig(-2, 5, 22), 62, -.2) },
    ],
    ctx: c => ({ serpAim: c.orbAt(), aimW: .3, serpVisible: c.tau > 1.45, jaw: .2 + .75 * step01(1.55, 1.8, c.tau) - .3 * step01(2.4, 2.8, c.tau), look: [2.6, 0], bursts: [{ u: 1.55, p: V3(2, 12, 12), r: 58, size: 12, n: 150, life: 2.4, v: V3(0, 0, -36), seed: 8 }], flash: c.tau > 1.6 && c.tau < 1.76 ? 1 + ((c.tau - 1.6) * 12 | 0) % 2 : 0, shake: 2 * Math.exp(-Math.abs(c.tau - 1.65) * 2.4) + .25, speed: .5 * step01(1.7, 2, c.tau) }),
  },
  { // scale: full profile over the cloud sea
    name: 'Profile', beats: 8, style: S.POSTER, pal: PAL.dusk, set: { sea: -14, field: [0, 6, -100], leftOnly: true },
    path: flight(u => 5 * Math.sin(u * 1.2), u => 21 + 5 * Math.sin(u * 2.2)),
    serp: lagged(flight(u => 4 * Math.sin(u), u => 14), u => .62 - .04 * u, u => [Math.sin(u * 2.1) * 10, 15 * Math.sin(u * 3.4 + .5)]),
    cams: [
      { b: 5, f: c => at(c.hero.p.clone().add(V3(98, 12 - 5 * c.ck, 18 - 20 * c.ck)), c.hero.p.clone().add(V3(0, -3, 34)), 46, .03) },
      { b: 3, f: c => at(c.hero.p.clone().add(V3(16 - 5 * c.ck, -9, -21)), c.hero.p.clone().add(V3(-3, 1.5, 13)), 66, .22) },
    ],
    ctx: c => ({ serpAim: c.orbAt(), aimW: .35, jaw: .3 + .25 * Math.sin(c.tau * 9), windLines: .6, bursts: [.35, 1.2, 2.1, 2.9].map((u, i) => ({ u, p: c.serp(u, V3()).setY(-3), r: 20, size: 6, n: 45, life: 1.3, v: V3(0, 8, -25), seed: i + 20 })), shake: .2, look: [2.4 * step01(2, 2.2, c.tau), 0] }),
  },
  { // the bite that knocks the colour out of the world
    name: 'Bite', beats: 8, style: S.POSTER, pal: PAL.dusk, set: { sea: -30, field: [0, 0, -380] },
    path: flight(u => 8 * Math.sin(u * 1.5), u => 10 + 4 * Math.sin(u * 2)),
    serp: lagged(flight(u => 8 * Math.sin(u * 1.5), u => 10 + 4 * Math.sin(u * 2)), u => lerp(.72, .40, easeIn(lin(.1, 1.15, u), 2)) + .18 * step01(1.25, 2.4, u), u => [0, -1 + 6 * step01(1.3, 2, u) - 3 * Math.sin(u * 3)]),
    roll: u => TAU * step01(1.02, 1.75, u),
    cams: [
      { b: 5, f: c => at(c.rig(-6.5, .4, -12 + 2 * c.ck), c.rig(1.5, .8, 9), 58, .1) },
      { b: 3, f: c => at(c.rig(13, 5, 8), c.rig(-1, 0, 3), 64, -.25) },
    ],
    ctx: c => ({ serpAim: c.orbAt(), aimW: .7, jaw: c.tau < 1.14 ? .25 + .75 * step01(.2, .95, c.tau) : .05 + .3 * step01(1.5, 2.2, c.tau), look: [2.7 * step01(.1, .3, c.tau), 0], boost: 1 + 1.6 * step01(.95, 1.1, c.tau), flash: c.tau > 1.14 && c.tau < 1.29 ? 1 + ((c.tau - 1.14) * 13 | 0) % 2 : 0, wipe: { t0: 1.29, d: .55, type: 0, to: S.INK, c: 'orb', pal: PAL.ink }, speed: .8 * step01(.9, 1.2, c.tau), shake: 1.6 * Math.exp(-Math.abs(c.tau - 1.16) * 5) + .3 }),
  },
  { // slalom through the needles
    name: 'Needles', beats: 8, style: S.INK, pal: PAL.ink, set: { sea: -42, needles: true, field: [0, -14, 100] },
    path: flight(u => 9 * Math.sin(u * 2.2), u => 10 + 6 * Math.sin(u * 1.7), 82), roll: u => TAU * step01(.75, 1.35, u),
    serp: lagged(flight(u => 9 * Math.sin(u * 2.2), u => 10 + 6 * Math.sin(u * 1.7), 82), () => .52, u => [5 * Math.sin(u * 4), 4 * Math.cos(u * 3.2)]),
    cams: [
      { b: 4, f: c => at(c.rig(1.5 * Math.sin(c.tau * 3), 5.2, 18.5), c.rig(0, .4, -14), 64, c.path(c.u + .1).x * .02) },
      { b: 4, f: c => at(c.rig(-9 + 3 * c.ck, -3.5, -15), c.rig(2, 3, 16), 60, -.24) },
    ],
    ctx: c => ({ serpAim: c.orbAt(), jaw: .35 + .3 * Math.sin(c.tau * 11), speed: .55, windLines: .5, shake: .45, look: [c.tau > 1.6 ? 2.5 : 0, 0], smoke: .7 }),
  },
  { // he fits. it does not.
    name: 'Knife edge', beats: 8, style: S.INK, pal: PAL.ink, set: { sea: -42, gate: [0, 0, -91], needles: [0, -20, 640], field: [0, -20, -100] },
    path: flight(u => 5 * Math.sin((u - 1.3) * 1.4), u => 12 + 1.5 * Math.sin(u * 2)), roll: u => Math.PI / 2 * step01(.7, 1.1, u) + Math.PI * 1.5 * step01(1.5, 2.1, u),
    serp: lagged(flight(u => 5 * Math.sin((u - 1.3) * 1.4), u => 12), () => .6, u => [-7 * step01(.8, 1.7, u) * step01(2.6, 2, u), 2 * Math.sin(u * 4)]),
    cams: [
      { b: 4, f: c => at(V3(5 - 4 * c.ck, 8, -91 - 40 - c.tau * 5), V3(-1.5, lerp(16, 12.5, c.ck), -84), lerp(30, 50, c.ck), .07) },
      { b: 4, f: c => at(V3(17, 0, -91 - 48 - 10 * c.ck).lerp(c.rig(8, 0, -14), step01(.4, 1, c.ck)), V3(-7, 17, -94).lerp(c.serp(c.u, V3()), .6), 72, -.2) },
    ],
    smashAt: 1.7,
    ctx: c => ({ smash: c.tau > 1.7 ? 1 : 0, debris: { u: 1.7, p: V3(-13, 18, -91) }, bursts: [{ u: 1.68, p: V3(-13, 14, -93), r: 44, size: 9, n: 120, life: 1.6, v: V3(0, -4, -30), seed: 12 }], serpAim: c.orbAt(), aimW: .4, jaw: .2 + .7 * step01(1.2, 1.6, c.tau), flash: c.tau > 1.69 && c.tau < 1.83 ? 1 + ((c.tau - 1.69) * 14 | 0) % 2 : 0, shake: 2.6 * Math.exp(-Math.abs(c.tau - 1.73) * 3) + .15, speed: .7 * step01(1.7, 1.9, c.tau), look: [0, 0] }),
  },
  { // calligraphy from above
    name: 'From above', beats: 8, style: S.INK, pal: PAL.ink, set: { sea: -52, needles: [0, -34, 420], seaAmp: 1.1 },
    path: flight(u => 17 * Math.sin(u * 2.5), () => 34, 78), roll: u => TAU * step01(1.7, 2.3, u),
    serp: lagged(flight(u => 17 * Math.sin(u * 2.5), () => 26, 78), u => .56 - .04 * u, u => [9 * Math.sin(u * 5), 0]),
    cams: [{ b: 8, f: c => { const p = c.path(c.u); return at(V3(p.x * .3, p.y + lerp(80, 47, easeOut(c.ck, 2)), p.z + 34), V3(p.x * .3, p.y, p.z + lerp(28, 12, c.ck)), 50, 0, V3(.18 * Math.sin(c.tau), 0, -1)); } }],
    ctx: c => ({ serpAim: c.orbAt(), aimW: .4, jaw: .3 + .3 * Math.sin(c.tau * 8), shake: .3, windLines: .4, smoke: 1.5, trail: 1.6, wipe: { t0: 2.85, d: .7, type: 1, to: S.RISO, pal: PAL.riso } }),
  },
  { // three looks, three printers
    name: 'Panels', beats: 8, style: S.RISO, pal: PAL.riso, set: { sea: -40, field: [0, 0, -500] },
    path: flight(u => 6 * Math.sin(u * 1.6), u => 14 + 3 * Math.sin(u * 2)),
    serp: lagged(flight(u => 6 * Math.sin(u * 1.6), u => 14 + 3 * Math.sin(u * 2)), u => .5 - .02 * u, u => [2 * Math.sin(u * 5), 0]),
    panels: {
      styles: [S.POSTER, S.INK, S.RISO], reveal: [0, .8, 1.6], centre: [.165, .5, .835],
      cams: [c => at(c.rig(-1.55 + .3 * c.k, 1.42, -2.7 + .7 * c.k), c.rig(.02, 1.13, .1), 40, .12), c => { const q = headPose(c); return at(q.at(8.6 - 1.4 * c.k, 3.2, -6.2), q.at(1.5, 1.7, -1.6), 44 - 9 * c.k, -.1); }, c => { const o = c.orbAt(); return at(o.clone().add(V3(3.4, 1.1, 5.6 - 1.5 * c.k)), o, 50, .1); }],
    },
    cams: [{ b: 8, f: c => at(c.rig(0, 2, 12), c.rig(0, 0, 0), 50) }],
    ctx: c => ({ serpAim: c.orbAt(), jaw: .15 + .5 * step01(2.2, 3, c.tau), shake: .1 + .5 * step01(2.4, 3.2, c.tau), look: [.35 + 1.9 * step01(1.2, 1.5, c.tau) * step01(2.6, 2.3, c.tau), -.05], windLines: .8, speed: .4 }),
  },
  { // straight up
    name: 'Climb', beats: 12, style: S.RISO, pal: PAL.riso, set: { sea: -120, tower: [0, 0, 0] }, upRef: zUp,
    path: (u, o) => o.set(8 * Math.sin(u * 1.5), 84 * u, 8 * Math.cos(u * 1.5)), roll: u => TAU * 1.5 * step01(1.2, 3.4, u),
    serp: (u, o) => { const a = u * 3.1, R = 30 - 3 * u; return o.set(R * Math.cos(a), 84 * u - 58 + 3 * u, R * Math.sin(a)); }, serpUp: zUp,
    cams: [
      { b: 7, f: c => at(c.hero.p.clone().add(V3(9 * Math.cos(c.tau * .7), 21 - 4 * c.ck, 12)), c.hero.p.clone().add(V3(0, -9, -2)), 72, .3 + c.tau * .22, V3(0, .2, -1)) },
      { b: 5, f: c => at(c.hero.p.clone().add(V3(52, -26, 50)), c.hero.p.clone().add(V3(0, -24, 0)), 56, .1) },
    ],
    ctx: c => ({ serpAim: c.orbAt(), aimW: .5, jaw: .4 + .3 * Math.sin(c.tau * 8), windLines: 1, speed: .45, boost: 2, shake: .35, look: [c.tau > 1.4 ? 2.6 : 0, 0] }),
  },
  { // engine out. everything holds its breath
    name: 'Apex', beats: 8, style: S.RISO, pal: PAL.riso, set: { sea: -230, tower: [0, -260, 0] }, warp: t => .12 + t * .40, upRef: V3(-1, 0, 0),
    path: (u, o) => o.set(13 * u, 52 * u - 33 * u * u, 0),
    serp: (u, o) => o.set(10 + 14 * Math.sin(u * 2.4 - 2.4), -94 + 62 * u - 5 * u * u + 17 * Math.max(0, u - .7), 13 * Math.cos(u * 2.6 + 1.5)), serpUp: V3(-1, 0, 0), serpStep: .02,
    cams: [{ b: 8, f: c => { const p = c.path(c.u), a = -.5 + c.k * .55; return at(V3(p.x - 9 * Math.cos(a), p.y + 9.5 - 2 * c.k, 11 * Math.cos(a) - 1), V3(p.x + 1, p.y - 2.5 - 2.5 * c.k, 0), 56, .2 - .35 * c.k); } }],
    ctx: c => ({ serpAim: c.hero.p, aimW: .75, jaw: .3 + .75 * step01(.2, .9, c.k), boost: c.k > .86 ? 2.6 : 0, wind: .12, smoke: 0, trail: .3, look: [.4, .5 * step01(.35, .5, c.k)], shake: .05, slow: 1 }),
  },
  { // down through a thousand paper birds
    name: 'Dive', beats: 8, style: S.RISO, pal: PAL.riso, set: { sea: -330, tower: [0, -260, 0] }, upRef: zUp,
    path: (u, o) => o.set(5 * Math.sin(u * 2), -98 * u, 5 * Math.cos(u * 2)), roll: u => -TAU * step01(.3, 1.4, u),
    serp: (u, o) => { const a = u * 3.4 + 1; return o.set(7 * Math.cos(a), -98 * u + 44 - 3 * u, 7 * Math.sin(a)); }, serpUp: zUp,
    cams: [
      { b: 5, f: c => at(c.hero.p.clone().add(V3(5.5, -15 + 3 * c.ck, 5)), c.hero.p.clone().add(V3(0, 5, 0)), 70, c.tau * .4, zUp) },
      { b: 3, f: c => at(c.hero.p.clone().add(V3(2, 13, 3.5)), c.hero.p.clone().add(V3(0, -30, 0)), 84, -c.tau * .5, zUp) },
    ],
    ctx: c => ({ serpAim: c.orbAt(), aimW: .6, jaw: .5 + .35 * Math.sin(c.tau * 9), windLines: 1, speed: .8, boost: 2.4, shake: .5, look: [0, 0], bursts: [{ u: 3.02, p: V3(0, -322, 0), r: 90, size: 20, n: 110, life: 1, seed: 2 }],
      birds: flock(560, (i, u, o, col) => { const y0 = -40 - h(i, 1) * 270, a = h(i, 2) * TAU, d = Math.max(0, -98 * u - y0 + 14), near = Math.abs(-98 * u - y0), R = 5 + 20 * Math.sqrt(h(i, 3)) + 17 * (1 - Math.exp(-Math.max(0, 40 - (y0 + 98 * u)) * .02)) * step01(60, 0, near); const s = a + u * (.8 + h(i, 4)); o.set(Math.cos(s) * R, y0 + 9 * u + Math.sin(u * 3 + i) * 1.5, Math.sin(s) * R); if (col) h(i, 6) < .25 ? col.set(1, .45, .4) : col.set(1, .99, .95); return .75 + .7 * h(i, 5); }),
      wipe: { t0: 2.72, d: .7, type: 0, to: S.CHART, c: [.5, .5], pal: PAL.night } }),
  },
  { // under the clouds, the sky is still only a drawing
    name: 'Star atlas', beats: 12, style: S.CHART, pal: PAL.night, set: { under: [0, 0, 0], rings: { u0: -.6, du: 1.2 } },
    path: flight(u => 16 * Math.sin(u * 1.2), u => 9 * Math.sin(u * 1.6), 76), roll: u => TAU * step01(1.1, 1.9, u) - TAU * step01(3, 3.9, u),
    serp: lagged(flight(u => 16 * Math.sin(u * 1.2), u => 9 * Math.sin(u * 1.6), 76), u => .72 - .04 * u, u => [14 * Math.cos(u * 3.4), 14 * Math.sin(u * 3.4)]),
    cams: [
      { b: 4, f: c => at(c.rig(2.5, 3.6, 17), c.rig(0, 1, -20), 80, .2 - .3 * c.ck) },
      { b: 4, f: c => at(c.hero.p.clone().add(V3(74 - 20 * c.ck, 16, -8)), c.hero.p.clone().add(V3(0, 0, 24)), 58, .1) },
      { b: 4, f: c => at(c.rig(-8, -3.2, -17 + 3 * c.ck), c.rig(2, 3, 20), 60, .2) },
    ],
    ctx: c => ({ serpAim: c.orbAt(), jaw: .35 + .3 * Math.sin(c.tau * 9), orbR: 26, speed: .4, windLines: .5, shake: .3, look: [c.tau > 3.2 ? 2.6 : 0, 0], smoke: .5 }),
  },
  { // from behind the teeth
    name: 'Jaws', beats: 8, style: S.CHART, pal: PAL.night, set: { under: [0, 0, -300], rings: { u0: -.3, du: 1.3 } },
    path: flight(u => 5 * Math.sin(u * 2.1), u => 3 * Math.sin(u * 2.7), 76), roll: u => .7 * Math.sin(u * 4),
    serp: lagged(flight(u => 5 * Math.sin(u * 2.1), u => 3 * Math.sin(u * 2.7) - .6, 76), u => lerp(.60, .20, lin(0, 3, u)), () => [0, 0]),
    cams: [{ b: 8, f: c => { const q = headPose(c); return at(q.at(.4 + .3 * Math.sin(c.tau * 3), -1.05, .2 - .7 * c.k), q.at(0, -.9, -30), lerp(84, 74, c.k), .1 * Math.sin(c.tau * 2.2)); } }],
    ctx: c => ({ serpAim: c.hero.p, aimW: .92, jaw: (.6 + .3 * step01(.1, 1.4, c.tau) + .1 * Math.sin(c.tau * 7)) * (1 - step01(2.86, 3.08, c.tau)), orbR: 20, shake: .3 + .5 * c.k, speed: .25, blink: true, look: [2.7, 0], fade: step01(2.96, 3.1, c.tau), smoke: 0, trail: .5 }),
  },
  { // one light left
    name: 'Swallowed', beats: 4, style: S.VOID, pal: PAL.night, set: {}, warp: t => t * .15,
    path: flight(() => 0, () => 0, 6),
    cams: [{ b: 4, f: c => { const p = c.hero.p; return at(V3(p.x + 10 - 2 * c.k, p.y + 2.6, p.z + 11 - 3 * c.k), V3(p.x + .3, p.y + .3, p.z + 3.4), 44); } }],
    ctx: c => ({ wind: .05, smoke: 0, trail: 0, boost: 0, orbR: 5, orbI: .5 + .5 * Math.pow(Math.abs(Math.sin(c.tau * 3.93)), 3), look: [2.9, 0], orbScale: .8 + .45 * step01(.9, 1.6, c.tau), glow: .3 + .5 * step01(.9, 1.6, c.tau), fade: 1 - step01(0, .3, c.tau) }),
  },
  { // so he lets it go
    name: 'Sunburst', beats: 12, style: S.PAINT, pal: PAL.dawn, set: { sea: -26, field: [0, -22, -100] },
    path: flight(u => 6 * Math.sin(u * .9), u => 16 + 9 * step01(0, 2, u) + 3 * Math.sin(u * 1.6)),
    serp: lagged(flight(u => 6 * Math.sin(u * .9), u => 14), u => .52 + .14 * step01(.5, 3, u), u => [17 * Math.sin(u * 1.5 + .4), 15 * Math.sin(u * 2 + .6)]),
    cams: [
      { b: 7, f: c => at(c.hero.p.clone().add(V3(-17 - 13 * c.ck, 2 + 4 * c.ck, -19 + 11 * c.ck)), c.hero.p.clone().add(V3(3, 1 - 1 * c.ck, 5 + 12 * c.ck)), 58, -.08) },
      { b: 5, f: c => { const q = headPose(c); return at(q.at(-13 + 4 * c.ck, 4, -14), q.at(0, 1.5, 5), 60, .12); } },
    ],
    ctx: c => ({ uncaged: true, orbPos: c.hero.p.clone().add(V3(4 + 70 * easeIn(c.tau / 1.4, 2), 3.5 + 46 * easeIn(c.tau / 1.4, 2), 7 + 24 * easeIn(c.tau / 1.4, 2))), orbScale: (1 + 9 * easeOut(c.tau / .5)) * (1 - step01(.7, 1.3, c.tau)), burst: lin(0, 1.25, c.tau), dawn: 1.06 * step01(.5, 4.1, c.tau), jaw: .7 * (1 - step01(1, 2.4, c.tau)) + .06, blink: false, shake: 1.6 * Math.exp(-c.tau * 2.4), windLines: .3, look: [2.2 * step01(2.4, 2.8, c.tau), 0],
      birds: flock(900, (i, u, o, col) => { const v = h(i, 1), born = .55 + 3.2 * v, a = u - born; if (a < 0) return 0; const T0 = born - v * 2.4; c.serp(T0, o); const th = h(i, 2) * TAU, R = 3.4 + 26 * (1 - Math.exp(-a * .9)) * (.3 + h(i, 3)); o.x += Math.cos(th + a * .7) * R; o.y += Math.sin(th + a * .7) * R * .8 + a * 5; o.z -= a * (34 + 30 * h(i, 4)); if (col) { const k = step01(.1, .9, a); col.set(lerp(.16, 1, k), lerp(.10, h(i, 6) < .3 ? .55 : .97, k), lerp(.42, h(i, 6) < .3 ? .42 : .9, k)); } return (.9 + .9 * h(i, 5)) * step01(0, .3, a); }) }),
  },
  { // truce
    name: 'Morning', beats: 16, style: S.PAINT, pal: PAL.dawn, set: { sea: -20, field: [0, -4, -420] },
    path: flight(u => 7 * Math.sin(u * .8), u => 17 + 4 * Math.sin(u * 1.1), 58), roll: u => TAU * step01(1.1, 2.1, u),
    serp: (u, o) => o.set(-34 + 9 * Math.sin(u * 1.1 + 1), 13 + 10 * Math.sin(u * 1.7), -58 * u - 8 + 5 * Math.sin(u)),
    cams: [
      { b: 6, f: c => at(c.hero.p.clone().add(V3(12.5 - 4 * c.ck, 3.6, 13)), c.hero.p.clone().add(V3(-6, .6, -9)), 64, .06) },
      { b: 4, f: c => at(c.rig(2.6 - .5 * c.ck, 1.8, -2.5), c.rig(-.15, 1.0, .35), 44, -.06) },
      { b: 6, f: c => at(c.hero.p.clone().add(V3(7, 12 - 5 * c.ck, 21 - 4 * c.ck)), c.hero.p.clone().add(V3(-8, -1, -14)), 60, 0) },
    ],
    ctx: c => ({ uncaged: true, orbScale: 0, orbI: 0, dawn: 1.1, jaw: .08, windLines: .3, look: [c.tau > 2.4 && c.tau < 4 ? -.75 * step01(2.7, 3.1, c.tau) : 0, 0],
      birds: flock(420, (i, u, o, col) => { const a = h(i, 2) * TAU, R = 9 + 46 * Math.sqrt(h(i, 3)); o.set(Math.cos(a) * R * 1.3 + 3 * Math.sin(u * 1.3 + i), 18 + Math.sin(a) * R * .5 + 2 * Math.sin(u * 1.9 + i * 2), -58 * u + 70 - 170 * h(i, 1) + 5 * Math.sin(u * .9 + i)); if (col) h(i, 6) < .3 ? col.set(1, .5, .4) : col.set(1, .98, .92); return .8 + .8 * h(i, 5); }) }),
  },
  { // and into it
    name: 'Title', beats: 12, style: S.PAINT, pal: { ...PAL.dawn, sunR: .30, sunP: V3(0, .17, -1) }, set: { sea: -38, field: [0, -14, -650] },
    path: flight(u => 5 * Math.sin(u * .9), u => 20 + 9 * u, 74),
    serp: lagged(flight(u => 5 * Math.sin(u * .9), u => 20 + 9 * u, 74), () => .30, u => [36 * Math.sin(u * 1.35 + 2.2), 28 * Math.cos(u * 1.35 + 2.2) - 2]),
    cams: [{ b: 12, f: c => at(V3(0, 21, 17 - 34 * c.u), V3(0, 34, -400), 50, .0) }],
    ctx: c => ({ uncaged: true, orbScale: 0, orbI: 0, dawn: 1.1, jaw: .06, title: step01(1.0, 1.8, c.tau), fade: step01(4.35, 4.8, c.tau), fadeC: '#fff4d6', trail: 1.6, smoke: 0,
      birds: flock(420, (i, u, o, col) => { const a = h(i, 2) * TAU, R = 14 + 70 * Math.sqrt(h(i, 3)); o.set(Math.cos(a) * R * 1.5, 30 + Math.sin(a) * R * .5 + 2 * Math.sin(u * 2 + i), 30 - 66 * u - 200 * h(i, 1)); if (col) h(i, 6) < .3 ? col.set(1, .5, .4) : col.set(1, .98, .92); return .9 + .8 * h(i, 5); }) }),
  },
];
let t0 = 0; for (const s of SHOTS) { s.t0 = t0; s.dur = s.beats * BEAT; t0 += s.dur; }
export const DURATION = t0;

export function evaluate(T) {
  T = clamp(T, 0, DURATION - 1e-4); const s = SHOTS.findLast(q => T >= q.t0 - 1e-9), tau = T - s.t0, u = s.warp ? s.warp(tau) : tau;
  const upR = s.upRef || up, tmp = [V3(), V3(), V3()];
  const frame = x => {
    const e = .035, a = s.path(x - e, tmp[0]), p = s.path(x, tmp[1]).clone(), b = s.path(x + e, tmp[2]), v = V3().subVectors(b, a).divideScalar(2 * e), acc = V3().addVectors(a, b).addScaledVector(p, -2).divideScalar(e * e);
    const f = v.clone().normalize(), y = upR.clone().multiplyScalar(55).add(acc.addScaledVector(f, -acc.dot(f)).multiplyScalar(1.15)), X = V3().crossVectors(f, y).normalize(), Y = V3().crossVectors(X, f);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, f.clone().negate())); if (s.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), s.roll(x))); return { p, q, v };
  };
  const hero = frame(u);
  const c = { T, tau, u, k: tau / s.dur, t12: Math.floor(T * 12 + 1e-4) / 12, shot: s, frame, hero, path: x => s.path(x, V3()), serp: s.serp, serpUp: s.serpUp, serpStep: s.serpStep, pal: s.pal, set: s.set, style: s.style };
  // steady rig: follows heading, ignores the stunts
  const fw = hero.v.clone().normalize(), rx = V3().crossVectors(fw, upR).normalize(), ry = V3().crossVectors(rx, fw);
  c.rig = (x, y, z) => hero.p.clone().addScaledVector(rx, x).addScaledVector(ry, y).addScaledVector(fw, -z);
  c.orbAt = () => { const f = frame(u - .115); return f.p.add(V3(wob(u * 1.4, 21) * 1.3, -.7 + wob(u * 1.7, 22) * .9, 0).applyQuaternion(f.q)); };
  Object.assign(c, s.ctx ? s.ctx(c) : {});
  let b = 0, i = 0; while (i < s.cams.length - 1 && tau >= (b + s.cams[i].b) * BEAT - 1e-6) b += s.cams[i++].b;
  c.camI = i; c.ck = clamp((tau - b * BEAT) / (s.cams[i].b * BEAT)); c.cam = s.cams[i].f(c);
  if (s.panels) c.panelCams = s.panels.cams.map(f => f(c));
  return c;
}
