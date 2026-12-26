// What only the browser version's wand has: it reads the code on the big screen by itself, and shows iPhones the way to a full screen.
// iPhones let no web page hide the browser's buttons, but a page that was put on the home screen opens without any. It then has to find the big screen itself.
const root = document.documentElement, $ = id => document.getElementById(id);
export const alone = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches; // opened from the home screen
const iPhone = !!window.DeviceMotionEvent?.requestPermission && !root.requestFullscreen && !root.webkitRequestFullscreen, code = () => location.hash.slice(1);
const Share = '<svg viewBox="0 0 24 28"><path d="M12 18V3M7 8l5-5 5 5M8 12H4v13h16V12h-4"/></svg>', Plus = '<svg viewBox="0 0 24 28"><rect x="2" y="4" width="20" height="20" rx="4"/><path d="M12 9v10M7 14h10"/></svg>';

document.head.insertAdjacentHTML('beforeend', `<style>
  .cover { position: fixed; inset: 0; z-index: 5; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: max(20px, env(safe-area-inset-top)) 22px max(20px, env(safe-area-inset-bottom)); text-align: center; background: radial-gradient(ellipse at 50% 30%, #16224f, #070a1c 70%); }
  .cover p { color: #fff; font-size: 22px; max-width: 350px; } .cover ol { margin: 0; padding: 0; list-style: none; display: grid; gap: 12px; width: 100%; max-width: 380px; text-align: left; font-size: 21px; line-height: 1.25; }
  .cover li { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid #b98a4d88; border-radius: 10px; background: #0b1030cc; } .cover li svg, .cover li img { width: 34px; height: 38px; margin: auto; stroke-width: 2; color: var(--gold); } .cover li img { width: 46px; height: 46px; border-radius: 11px; }
  .cover button, .cover label { width: 100%; max-width: 380px; height: 56px; border: 1px solid #c98f45; border-radius: 9px; background: #0b1030; color: #fff6e2; font: 22px/54px Book, Georgia, serif; } .cover button.main { background: linear-gradient(#f4cf87, #c98f45); color: #2b1503; font-weight: 700; text-shadow: none; } .cover label { width: auto; border: 0; background: none; color: var(--gold); text-decoration: underline; }
  #eye { position: relative; width: min(82vw, 46vh, 400px); aspect-ratio: 1; border-radius: 14px; overflow: hidden; background: #03050f; border: 2px solid #c98f45; box-shadow: 0 0 34px #ffae3b44; } #eye video { width: 100%; height: 100%; object-fit: cover; } #eye::after { content: ''; position: absolute; inset: 13%; border: 3px solid #ffd98fcc; border-radius: 12px; animation: seek 1.6s ease-in-out infinite alternate; } @keyframes seek { to { inset: 9%; opacity: .5; } }
  #again { position: fixed; z-index: 4; left: 14px; right: 14px; bottom: max(18px, env(safe-area-inset-bottom)); height: 58px; border: 1px solid #c98f45; border-radius: 9px; background: linear-gradient(#f4cf87, #c98f45); color: #2b1503; font: 700 23px Book, Georgia, serif; }
  html.lost #low { display: none; }
  html.tabs #low { bottom: 34px; } /* away from the browser's own buttons */
</style>`);
if (iPhone && !alone) root.classList.add('tabs');

const cover = html => { const e = document.createElement('div'); e.className = 'cover'; e.innerHTML = html; document.body.append(e); return e; };

/** How to get rid of the browser's buttons on an iPhone. */
export function guide() {
  const e = cover(`<h2>Play full screen</h2><p>Put the wand on your home screen once. It then opens without the browser’s buttons.</p>
    <ol><li>${Share}<span>Tap the share button beside the address. In Safari it can hide behind •••</span></li><li>${Plus}<span>Choose “Add to Home Screen”, then “Add”</span></li><li><img src="../art/wand-180.png" alt=""><span>Open “Wizard Wand” from the home screen and scan the code from there</span></li></ol><button class="main">Got it</button>`);
  e.querySelector('button').onclick = () => e.remove();
}

