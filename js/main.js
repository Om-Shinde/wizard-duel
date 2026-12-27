// The big screen in a browser: loads the picture, runs the rules, waits for phones.
import { Gfx, Levels } from './gfx.js';
import { Stage } from './stage.js';
import { Hud } from './hud.js';
import { Sound } from './sound.js';
import { Session } from './session.js';
import { Host, random } from './link.js';
import { FarHost, FarSession } from './far.js';
import { qr } from './qr.js';

const at = new URL('.', location.href.split(/[?#]/)[0]).href, $ = id => document.getElementById(id), Names = ['lightest', 'fastest', 'fast', 'good', 'high', 'best'], fail = e => { console.error(e); $('load').hidden = false; $('load').className = 'bad'; $('say').textContent = e.message || String(e); };
const kept = (() => { try { return JSON.parse(localStorage.wizardDuel || '{}'); } catch { return {}; } })();

const duel = /^#duel=([\w-]{12,})$/.exec(location.hash)?.[1]; // opened with a friend's invitation
addEventListener('hashchange', () => location.reload());

async function start() {
  document.body.classList.add('stage');
  const canvas = $('view'), gfx = new Gfx(canvas), sound = new Sound(at + 'art/'), logo = new Image(); logo.src = at + 'art/logo.webp';
  await Promise.all([gfx.load(at + 'art/', k => { $('bar').style.transform = `scaleX(${k})`; }), document.fonts.load('400 20px "EB Garamond"'), document.fonts.load('700 20px "EB Garamond"'), logo.decode()]);

  // How fine the picture is: by itself it takes what this computer can draw with time to spare, and steps down when that is still too much
  const settings = window.settings = {
    hints: kept.hints ?? true, volume: kept.volume ?? 1, muted: kept.muted ?? false, chosen: kept.look ?? -1, auto: 4, save() { sound.set(this.muted ? 0 : this.volume); try { localStorage.wizardDuel = JSON.stringify({ hints: this.hints, volume: this.volume, muted: this.muted, look: this.chosen }); } catch { } },
    get level() { return this.chosen < 0 ? this.auto : this.chosen; }, quality() { return this.chosen < 0 ? `auto (${Names[this.auto]})` : Names[this.chosen]; }, next() { this.chosen = this.chosen < 0 ? Names.length - 1 : this.chosen - 1; this.save(); fit(); return this.quality(); },
    canFill: !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen), fill() { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else (e.requestFullscreen || e.webkitRequestFullscreen).call(e); },
  };
  const fit = () => { const k = devicePixelRatio || 1; gfx.resize(Math.max(320, Math.round(innerWidth * k)), Math.max(200, Math.round(innerHeight * k)), Math.min(Levels.length - 1, Math.max(0, settings.level))); }; addEventListener('resize', fit); fit(); settings.save();

  let far = null; // the line to a friend's screen, once there is an invitation
  const stage = window.stage = new Stage(gfx, (n, v, p) => sound.play(n, v, p)), say = m => { stage.hear(m); far?.hear(m); window.heard?.(m); }, session = window.session = duel ? new FarSession(say, duel) : new Session(say), hud = window.hud = new Hud(gfx, stage, $('words'), settings, w => (extra[w] ?? (() => session.command(w)))()); hud.setLogo(logo);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) stage.calm = .25;
  if (settings.chosen < 0) { settings.auto = Math.min(choose(gfx, stage), +(sessionStorage.wizardDuelMost ?? 5)); fit(); }
  const secret = sessionStorage.wizardDuel ||= random(12), link = window.link = new URL('w/', at) + location.search + '#' + secret; hud.setCode(qr(link));
  const about = gfx.gl.getExtension('WEBGL_debug_renderer_info'), name = about ? gfx.gl.getParameter(about.UNMASKED_RENDERER_WEBGL) : ''; hud.crawls = /swiftshader|llvmpipe|software|basic render/i.test(name); // no graphics card at work
  const host = window.host = new Host(secret, (id, line) => session.join(id, line), () => { hud.online = host.online; }), born = performance.now();
  setInterval(() => { hud.online = host.online; $('others').hidden = session.playing; hud.trouble = host.online || performance.now() - born < 9000 ? '' : navigator.onLine === false ? 'No internet, so no phone can join. You can still watch a demo' : 'Phones cannot reach this page right now. Trying again…'; if (document.hidden) session.update(); }, 500);

  // A friend far away: the invitation is a link with a secret of its own, which stays good until this page is closed or the duel is ended
  const news = () => { hud.inviting = !!far; $('news').textContent = far?.here ? 'Your friend is here!' : 'Waiting for your friend to open it…'; if (far?.here && !met) { met = true; hud.tell('Your friend is here'); setTimeout(() => { $('invite').hidden = true; }, 1300); } else if (!far?.here) met = false; };
  const invite = show => { sessionStorage.wizardFar ||= random(12); far = window.far ??= new FarHost(session, sessionStorage.wizardFar, () => news()); $('friend').value = at + location.search + '#duel=' + sessionStorage.wizardFar; $('copy').textContent = 'Copy the link'; $('send').hidden = !navigator.share; news(); if (show) $('invite').hidden = false; };
  const extra = { invite: () => invite(true), endfar: () => { far?.close(); far = window.far = null; delete sessionStorage.wizardFar; news(); }, leave: () => { location.href = at + location.search; } }; let met = false;
  $('friend').onclick = () => $('friend').select(); $('done').onclick = () => { $('invite').hidden = true; }; $('invite').onclick = e => { if (e.target === $('invite')) $('invite').hidden = true; }; $('send').onclick = () => navigator.share({ title: 'Wizard Duel', text: 'I challenge you to a wizard duel. Open this on a computer or a tablet:', url: $('friend').value }).catch(() => {});
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText($('friend').value); } catch { $('friend').select(); document.execCommand('copy'); } $('copy').textContent = 'Copied. Now send it to your friend'; };
  if (!duel && sessionStorage.wizardFar) invite(false); // the page was loaded again: the friend finds it once more
  canvas.onclick = () => {}; // otherwise iPhones do not count a tap on the picture as a click

  for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => sound.wake(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && session.playing && !session.paused && !session.demo) session.command('pause'); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sessionStorage.wizardDuelMost = Math.max(0, settings.level - 1); fail(new Error('The graphics card stopped for a moment. Starting again…')); setTimeout(() => location.reload(), 1500); });
  let awake; const stayOn = async () => { if (!document.hidden && !awake) try { awake = await navigator.wakeLock?.request('screen'); awake?.addEventListener('release', () => { awake = null; }); } catch { } }; addEventListener('click', stayOn); addEventListener('keydown', stayOn);

  let last = 0, lost = false, slow = 0, fresh = 0, before = 0, vain = 0, calm = 0, rises = 0, most = +(sessionStorage.wizardDuelMost ?? 5); window.frames = { n: 0, ms: 16 };
  const frame = now => {
    if (lost) return; requestAnimationFrame(frame); const real = Math.min(.25, Math.max(.001, (now - last) / 1000)); last = now; hud.silent = !sound.awake;
    try { session.update(); stage.tick(real); hud.draw(real); } catch (e) { lost = true; return fail(e); }
    if (real < .25) { frames.n++; frames.ms += (real * 1000 - frames.ms) * .08; fresh += real; if (fresh > .5) slow = frames.ms > 19 ? slow + real : Math.max(0, slow - real * 2); calm = frames.ms < 17.5 && !session.playing ? calm + real : 0; }
    if (settings.chosen < 0 && settings.auto > 0 && vain < 2 && slow > .7) { // too slow: a coarser picture, by two steps when it is far too slow
      vain = before && frames.ms > before * .94 ? vain + 1 : 0; before = frames.ms; slow = fresh = calm = 0; most = Math.max(0, settings.auto - 1);
      if (vain < 2 || gfx.time(stage) > 9) { settings.auto = Math.max(0, settings.auto - (frames.ms > 30 ? 2 : 1)); fit(); frames.ms = 16; } // twice in vain, and drawing is quick: then the browser itself holds back, as on a low battery
    }
    if (settings.chosen < 0 && settings.auto < most && rises < 4 && calm > 4) { calm = fresh = 0; rises++; if (gfx.time(stage) < (settings.auto > 3 ? 4.5 : 6.5)) { settings.auto++; fit(); } } // the graphics card was half asleep when it was measured: a finer picture, only between duels
  };
  last = performance.now(); requestAnimationFrame(frame); $('load').classList.add('gone'); setTimeout(() => { $('load').hidden = true; }, 900); window.up = true;
}
/** Measures a small and a large picture, and picks the finest look that leaves enough time for a fight full of magic. */
function choose(gfx, stage) {
  const size = [gfx.w, gfx.h], at = level => { gfx.resize(...size, level); return [gfx.W * gfx.H, gfx.time(stage, 10)]; }; at(1);
  const [p, few] = at(1); if (few > 18) return 0; const [q, many] = at(4), each = Math.max(0, many - few) / Math.max(1, q - p); window.pace = [few, many];
  for (let l = Levels.length - 1; l > 0; l--) if (few + each * (Math.min(Levels[l].pixels, size[0] * size[1]) - p) < (l > 4 ? 7 : 10)) return l; return 0;
}

