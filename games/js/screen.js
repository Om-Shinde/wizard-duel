// The big screen of the phone games: one code to scan, one lobby, and whichever game the players choose. The phones stay connected from game to game.
import { Host, random } from '../../js/link.js';
import { qr } from '../../js/qr.js';
import { Synth } from './synth.js';
import { West } from './west.js';
import { Band } from './band.js';
import { Dragon, Bomb, Nitro, Party } from './party.js';
import { Smash } from './smash.js';
import { Mouse } from './mouse.js';

const canvas = document.getElementById('view'), g = canvas.getContext('2d'), now = () => performance.now() / 1000, at = new URL('.', location.href.split(/[?#]/)[0]).href;
const Colors = ['#ff6b5e', '#4db8ff', '#ffd23f', '#5fe08a', '#c58bff', '#ff9d3c', '#5ff0e0', '#ff8ad1'], Most = 8;
const Games = [
  { key: 'smash', make: Smash, art: '🔮', name: 'Wizard Smash', say: 'Two teams, one ball. Launch yourself, knock them out, score', who: '1 to 8 players, the computer fills up the teams', color: '#8f7bff' },
  { key: 'west', make: West, art: '🤠', name: 'Wild West duel', say: 'Draw when the bell rings', who: '1 or 2 players, more take turns', color: '#ff9d3c' },
  { key: 'band', make: Band, art: '🎸', name: 'Air band', say: 'No wrong notes, just play', who: '1 to 6 players', color: '#c58bff' },
  { key: 'dragon', make: Dragon, art: '🐉', name: 'Sleeping dragon', say: 'Shake to run, freeze when it looks', who: '1 to 8 players', color: '#5fe08a' },
  { key: 'bomb', make: Bomb, art: '💣', name: 'Hot bomb', say: 'Swing to throw it away', who: '1 to 8 players', color: '#ff6b5e' },
  { key: 'nitro', make: Nitro, art: '🧪', name: 'Nitro', say: 'Do the pose, but gently', who: '1 to 8 players', color: '#5ff0e0' },
  { key: 'party', make: Party, art: '🏆', name: 'Party mix', say: 'Dragon, bomb and nitro for points', who: '1 to 8 players', color: '#ffd23f' },
];

const app = window.app = {
  players: [], synth: new Synth(), W: 1600, H: 900, t: 0, game: null, muted: false, Colors,
  get here() { return this.players.filter(p => !p.away); },
  /** What a phone shows from now on. */
  show(p, page) { p.page = { t: 'show', color: p.color, name: p.name, ...page }; p.link?.send(p.page); },
  fx(p, what) { p.link?.send({ t: 'fx', ...what }); },
  toast(text, s = 2.5) { this.note = { text, till: now() + s }; },
  start(key) { const game = Games.find(x => x.key === key); if (!game || !this.here.length) return this.toast('First join with a phone, or press “Play with the mouse”'); this.game?.stop?.(); this.key = key; this.game = new game.make(this); this.game.start(); },
  menu() { this.game?.stop?.(); this.game = null; this.players = this.players.filter(p => !p.away); for (const p of this.players) lobby(p); },
  /** The way on after a game, on every phone. */
  over(p, page) { this.show(p, { ...page, buttons: [{ do: 'again', say: 'Play again', main: true }, { do: 'menu', say: 'Other games' }] }); },
};
const lobby = p => app.show(p, { art: '', big: 'You are in!', hint: app.here.length < 2 ? 'Friends can join with the same code. Pick a game:' : 'Anyone can pick the game:', across: 2, buttons: Games.map((x, i) => ({ do: 'play ' + x.key, say: x.art + ' ' + x.name, main: !i })) });

const secret = sessionStorage.phoneGames ||= random(12), link = window.link = new URL('p/', at) + location.search + '#' + secret, code = qr(link);
/** Something a player's phone has told. */
const heard = (p, m, age) => {
  if (m.t === 'b') { const [what, which] = String(m.do).split(' '); if (what === 'play' && !app.game) return app.start(which); if (what === 'menu') return app.menu(); if (what === 'again' && app.game?.done) return app.start(app.key); }
  app.game?.hear?.(p, m, Math.min(.4, age ?? p.lag));
};
const host = window.host = new Host(secret, (id, line) => arrive(id, line)), arrive = (id, line) => {
  let p = app.players.find(p => p.id === id); const fresh = !p;
  if (!p) { if (app.players.length >= Most) { const gone = app.players.find(p => p.away); if (!gone || app.game) { line.send({ t: 'show', big: 'Full', hint: 'Eight players are the most' }); return null; } app.players.splice(app.players.indexOf(gone), 1); } const color = Colors.find(c => !app.players.some(p => p.color === c)); p = { id, color, name: 'Player ' + (Colors.indexOf(color) + 1), lag: .05 }; app.players.push(p); }
  p.link = line; p.away = false;
  if (fresh) { app.synth.play('good', .6); if (app.game) { app.show(p, { art: '⏳', big: 'Hello!', hint: 'You are in at the next game' }); app.game.join?.(p); } else for (const q of app.players) lobby(q); } else if (p.page) line.send(p.page); else lobby(p);
  return {
    lag(s) { if (p.link === line) p.lag = s; },
    hear(m, t, age) {
      if (p.link !== line) return;
      if (m.t === 'hi') { if (m.name) { p.name = String(m.name).slice(0, 12); if (p.page) app.show(p, { ...p.page, name: p.name }); } return; }
      heard(p, m, age);
    },
    left() { if (p.link === line) gone(p); },
  };
};
const gone = p => { if (p.away) return; p.away = true; if (app.game) app.game.left?.(p); else { app.players = app.players.filter(q => q !== p); } };
setInterval(() => { for (const p of [...app.players]) if (!p.away && p.link?.silence > 5) gone(p); else if (p.away && p.link?.silence < 2) { p.away = false; } if (document.hidden) app.game?.tick?.(.5); }, 500);

// ---- drawing ----
let k = 1, mouse = null; const spots = [];
const fit = () => { const d = Math.min(2, devicePixelRatio || 1); canvas.width = Math.max(320, innerWidth * d | 0); canvas.height = Math.max(200, innerHeight * d | 0); k = Math.min(canvas.height / 900, canvas.width / 1200); app.W = canvas.width / k; app.H = canvas.height / k; }; addEventListener('resize', fit); fit();
/** Text; o: { size, color, align, weight, max (width), glow } */
g.word = function (text, x, y, { size = 30, color = '#fff', align = 'center', weight = 800, max, glow, shade } = {}) { this.font = `${weight} ${size}px system-ui, sans-serif`; if (max) { const w = this.measureText(text).width; if (w > max) this.font = `${weight} ${size * max / w}px system-ui, sans-serif`; } this.textAlign = align; this.textBaseline = 'middle'; if (glow) { this.shadowColor = glow; this.shadowBlur = size * .6 * k; } if (shade) { this.fillStyle = shade; this.fillText(text, x, y + size * .07); } this.fillStyle = color; this.fillText(text, x, y); this.shadowBlur = 0; };
g.box = function (x, y, w, h, r, fill, line, wide = 2) { this.beginPath(); this.roundRect(x, y, w, h, r); if (fill) { this.fillStyle = fill; this.fill(); } if (line) { this.strokeStyle = line; this.lineWidth = wide; this.stroke(); } };
g.dot = function (x, y, r, fill) { this.beginPath(); this.arc(x, y, Math.max(0, r), 0, 7); this.fillStyle = fill; this.fill(); };
/** Something to click on, drawn by draw(over). */
app.spot = (x, y, w, h, act, draw) => { const over = mouse && mouse[0] > x && mouse[0] < x + w && mouse[1] > y && mouse[1] < y + h; spots.push([x, y, w, h, act]); draw(over); if (over) canvas.style.cursor = 'pointer'; };
app.button = (x, y, w, h, text, act) => app.spot(x, y, w, h, act, over => { g.box(x, y, w, h, 12, over ? '#ffffff38' : '#ffffff1a', '#ffffff40'); g.word(text, x + w / 2, y + h / 2 + 1, { size: h * .42, max: w - 16 }); });
const place = e => [e.clientX / innerWidth * app.W, e.clientY / innerHeight * app.H];
canvas.onpointermove = e => { mouse = place(e); }; canvas.onpointerdown = () => app.synth.wake();
canvas.onclick = e => { const [x, y] = place(e); app.synth.wake(); if (app.game?.click?.(x, y)) return; const s = [...spots].reverse().find(s => x > s[0] && x < s[0] + s[2] && y > s[1] && y < s[1] + s[3]); if (s) { app.synth.play('pop', .5); s[4](); } if (e.pointerType === 'touch') mouse = null; };
const fill = () => { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen ?? d.webkitExitFullscreen).call(d); else (e.requestFullscreen ?? e.webkitRequestFullscreen)?.call(e); };
addEventListener('keydown', e => { app.synth.wake(); if (e.key === 'Escape' && app.game && !document.fullscreenElement) app.menu(); if (e.key === 'f') fill(); if (e.key === 'm') { app.muted = !app.muted; app.synth.mute(app.muted); } });
let lock; addEventListener('click', async () => { if (!lock) try { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch { } });

/** The player with the mouse comes and goes. */
const mice = window.mice = new Mouse(app, canvas, heard), swap = () => {
  if (mice.p && app.players.includes(mice.p)) { app.players = app.players.filter(p => p !== mice.p); mice.p = null; return; }
  if (!arrive('mouse', mice.link)) return app.toast('Eight players are the most'); mice.p = app.players.find(p => p.id === 'mouse'); Object.assign(mice.p, { name: 'Mouse', lag: 0 });
};

function drawLobby(t) {
  const { W, H } = app, sky = g.createLinearGradient(0, 0, W, H); sky.addColorStop(0, '#2a1f4d'); sky.addColorStop(.5, '#1a1630'); sky.addColorStop(1, '#3a1d33'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { const x = (i * 397 + t * (8 + i % 5 * 4)) % (W + 200) - 100, y = H * ((i * .618) % 1) + Math.sin(t * .5 + i) * 22; g.dot(x, y, 18 + i % 6 * 12, Colors[i % 8] + '12'); }
  g.word('PHONE GAMES', 60, 78, { size: 66, align: 'left', weight: 900, shade: '#0008' }); g.word('Your phones are the controllers', 62, 134, { size: 28, align: 'left', weight: 600, color: '#d9d2f2' });
  // the code
  const s = 330, x0 = 60, y0 = 190, n = code.length, c = s / (n + 6); g.box(x0, y0, s, s, 18, '#fff'); g.fillStyle = '#17131f'; code.forEach((row, y) => row.forEach((on, x) => { if (on) g.fillRect(x0 + (x + 3) * c, y0 + (y + 3) * c, c + .4, c + .4); }));
  g.word(host.online ? 'Scan with your phone’s camera' : 'Connecting…', x0 + s / 2, y0 + s + 34, { size: 24, max: s });
  g.word('Up to 8 can join', x0 + s / 2, y0 + s + 66, { size: 20, weight: 600, color: '#cbc3e6' });
  const inn = app.players.includes(mice.p); app.spot(x0, y0 + s + 96, s, 58, swap, over => { g.box(x0, y0 + s + 96, s, 58, 16, over ? '#ffffff38' : '#ffffff1a', inn ? mice.p.color : '#ffffff40'); g.word(inn ? '🖱 Mouse is in. Remove' : '🖱 Play with the mouse', x0 + s / 2, y0 + s + 126, { size: 24, max: s - 24 }); });
  // the games
  const X = 450, w = (W - X - 60 - 2 * 18) / 3, h = 188, wide = W - X - 60; { const q = Games[0]; app.spot(X, 190, wide, 138, () => app.start(q.key), over => { g.box(X, 190, wide, 138, 20, over ? q.color + '80' : q.color + '4a', q.color, 4); g.word(q.art, X + 84, 260, { size: 78 }); g.word(q.name, X + 160, 228, { size: 42, align: 'left', weight: 900 }); g.word(q.say, X + 160, 268, { size: 22, weight: 600, align: 'left', max: wide - 190 }); g.word(q.who, X + 160, 299, { size: 18, weight: 600, align: 'left', color: '#cfc7f0', max: wide - 190 }); g.box(X + wide - 84, 206, 66, 30, 15, '#ffd23f'); g.word('NEW', X + wide - 51, 222, { size: 18, color: '#221a00' }); }); }
  Games.slice(1).forEach((q, i) => card(q, X + i % 3 * (w + 18), 344 + (i / 3 | 0) * (h + 16), w, h, () => app.start(q.key)));
  app.spot(X, 752, wide, 56, () => { location.href = '../'; }, over => { g.box(X, 752, wide, 56, 16, over ? '#8fc7ff3a' : '#8fc7ff1c', '#8fc7ff66'); g.word('⚡ Wizard Duel, the big one with its own code', X + wide / 2, 781, { size: 24, max: wide - 40 }); });
  // who is here
  const ps = app.players, y = H - 58; if (!ps.length) g.word('Nobody here yet', 60, y, { size: 26, align: 'left', color: '#b9b0d8', weight: 600 }); const each = Math.min(190, (W - 120) / Math.max(1, ps.length)); ps.forEach((p, i) => { const x = 60 + i * each; g.box(x, y - 30, each - 12, 60, 30, p.color + '33', p.color); g.word(p.name, x + (each - 12) / 2, y + 1, { size: 26, max: each - 40 }); });
}
const card = (q, x, y, w, h, act) => app.spot(x, y, w, h, act, over => { g.box(x, y, w, h, 20, over ? q.color + '4a' : q.color + '26', q.color + (over ? '' : '88'), 3); g.word(q.art, x + w / 2, y + 52, { size: 56 }); g.word(q.name, x + w / 2, y + 108, { size: 29, max: w - 30 }); g.word(q.say, x + w / 2, y + 139, { size: 19, weight: 600, color: '#e9e4f8', max: w - 30 }); g.word(q.who, x + w / 2, y + 166, { size: 17, weight: 600, color: '#bdb4d8', max: w - 30 }); });

let last = now(); window.frames = { n: 0 };
const frame = () => {
  requestAnimationFrame(frame); const t = now(), dt = Math.min(.1, t - last); last = t; app.t = t; frames.n++; spots.length = 0; canvas.style.cursor = '';
  g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1;
  try { mice.tick(dt); if (app.game) { app.game.tick?.(dt); app.game?.draw(g, app.W, app.H, t); } if (!app.game) drawLobby(t); } catch (e) { console.error(e); const o = document.getElementById('oops'); o.hidden = false; o.textContent = 'Something went wrong: ' + e.message; setTimeout(() => { o.hidden = true; }, 5000); app.menu(); }
  g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1;
  mice.draw(g, app.W, app.H); if (!app.game) mice.box.hidden = true;
  if (app.game) app.button(app.W - 130, 16, 114, 40, 'Menu', () => app.menu());
  if (!app.synth.awake) { g.box(app.W / 2 - 190, 14, 380, 46, 23, '#ffd23f'); g.word('Click here once to turn on the sound', app.W / 2, 38, { size: 20, color: '#221a00' }); }
  if (app.note && app.note.till > t) { g.box(app.W / 2 - 300, app.H - 150, 600, 58, 29, '#000b'); g.word(app.note.text, app.W / 2, app.H - 120, { size: 25, max: 560 }); }
};
frame(); window.up = true;