/** The secret in the big screen's code, or null when this is some other code. */
export function secretIn(text) { try { const u = new URL(text), here = new URL('.', location.href); return u.origin === here.origin && u.pathname === here.pathname && /^#[\w-]{12,}$/.test(u.hash) ? u.hash.slice(1) : null; } catch { return null; } }

let reader; const ready = () => reader ??= new Promise((yes, no) => { const s = document.createElement('script'); s.src = new URL('jsQR.js', import.meta.url); s.onload = () => yes(window.jsQR); s.onerror = no; document.head.append(s); });
/** Looks through the camera for the code. Gives its secret, or null when the player gives up. */
export function scan() {
  return new Promise(done => {
    const e = cover('<h2>Scan the code</h2><div id="eye"><video playsinline muted autoplay></video></div><p>Point the camera at the code on the big screen</p><label>Take a photo of it instead<input type="file" accept="image/*" capture="environment" hidden></label><button>Not now</button>');
    const video = e.querySelector('video'), text = e.querySelector('p'), pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); let stream, over = false;
    const end = secret => { if (over) return; over = true; stream?.getTracks().forEach(t => t.stop()); e.remove(); if (secret) navigator.vibrate?.(40); done(secret); };
    /** Reads the middle of a picture, w by h, made size dots wide. */
    const look = async (picture, w, h, size, all = false) => {
      const read = await ready(), side = Math.min(w, h), [cw, ch] = all ? [w, h] : [side, side], k = Math.min(1, size / Math.max(cw, ch)), c = pen.canvas; c.width = Math.round(cw * k); c.height = Math.round(ch * k); pen.drawImage(picture, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, c.width, c.height);
      const found = read(pen.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' }); if (!found?.data) return false;
      const secret = secretIn(found.data); if (secret) end(secret); else text.textContent = 'That is another code. Look for the one on the scroll, on the big screen'; return true;
    };
    e.querySelector('button').onclick = () => end(null);
    e.querySelector('input').onchange = async ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; text.textContent = 'Reading the photo…'; try { const p = await createImageBitmap(f); for (const size of [1000, 1600, 600]) if (over || await look(p, p.width, p.height, size, true)) return; } catch { } if (!over) text.textContent = 'No code to be seen there. Go a little closer and try again'; };
    (async () => {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }); } catch { if (!over) { e.querySelector('#eye').hidden = true; text.textContent = 'This page may not use the camera. Take a photo of the code on the big screen instead'; } return; }
      if (over) return stream.getTracks().forEach(t => t.stop());
      video.srcObject = stream; video.play().catch(() => {});
      while (!over) { if (video.videoWidth && !document.hidden) try { await look(video, video.videoWidth, video.videoHeight, 560); } catch { } await new Promise(r => setTimeout(r, 90)); }
    })();
  });
}

const store = { get() { try { const [s, t] = (localStorage.duelLast ?? '').split('|'); return s && Date.now() - t < 3 * 3600e3 ? s : null; } catch { return null; } }, set(s) { try { localStorage.duelLast = s + '|' + Date.now(); } catch { } } };
const use = secret => history.replaceState(null, '', location.pathname + location.search + '#' + secret);
/** Makes sure that there is a big screen to connect to: from the address, the one from a moment ago, or a new one through the camera. */
export async function find() {
  if (code().length < 9 && store.get()) use(store.get());
  while (code().length < 9) { const s = await scan(); if (s) use(s); else await new Promise(r => offer('Scan the code', r)); }
}
function offer(label, then) { if ($('again')) return; const b = document.createElement('button'); b.id = 'again'; b.textContent = label; b.onclick = () => { withdraw(); then(); }; document.body.append(b); root.classList.add('lost'); }
const withdraw = () => { $('again')?.remove(); root.classList.remove('lost'); };

/** Watches over the line to the big screen: line() gives it as it is now. When it stays away, another code can be scanned. */
export function watch(line) {
  let away = 0; setInterval(() => {
    if (!$('start').hidden || code().length < 9 || document.querySelector('.cover')) return;
    if (line()?.readyState === 1) { away = 0; store.set(code()); withdraw(); return; }
    if (++away === 5) offer('Scan the code again', async () => { const s = await scan(); away = 0; if (s) { use(s); line()?.close(); } });
  }, 1000);
}

/** The first page: what the button says, and the way to a full screen. */
export function welcome() {
  const main = document.querySelector('#start button.main'); if (code().length < 9) main.textContent = store.get() ? 'Pick up the wand' : 'Scan the code';
  if (iPhone && !alone) { const b = document.createElement('button'); b.type = 'button'; b.className = 'plate'; b.id = 'whole'; b.textContent = 'Play full screen'; b.onclick = guide; main.after(b); }
}