// On a phone there is a choice to make: it can be a wand, or the big screen for two other phones
const root = document.documentElement, alone = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
if (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700 && !location.search.includes('anyway')) {
  $('load').className = 'phone'; $('say').textContent = duel ? 'A friend far away challenges you to a duel! Best open this link on a computer or a tablet, and scan the code there with this phone.' : 'What should this phone be?'; $('ways').hidden = false; $('share').classList.toggle('main', !!duel); $('wand').classList.toggle('main', !duel); $('wand').hidden = !!duel; if (duel) { $('ways').prepend($('share')); $('big').querySelector('small').textContent = 'another phone is your wand'; }
  $('wand').onclick = () => { location.href = 'w/' + location.search; };
  $('share').onclick = async () => { const url = duel ? location.href : at; try { if (navigator.share) await navigator.share({ title: 'Wizard Duel', url }); else { await navigator.clipboard.writeText(url); $('share').textContent = 'Copied'; } } catch { } };
  $('big').onclick = async () => { $('ways').hidden = $('tip').hidden = true; $('load').className = ''; $('say').textContent = 'Lighting the braziers…'; try { await (root.requestFullscreen ?? root.webkitRequestFullscreen)?.call(root, { navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { } start().catch(fail); };
  if (window.DeviceMotionEvent?.requestPermission && !root.requestFullscreen && !root.webkitRequestFullscreen && !alone) { $('tip').hidden = false; $('tip').textContent = 'As the big screen without the browser’s buttons: first tap the share button, choose “Add to Home Screen”, and open it from there.'; }
} else start().catch(fail);
