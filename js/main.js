// The big screen in a browser: loads the picture, runs the rules, waits for phones.
import { Gfx, Levels } from './gfx.js';
import { Stage } from './stage.js';
import { Hud } from './hud.js';
import { Sound } from './sound.js';
import { Session } from './session.js';
import { Host, random } from './link.js';
import { qr } from './qr.js';

const at = new URL('.', location.href.split(/[?#]/)[0]).href, $ = id => document.getElementById(id), Names = ['fastest', 'fast', 'good', 'high', 'best'], fail = e => { console.error(e); $('load').hidden = false; $('load').className = 'bad'; $('say').textContent = e.message || String(e); };
const kept = (() => { try { return JSON.parse(localStorage.wizardDuel || '{}'); } catch { return {}; } })();

async function start() {
  const canvas = $('view'), gfx = new Gfx(canvas), sound = new Sound(at + 'art/'), logo = new Image(); logo.src = at + 'art/logo.webp';
  await Promise.all([gfx.load(at + 'art/', k => { $('bar').style.transform = `scaleX(${k})`; }), document.fonts.load('400 20px "EB Garamond"'), document.fonts.load('700 20px "EB Garamond"'), logo.decode()]);

  // How fine the picture is: by itself it starts high and steps down until it runs smoothly
  const settings = window.settings = {
    hints: kept.hints ?? true, volume: kept.volume ?? 1, muted: kept.muted ?? false, chosen: kept.chosen ?? -1, auto: 3, save() { sound.set(this.muted ? 0 : this.volume); try { localStorage.wizardDuel = JSON.stringify({ hints: this.hints, volume: this.volume, muted: this.muted, chosen: this.chosen }); } catch { } },
    get level() { return this.chosen < 0 ? this.auto : this.chosen; }, quality() { return this.chosen < 0 ? `auto (${Names[this.auto]})` : Names[this.chosen]; }, next() { this.chosen = this.chosen < 0 ? Names.length - 1 : this.chosen - 1; this.save(); fit(); return this.quality(); },
    canFill: !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen), fill() { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else (e.requestFullscreen || e.webkitRequestFullscreen).call(e); },
  };
  const fit = () => { const k = devicePixelRatio || 1; gfx.resize(Math.max(320, Math.round(innerWidth * k)), Math.max(200, Math.round(innerHeight * k)), Math.min(Levels.length - 1, Math.max(0, settings.level))); }; addEventListener('resize', fit); fit(); settings.save();

  const stage = window.stage = new Stage(gfx, (n, v, p) => sound.play(n, v, p)), session = window.session = new Session(m => { stage.hear(m); window.heard?.(m); }), hud = window.hud = new Hud(gfx, stage, $('words'), settings, w => session.command(w)); hud.setLogo(logo);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) stage.calm = .25;
  if (settings.chosen < 0) { settings.auto = Math.min(pace(gfx, stage), +(sessionStorage.wizardDuelMost ?? 4)); fit(); }
  const secret = sessionStorage.wizardDuel ||= random(12), link = window.link = new URL('w/', at) + location.search + '#' + secret; hud.setCode(qr(link));
  const host = window.host = new Host(secret, (id, line) => session.join(id, line), () => { hud.online = host.online; }), born = performance.now();
  setInterval(() => { hud.online = host.online; hud.trouble = host.online || performance.now() - born < 9000 ? '' : navigator.onLine === false ? 'No internet, so no phone can join. You can still watch a demo' : 'Phones cannot reach this page right now. Trying again…'; if (document.hidden) session.update(); }, 500);

  for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => sound.wake(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && session.playing && !session.paused && !session.demo) session.command('pause'); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sessionStorage.wizardDuelMost = Math.max(0, settings.level - 1); fail(new Error('The graphics card stopped for a moment. Starting again…')); setTimeout(() => location.reload(), 1500); });
  let awake; const stayOn = async () => { if (!document.hidden && !awake) try { awake = await navigator.wakeLock?.request('screen'); awake?.addEventListener('release', () => { awake = null; }); } catch { } }; addEventListener('click', stayOn); addEventListener('keydown', stayOn);

  let last = 0, lost = false, slow = 0, seen = 0, before = 0, vain = 0, first = settings.auto; window.frames = { n: 0, ms: 16 };
  const frame = now => {
    if (lost) return; requestAnimationFrame(frame); const real = Math.min(.25, Math.max(.001, (now - last) / 1000)); last = now; hud.silent = !sound.awake;
    try { session.update(); stage.tick(real); hud.draw(real); } catch (e) { lost = true; return fail(e); }
    if (real < .2) { frames.n++; frames.ms += (real * 1000 - frames.ms) * .04; if (++seen > 60) slow = frames.ms > 19.5 ? slow + real : Math.max(0, slow - real);
      if (settings.chosen < 0 && vain < 2 && slow > (session.playing ? 3 : 1.5)) { // too slow: a coarser picture, unless that does not help because the browser itself holds back, as with a low battery
        vain = before && frames.ms > before * .92 ? vain + 1 : 0; before = frames.ms; slow = seen = 0; if (vain === 2) { settings.auto = first; fit(); } else if (settings.auto > 0) { settings.auto--; fit(); } } }
  };
  last = performance.now(); requestAnimationFrame(frame); $('load').classList.add('gone'); setTimeout(() => { $('load').hidden = true; }, 900); window.up = true;
}
/** Draws some pictures as fast as it can, and picks the finest look that leaves time to spare. */
function pace(gfx, stage) { const gl = gfx.gl, dot = new Uint8Array(4), times = [], end = performance.now() + 900; for (let i = 0; i < 24 && performance.now() < end; i++) { const t = performance.now(); stage.tick(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); times.push(performance.now() - t); } const ms = window.pace = times.slice(-8).sort((a, b) => a - b)[Math.min(3, times.length - 1)]; return ms < 5 ? 4 : ms < 12.5 ? 3 : ms < 18 ? 2 : ms < 27 ? 1 : 0; }

// On a phone this page is the wrong one: here is the stage, the phone is the wand
if (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700 && !location.search.includes('anyway')) {
  $('load').className = 'phone'; $('say').textContent = 'Open this page on a computer or a TV. It shows a code there: scan it, and this phone becomes your wand.'; const b = $('share'); b.hidden = false; b.onclick = async () => { const url = at; try { if (navigator.share) await navigator.share({ title: 'Wizard Duel', url }); else { await navigator.clipboard.writeText(url); b.textContent = 'Copied'; } } catch { } };
} else start().catch(fail);
