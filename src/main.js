import { Film } from './film.js';
import { SHOTS, DURATION } from './shots.js';
import { renderScore } from './score.js';
const $ = id => document.getElementById(id), icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { play: 'M6 3l15 9-15 9z', pause: 'M5 3h5v18H5zM14 3h5v18h-5z', on: 'M3 9v6h4l6 5V4L7 9zm13-1v8c2-1 3-2.3 3-4s-1-3-3-4z', off: 'M3 9v6h4l6 5V4L7 9zm12 .4l1.4-1.4 2.1 2.1 2.1-2.1L22 9.4 19.9 11.5 22 13.6 20.6 15l-2.1-2.1L16.4 15 15 13.6l2.1-2.1z', full: 'M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z' };
const COL = ['#ee4f6b', '#f3efe4', '#5fb4ee', '#d8a948', '#7fd0c8', '#fff', '#3a2f66'];

let film, ac, gain, buffer, src, playing = false, muted = false, base = 0, clock0 = 0, idle = 0, started = false, scale = 1, slow = 0, last = 0, title = -1;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
$('cuts').innerHTML = SHOTS.map(s => `<i style="flex:${s.beats};background:${COL[s.style]}" title="${s.name}"></i>`).join('');

const now = () => !playing ? base : base + (ac && src ? ac.currentTime - clock0 : performance.now() / 1000 - clock0);
function start(t) { // the audio clock drives the picture
  stop(); base = t % DURATION; playing = true;
  if (ac && buffer) { src = ac.createBufferSource(); src.buffer = buffer; src.connect(gain); clock0 = ac.currentTime + .04; src.start(clock0, base); } else clock0 = performance.now() / 1000; ui();
}
function stop() { base = Math.max(0, now()); if (src) { try { src.stop(); } catch { } src = null; } playing = false; ui(); }
const seek = t => { t = Math.max(0, Math.min(DURATION - .01, t)); playing ? start(t) : base = t; };
const toggle = () => { if (!started) return; playing ? stop() : start(base); };
function ui() { $('pp').innerHTML = icon(playing ? I.pause : I.play); $('pp').ariaLabel = playing ? 'Pause' : 'Play'; $('mute').innerHTML = icon(muted ? I.off : I.on); $('mute').ariaLabel = muted ? 'Unmute' : 'Mute'; $('full').innerHTML = icon(I.full); }
function mute() { muted = !muted; if (gain) gain.gain.value = muted ? 0 : 1; ui(); }
function jump(d) { const t = now(), i = SHOTS.findLastIndex(s => t >= s.t0 - .01); seek(d < 0 && t - SHOTS[i].t0 > .8 ? SHOTS[i].t0 : (SHOTS[(i + d + SHOTS.length) % SHOTS.length].t0)); }
function full() { const p = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.(); p?.catch?.(() => { }); }
function wake() { idle = performance.now(); if (started) $('bar').classList.add('on'); }

function layout() { // keep the frame between 1:1 and 2.2:1, render at an adaptive scale
  const W = innerWidth, H = innerHeight, a = Math.min(2.2, Math.max(1, W / H)), w = Math.min(W, H * a), h = w / a;
  $('frame').style.width = w + 'px'; $('frame').style.height = h + 'px';
  const k = Math.min(devicePixelRatio || 1, 2) * scale, rh = Math.min(1300, h * k), rw = rh * a; film?.size(Math.max(320, Math.round(rw)), Math.max(200, Math.round(rh)));
}
function adapt(dt) { // drop resolution if the GPU is struggling; never oscillate back up
  if (document.hidden || dt > 3000) return; slow = slow * .93 + Math.min(dt, 60) * .07; if (slow > 24 && scale > .42) { scale *= .82; slow = 14; layout(); }
}
function tick(t) {
  requestAnimationFrame(tick); const dt = t - last; last = t; let T; if (started ? playing : dt > 120) adapt(dt);
  if (!started) { const k = t / 1000 * .32 % 1.75; T = 11.25 + k; } else { T = now(); if (T >= DURATION) { start(0); T = 0; } }
  if (!started && t - (tick.p || 0) < 30) return; tick.p = t;
  if (!playing && started && tick.T === T && tick.f === film.force && tick.s === scale + innerWidth + innerHeight) return; tick.T = T; tick.f = film.force; tick.s = scale + innerWidth + innerHeight;
  const c = film.render(T), o = started ? (c.title || 0) * (1 - (c.fade || 0)) : 0; if (o !== title) { title = o; $('end').style.opacity = o; $('end').style.transform = `translateY(${(1 - o) * 30}px)`; }
  if (started) { if (document.activeElement !== $('seek') || playing) $('seek').value = T / DURATION * 1000; $('seek').ariaValueText = c.shot.name; if (playing && performance.now() - idle > 2200) $('bar').classList.remove('on'); }
}
async function boot() {
  await new Promise(r => setTimeout(r, 40));
  try { film = new Film($('c')); } catch (e) { $('play').hidden = true; $('msg').hidden = false; $('msg').textContent = 'This film needs WebGL 2, which this browser has turned off or does not support.'; console.error(e); return; }
  film.calm = calm.matches; calm.onchange = () => film.calm = calm.matches; layout(); film.render(11.6); film.size(192, 108);
  for (const t of [0, 10.6, 12.8, 15.65, 18.4, 28.8, 33, 42.4, 50.4, 58]) { await new Promise(r => setTimeout(r, 0)); film.render(t); } layout(); film.render(11.6); // warm every program before the first cut
  const P = $('play'); P.textContent = 'Tuning the drums…'; const score = renderScore().then(b => buffer = b).catch(e => console.warn('no audio', e)); requestAnimationFrame(tick); await score;
  P.disabled = false; P.textContent = buffer ? 'Play with sound' : 'Play';
  P.onclick = async () => { try { ac ||= new AudioContext(); gain = ac.createGain(); gain.connect(ac.destination); await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 400))]); if (ac.state !== 'running') ac = null; } catch { ac = null; } started = true; $('poster').hidden = true; $('poster').inert = true; start(0); wake(); };
}
$('pp').onclick = toggle; $('mute').onclick = mute; $('full').onclick = full; $('style').onchange = e => { film.force = +e.target.value; e.target.blur(); };
$('seek').oninput = e => seek(e.target.value / 1000 * DURATION); $('c').onclick = () => { toggle(); wake(); };
addEventListener('pointermove', wake); addEventListener('pointerdown', wake); addEventListener('resize', layout);
addEventListener('keydown', e => { if (!started || e.target.tagName === 'SELECT') return; wake(); const k = e.key; if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); } else if (k === 'ArrowRight') { e.preventDefault(); jump(1); } else if (k === 'ArrowLeft') { e.preventDefault(); jump(-1); } else if (k === 'm') mute(); else if (k === 'f') full(); });
let resume = false; document.addEventListener('visibilitychange', () => { if (document.hidden) { resume = playing; stop(); } else if (resume) start(base); });
ui(); boot();
