// DinoPixel - dibujo: fondo, zonas, jugador, obstáculos, fuente pixel y textos.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- draw ---------- */
const tintCache = {};
let tintIds = 0;
function tint(img, color) {
  const key = (img.tintId = img.tintId || ++tintIds) + color;
  let c = tintCache[key];
  if (!c) {
    const keys = Object.keys(tintCache);
    if (keys.length > 160) keys.forEach((k) => delete tintCache[k]);
    c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    tintCache[key] = c;
  }
  return c;
}

// Record ghost: a pale silhouette of your animal running where your record ends (8.3 px per point at x1 points)
const ghostCache = new WeakMap();
function ghostImg(img) {
  let c = ghostCache.get(img);
  if (!c) {
    c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    ghostCache.set(img, c);
  }
  return c;
}
// In a duel it is your rival's animal instead, where their run ended.
const ghostX = (pts = duel ? duel.score : hi) => PX + (pts - score) / (0.12 * (animal.id === 'peng' ? 1.5 : 1));
function drawGhost() {
  if (state !== 'running' || runMode === 'zen' || !(duel || hi > 0)) return;
  const x = ghostX();
  if (x > W + 60 || x < -60) return;
  const lk = duel ? { pad: 0, frames: duel.animal.frames } : lookOf(animal), f = Math.floor(animT / 40) % 2;
  ctx.globalAlpha = 0.35;
  blit(ghostImg(lk.frames[f]), Math.round(x), GROUND - (SP + lk.pad) * S, SP * S, (SP + lk.pad) * S);
  ctx.globalAlpha = 0.7;
  if (x > PX + 30) pixText(duel ? duel.name : L('RÉCORD', 'RECORD'), Math.round(x) + SP * S / 2, GROUND - (SP + lk.pad) * S - 16, 2, 'center', duel ? '#ffd23f' : '#ffffff', !!duel);
  ctx.globalAlpha = 1;
}
function drawPlayer() {
  if (P.inv > 0 && !portal && Math.floor(P.inv / 5) % 2 === 0) return;     // blink while invulnerable
  const run = Math.floor(animT / 40) % 2;   // one step every 40 px of travel: ~6 frames at start, ~3 at top speed
  const f = P.h > 0 || P.fly > 0 || state !== 'running' ? 0 : run;
  const lk = lookOf(animal);                                  // colour skin + hat from the shop
  let frames = lk.frames;
  if (lk.framesUp && state === 'running') {
    // wings: slow flap with the steps on the ground, quick flap in the air, slower and wider while gliding
    const gliding = animal.id === 'chick' && jumpHeld && P.vy < 0;
    const up = P.h > 0 ? Math.floor(flapT / (gliding ? 7 : 4)) % 2 : Math.floor(animT / 20) % 2;
    if (up) frames = lk.framesUp;
  }
  // frog: when the super jump is ready, a yellow bar and sparkles appear above it
  const frogReady = animal.id === 'frog' && state === 'running' && P.h === 0 && P.charge >= FROG_READY;
  const jx = 0;
  if (P.dodge > 0) ctx.globalAlpha = 0.55;                      // fox dodging: ghostly
  if (P.fly > 0) {                                              // riding the rocket, with its flame
    const y = GROUND - P.h - 6, n = 10 + Math.floor(flapT / 3) % 3 * 5;
    ctx.fillStyle = '#ff8a1a'; ctx.fillRect(PX - n, y + 6, n, 9);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(PX - Math.round(n * 0.6), y + 9, Math.round(n * 0.6), 3);
    blit(RIDE_IMG, PX, y, 48, 21);
  }
  if (starT > 0 && state === 'running' && (starT > 90 || Math.floor(starT / 8) % 2)) {   // star: sparkles circle around you (they blink when it runs out)
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 6; i++) { const a = flapT / 14 + i * Math.PI / 3; ctx.fillRect(Math.round(PX + 23 + Math.cos(a) * 36), Math.round(GROUND - P.h - 26 + Math.sin(a) * 30), 4, 4); }
  }
  if (P.ball > 0 && lk.ball && state === 'running') {              // hedgehog: rolled up, spinning
    const n = Math.floor(flapT / 3), c = Math.round(GROUND - P.h - 13 * S / 2);
    ctx.save(); ctx.translate(PX + 24, c); ctx.rotate((n >> 1) % 4 * Math.PI / 2); blit(lk.ball[n % 2], -13 * S / 2, -13 * S / 2, 13 * S, 13 * S); ctx.restore();
  } else blit(frames[f], PX + jx, GROUND - P.h - (SP + lk.pad) * S, SP * S, (SP + lk.pad) * S);
  ctx.globalAlpha = 1;
  if ((animal.id === 'fox' || animal.id === 'rhino') && state === 'running') {   // fox, rhino: orange bar = dodge / charge ready, white bar = recharging
    const left = animal.id === 'fox' ? P.foxCd / FOX_CD : P.ramCd / RAM_CD;
    const top = GROUND - P.h - 48 - 12;
    ctx.fillStyle = '#1b1b2b'; ctx.fillRect(PX + 11, top - 1, 26, 6);
    ctx.fillStyle = left > 0 ? '#ffffff' : '#ff8a2a';
    ctx.fillRect(PX + 12, top, Math.round(24 * (1 - Math.max(0, left))), 4);
  }
  if (animal.id === 'roo' && state === 'running' && (P.hops || P.land > 0)) {   // kangaroo: how high the bounce goes, 1 to 3
    const top = GROUND - P.h - 48 - 12;
    HOPS.forEach((_, i) => { ctx.fillStyle = '#1b1b2b'; ctx.fillRect(PX + 14 + i * 9, top - 1, 8, 8); ctx.fillStyle = i <= P.hops ? '#ffd23f' : '#5a5f7a'; ctx.fillRect(PX + 15 + i * 9, top, 6, 6); });
  }
  if (P.tired > 0 && P.ball <= 0 && state === 'running') {   // hedgehog: the ball smashed nothing, getting ready again
    const top = GROUND - P.h - 48 - 8;
    ctx.fillStyle = '#1b1b2b'; ctx.fillRect(PX + 11, top - 1, 26, 6);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(PX + 12, top, Math.round(24 * (1 - P.tired / BALL_REST)), 4);
  }
  if (frogReady) {                                                // super jump ready: yellow bar + blinking sparkles
    const top = GROUND - 48 - 12;
    ctx.fillStyle = '#1b1b2b'; ctx.fillRect(PX + 11, top - 1, 26, 6);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(PX + 12, top, 24, 4);
    if (Math.floor(flapT / 6) % 2 === 0) {
      ctx.fillStyle = '#ffd23f';
      [[-6, 10], [52, 6], [-2, -8], [48, -10]].forEach(([dx, dy]) => ctx.fillRect(PX + dx, top + 12 + dy, 3, 3));
    }
  }
}

const COINS = HALLOWEEN ? CANDY_IMGS : NEWYEAR ? GRAPE_IMGS : CHRISTMAS ? GIFT_IMGS : COIN_IMGS;
function drawItems() {
  items.forEach((it) => {
    const y = GROUND + it.dy;
    if (it.kind === 'coin') blit(COINS[Math.floor(flapT / 10) % 2], Math.round(it.x), Math.round(y), it.w, it.h);
    else {
      const bob = Math.round(Math.sin(flapT / 10) * 3);            // power-ups float up and down
      blit(POWER_IMGS[it.kind], Math.round(it.x), Math.round(y) + bob, it.w, it.h);
    }
  });
}
function drawBirdWarnings() {                                     // aviator goggles: a blinking "!" at the edge for birds still off screen
  if (gear !== 'goggles' || state !== 'running' || Math.floor(flapT / 8) % 2) return;
  obstacles.forEach((o) => { if (o.type === 'bird' && o.x > W - 4) pixText('!', W - 14 - insetR, GROUND + o.dy + 4, 3, 'right', '#ff4d4d'); });
}
function drawShieldBubble() {
  if (P.shield <= 0 || state !== 'running') return;
  const cx = PX + 24, cy = GROUND - P.h - 24, r = 34;
  ctx.globalAlpha = 0.45; ctx.fillStyle = '#4fc3f7';
  for (let a = 0; a < Math.PI * 2; a += 0.16) ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 3, 3);
  ctx.globalAlpha = 1;
}
function drawObstacles() {
  obstacles.forEach((o) => {
    if (o.type === 'bird') {
      blit((o.swoop ? swoopImgs : HALLOWEEN ? (night > 0.5 ? batNightImgs : batImgs) : birdImgs)[o.f || 0], Math.round(o.x), GROUND + o.dy, o.w, o.h);
    } else if (o.type === 'pit') {                          // a hole in the ground: dark inside (lava in the volcano), with bright edges
      const x = Math.round(o.x), g = col('ground'), deep = H - GROUND;
      ctx.fillStyle = mix(g, '#05050c', 0.85); ctx.fillRect(x, GROUND, o.w, deep);
      ctx.fillStyle = mix(g, '#05050c', 0.6); ctx.fillRect(x, GROUND, 6, deep); ctx.fillRect(x + o.w - 6, GROUND, 6, deep);
      if (o.zone === 'volcano') { ctx.fillStyle = '#ff6a2a'; ctx.fillRect(x + 6, H - 14, o.w - 12, 14); ctx.fillStyle = '#ffd23f'; for (let i = 0; i < o.w - 20; i += 14) ctx.fillRect(x + 8 + i, H - 14 + (Math.floor(flapT / 12) + i) % 3 * 3, 6, 2); }
      ctx.fillStyle = mix(g, '#ffffff', 0.8); ctx.fillRect(x - 4, GROUND, 4, 12); ctx.fillRect(x + o.w, GROUND, 4, 12);
    } else if (o.type === 'drop') {                         // a falling rock and its shadow, which grows as it comes down
      const k = Math.max(0, Math.min(1, 1 + (o.dy - 2 + o.h) / GROUND)), w = Math.round(18 + 24 * k);
      if (!o.landed) { ctx.fillStyle = '#000000'; ctx.globalAlpha = 0.3 + 0.35 * k; ctx.fillRect(Math.round(o.x + o.w / 2 - w / 2), GROUND + 1, w, 5); ctx.fillRect(Math.round(o.x + o.w / 2 - w / 2) + 4, GROUND - 1, w - 8, 9); ctx.globalAlpha = 1; ctx.fillStyle = Math.floor(flapT / 6) % 2 ? '#ff4d4d' : '#ffd23f'; ctx.fillRect(Math.round(o.x + o.w / 2 - w / 2) - 4, GROUND, 4, 6); ctx.fillRect(Math.round(o.x + o.w / 2 - w / 2) + w, GROUND, 4, 6); }   // (blinking marks: a shadow alone gets lost at night)
      blit(OBST[o.look || 'rock'], Math.round(o.x), Math.round(GROUND + o.dy), o.w, o.h);
    } else if (o.type === 'shot') drawShot(o);
    else if (o.type === 'mover') {
      blit(MOVERS[o.kind].imgs[Math.floor(flapT / 6) % 2], Math.round(o.x), Math.round(GROUND + o.dy), o.w, o.h);
    } else {
      o.parts.forEach((p) => {
        const w = 10 * p.k, h = 13 * p.k;
        blit(OBST[p.kind] || cactusImg, Math.round(o.x + p.dx), GROUND + 2 - h, w, h);
      });
    }
  });
}

// 5x7 pixel font (A-Z, 0-9 and a little punctuation), drawn with plain fillRects so it stays crisp
const F = (s) => s.split('/').map((r) => parseInt(r, 2));
const FONT = {
  A: F('01110/10001/10001/11111/10001/10001/10001'), B: F('11110/10001/10001/11110/10001/10001/11110'),
  C: F('01110/10001/10000/10000/10000/10001/01110'), D: F('11110/10001/10001/10001/10001/10001/11110'),
  E: F('11111/10000/10000/11110/10000/10000/11111'), F: F('11111/10000/10000/11110/10000/10000/10000'),
  G: F('01110/10001/10000/10111/10001/10001/01111'), H: F('10001/10001/10001/11111/10001/10001/10001'),
  I: F('01110/00100/00100/00100/00100/00100/01110'), J: F('00111/00010/00010/00010/00010/10010/01100'),
  K: F('10001/10010/10100/11000/10100/10010/10001'), L: F('10000/10000/10000/10000/10000/10000/11111'),
  M: F('10001/11011/10101/10101/10001/10001/10001'), N: F('10001/11001/10101/10011/10001/10001/10001'),
  O: F('01110/10001/10001/10001/10001/10001/01110'), P: F('11110/10001/10001/11110/10000/10000/10000'),
  Q: F('01110/10001/10001/10001/10101/10010/01101'), R: F('11110/10001/10001/11110/10100/10010/10001'),
  S: F('01111/10000/10000/01110/00001/00001/11110'), T: F('11111/00100/00100/00100/00100/00100/00100'),
  U: F('10001/10001/10001/10001/10001/10001/01110'), V: F('10001/10001/10001/10001/10001/01010/00100'),
  W: F('10001/10001/10001/10101/10101/11011/10001'), X: F('10001/10001/01010/00100/01010/10001/10001'),
  Y: F('10001/10001/01010/00100/00100/00100/00100'), Z: F('11111/00001/00010/00100/01000/10000/11111'),
  0: F('01110/10001/10011/10101/11001/10001/01110'), 1: F('00100/01100/00100/00100/00100/00100/01110'),
  2: F('01110/10001/00001/00010/00100/01000/11111'), 3: F('11110/00001/00001/01110/00001/00001/11110'),
  4: F('00010/00110/01010/10010/11111/00010/00010'), 5: F('11111/10000/11110/00001/00001/10001/01110'),
  6: F('00110/01000/10000/11110/10001/10001/01110'), 7: F('11111/00001/00010/00100/01000/01000/01000'),
  8: F('01110/10001/10001/01110/10001/10001/01110'), 9: F('01110/10001/10001/01111/00001/00010/01100'),
  '.': F('00000/00000/00000/00000/00000/01100/01100'), ':': F('00000/01100/01100/00000/01100/01100/00000'),
  '!': F('00100/00100/00100/00100/00100/00000/00100'), '-': F('00000/00000/00000/11111/00000/00000/00000'),
  '#': F('01010/01010/11111/01010/11111/01010/01010'),
  '/': F('00001/00010/00010/00100/01000/01000/10000'),
  '+': F('00000/00100/00100/11111/00100/00100/00000'),
  ',': F('00000/00000/00000/00000/00110/00100/01000'), '?': F('01110/10001/00001/00110/00100/00000/00100'),
};
// Accents are drawn as extra cells above a base letter (acute, tilde, diaeresis), so á é í ó ú ñ ü all work.
const MARKS = {
  '\u0301': [[3, -2], [2, -1]],                       // acute
  '\u0303': [[1, -1], [2, -2], [3, -2], [4, -1]],     // tilde
  '\u0308': [[1, -2], [3, -2]],                       // diaeresis
};
function glyphs(str) {
  const out = [];
  for (const c of str.toUpperCase().normalize('NFD')) {
    if (c >= '\u0300' && c <= '\u036f') { if (out.length) out[out.length - 1].m = c; }
    else out.push({ c, m: null });
  }
  return out;
}
// y is the top of the text (accents rise 2 cells above it); s is the pixel size in logical px
const textBoxes = [];                                    // what was drawn this frame: { t, x, w, y, h }
// Centered text that must fit between the notches: if it is too wide it wraps onto two lines (or shrinks as a last resort).
// Returns the height used, so callers can stack lines.
let dryText = false;                                     // measure only: pixText draws nothing (used to lay out stacks of lines)
function pixFit(str, y, s, color, left = insetL + 12, right = W - insetR - 12) {
  const cx = (left + right) / 2, maxW = right - left;
  const width = (t, k) => [...t.normalize('NFC')].length * 6 * k - k;
  if (width(str, s) <= maxW) { pixText(str, cx, y, s, 'center', color); return 7 * s + 6; }
  const words = str.split(' ');
  let best = null;
  for (let i = 1; i < words.length; i++) {                // most balanced split into two lines
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const m = Math.max(width(a, s), width(b, s));
    if (!best || m < best.m) best = { a, b, m };
  }
  if (best && best.m <= maxW) {
    pixText(best.a, cx, y, s, 'center', color);
    pixText(best.b, cx, y + 7 * s + 6, s, 'center', color);
    return 2 * (7 * s + 6);
  }
  pixText(str, cx, y, Math.max(1, s - 1), 'center', color);    // a single huge word: shrink
  return 7 * Math.max(1, s - 1) + 6;
}
function pixText(str, x, y, s, align = 'left', color = '#fff', shadow = true) {
  const gl = glyphs(str);
  const w = gl.length * 6 * s - s;
  const x0 = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  y = Math.round(y);
  if (dryText) return w;
  textBoxes.push({ t: str, x: x0, w, y, h: 7 * s });
  const pass = (ox, oy, c) => {
    ctx.fillStyle = c;
    gl.forEach(({ c: ch, m }, i) => {
      const g = FONT[ch];
      const gx = x0 + ox + i * 6 * s;
      if (g) {
        for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) {
          if (g[r] & (16 >> b)) ctx.fillRect(gx + b * s, y + oy + r * s, s, s);
        }
      }
      if (m && MARKS[m]) MARKS[m].forEach(([mx, my]) => ctx.fillRect(gx + mx * s, y + oy + my * s, s, s));
    });
  };
  if (shadow) pass(s, s, 'rgba(0,0,0,.55)');
  pass(0, 0, color);
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
function drawHUD() {
  const c = maze || darkness() > 0.4 ? '#e8e8ff' : col('hud');
  const blink = flash > 0 && Math.floor(flash / 7) % 2 === 0;
  ctx.globalAlpha = 0.6;
  pixText('HI ' + pad(hi), W - 86 - insetR, 12, 2, 'right', c, false);
  ctx.globalAlpha = 1;
  if (!blink) pixText(pad(score), W - 12 - insetR, 12, 2, 'right', c, false);
  let coinsLeft = W - insetR - 12;
  if (state === 'running' || state === 'over') {                   // coins this run / coins that came by, under the score
    const t = coinsRun + '/' + (coinsRun + coinsMissed), w = t.length * 12 - 2;
    pixText(t, W - 12 - insetR, 32, 2, 'right', '#ffd23f', false);
    blit(COINS[0], W - 12 - insetR - w - 18, 32, 14, 14);
    coinsLeft = W - 12 - insetR - w - 18;
  }
  // status (shield, magnet, combo): centred rows between the pause button and the right column, never on top of it.
  // Items that don't fit on the top row go to the next one (next to the coins), then to a full-width third row.
  const items = [];
  if (P.shield > 0) items.push([L('Escudo', 'Shield') + (P.shield > 1 ? ' x' + P.shield : ''), '#4fc3f7']);
  if (magnetT > 0 && state === 'running') items.push([L('Imán ', 'Magnet ') + Math.ceil(magnetT / 60), '#e53935']);
  if (state === 'running') [[P.fly, ROCKET_IMG, '#ff8a1a'], [starT, STAR_IMG, '#ffd23f'], [slowT, CLOCK_IMG, '#b39ddb']].forEach(([v, img, cl]) => { if (v > 0) items.push([String(Math.ceil(v / 60)), cl, img]); });   // icon + seconds left
  if (combo >= 3 && state === 'running') items.push(['Combo ' + combo + (comboMult() > 1 ? ' x' + comboMult() : ''), comboMult() > 2 ? '#ff8a1a' : comboMult() > 1 ? '#ffd23f' : c]);
  const hiLeft = W - 86 - insetR - 94, rows = [[12, hiLeft - 12], [32, coinsLeft - 12], [52, W - insetR - 12]];
  const tw = (t) => [...t.normalize('NFC')].length * 12 - 2, GAP = 18;
  const iw = (it) => tw(it[0]) + (it[2] ? 20 : 0);
  if (evt && evt.warn <= 0 && state === 'running') items.push([EV_KINDS[evt.kind].name + ' ' + Math.ceil(evt.t / 60), '#ff9bd0']);
  if (maze) items.length = 0;                                      // the maze shows its clock there
  let bottom = 26;
  for (const [y, right] of rows) {
    if (!items.length) break;
    const row = [];
    let w = 0;
    while (items.length && w + (row.length ? GAP : 0) + iw(items[0]) <= right - hudLeft) { w += (row.length ? GAP : 0) + iw(items[0]); row.push(items.shift()); }
    let x = (hudLeft + right) / 2 - w / 2;
    row.forEach(([t, col, img]) => { if (img) { blit(img, x, y - 1, 16, 16); x += 20; } pixText(t, x, y, 2, 'left', col); x += tw(t) + GAP; });
    if (row.length) bottom = y + 14;
  }
  return Math.max(52, hudBottom + 6, bottom);                     // where in-run messages may start: below the pause button and the coins
}
// left edge of the HUD: right of the pause button (measured in logical px; it can be wider than the notch margin)
let hudLeft = 12, hudBottom = 0;
function measureHud() {
  const b = $('pause-btn').getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  hudLeft = Math.max(insetL + 12, b.width ? Math.ceil(b.right * dpr / K) + 10 : 0);
  hudBottom = b.height ? Math.ceil((b.bottom + 8) * dpr / K) : 0;   // + the button's bevel shadow
}
// a stack of centred lines that always fits on screen: it moves up, then shrinks the title, if it would run off the bottom
function stackLines(lines, y0, top) {
  const measure = () => { dryText = true; const h = lines.reduce((a, l) => a + pixFit(l.t, 0, l.s) + (l.gap || 0), 0); dryText = false; return h; };
  let h = measure();
  const big = lines.find((l) => l.s > 3);
  if (y0 + h > H - 6 && big) { big.s = 3; h = measure(); }
  let y = Math.max(top, Math.min(y0, H - 6 - h));
  lines.forEach((l) => { y += pixFit(l.t, y, l.s, l.c) + (l.gap || 0); });
}

function drawSnow() {                                            // Christmas: flakes drift down and left with the run
  ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85;
  const v = state === 'running' && !paused ? speed : 0;
  snow.forEach((f) => {
    if (!paused) { f.y += f.v; f.x -= v * 0.3 + Math.sin(f.y / 30 + f.p) * 0.4; f.p += 0.01; }
    if (f.y > GROUND) { f.y = -4; f.x = rnd(0, W + 200); }
    if (f.x < -4) f.x += W + 8;
    ctx.fillRect(Math.round(f.x), Math.round(f.y), 3, 3);
  });
  ctx.globalAlpha = 1;
}
// Lap weather (see LAPS in engine.js). Fog hides the far side of the stage, wind draws streaks, the storm brings rain and soft lightning.
const drops = Array.from({ length: 70 }, () => ({ x: rnd(0, 1400), y: rnd(0, 400), v: rnd(7, 11) }));
let boltT = 0, nextBolt = 300;
function drawFog() {
  ctx.fillStyle = mix(col('skyB'), night > 0.5 ? '#8a90b0' : '#ffffff', 0.45);
  const x0 = Math.round(W * 0.55), top = 0.72 + 0.1 * Math.sin(flapT / 90);   // it breathes a little
  for (let x = x0; x < W; x += 8) { ctx.globalAlpha = top * Math.min(1, (x - x0) / (W - x0) * 1.25); ctx.fillRect(x, 0, 8, GROUND); }
  ctx.globalAlpha = 1;
}
function drawWind() {
  const g = gust();
  if (g <= 0) return;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 16; i++) {
    const len = 40 + i % 4 * 16, x = W - (flapT * (13 + i % 5 * 2) + i * 197) % (W + 200), y = 60 + i * 71 % Math.max(60, GROUND - 80) - (W - x) * 0.03;
    ctx.globalAlpha = g * (0.3 + i % 3 * 0.12); ctx.fillRect(Math.round(x), Math.round(y), len, 2);
  }
  ctx.globalAlpha = 1;
}
function drawStorm() {
  ctx.fillStyle = '#0a1024'; ctx.globalAlpha = 0.28; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#bcd4f0'; ctx.globalAlpha = 0.55;
  drops.forEach((d) => {
    if (!paused) { d.y += d.v; d.x -= d.v * 0.5; }
    if (d.y > GROUND) { d.y = rnd(-40, 0); d.x = rnd(0, W + 160); }
    ctx.fillRect(Math.round(d.x), Math.round(d.y), 2, 9);
  });
  if (!paused && !reduceMotion.matches && (nextBolt -= 1) <= 0) { nextBolt = rnd(360, 640); boltT = 24; }   // one soft glow every 6-10 s, never a strobe
  if (boltT > 0) { ctx.globalAlpha = 0.3 * boltT / 24; ctx.fillStyle = '#dfe8ff'; ctx.fillRect(0, 0, W, GROUND); if (!paused) boltT--; }
  ctx.globalAlpha = 1;
}
function draw() {
  textBoxes.length = 0;
  if (maze && state === 'running') { drawMaze(); return drawIris(); }
  // scroll clouds
  const v = state === 'running' ? speed : 0;
  clouds.forEach((c) => { c.x -= v * 0.2 + (state === 'running' ? 0 : 0.1); if (c.x < -80) { c.x = W + rnd(0, 80); c.y = rnd(20, Math.max(40, GROUND - 110)); } });

  ctx.save();
  if (shakeT > 0 && !reduceMotion.matches) ctx.translate(Math.round(rnd(-1, 1) * shakeT / 3) * 2, Math.round(rnd(-1, 1) * shakeT / 4) * 2);   // shield break / crash
  drawBackground();
  drawObstacles();
  drawItems();
  if (twist('fog')) drawFog();
  drawBoss();
  drawGhost();
  if (portal && state === 'running') { drawPortal(); drawTraveller(); } else { drawPlayer(); drawShieldBubble(); }
  drawBirdWarnings();
  ctx.fillStyle = '#fff';
  dust.forEach((d) => {
    ctx.globalAlpha = Math.min(1, d.life / 14) * 0.8;
    ctx.fillStyle = col('speck');
    ctx.fillRect(Math.round(d.x), Math.round(d.y), 3, 3);
  });
  ctx.globalAlpha = 1;
  if (CHRISTMAS) drawSnow();
  if (twist('storm')) drawStorm();
  drawWind();
  drawDark();
  if (slowT > 0 && state === 'running') { ctx.fillStyle = '#7e57c2'; ctx.globalAlpha = 0.14 * Math.min(1, slowT / 30); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }   // slow motion: a violet veil
  ctx.restore();
  if (perks.size && state !== 'ready') drawPerks();
  if (!hudBottom || flapT % 30 < 1) measureHud();                // (also right after the stage shows up)
  let my = drawHUD();
  // in-run messages stack under the HUD (the game over screen lists unlocks and achievements itself)
  if (portal && !portal.out && state === 'running' && !paused) my += pixFit(L('Fase especial: ', 'Bonus stage: ') + portal.name, my, 2, '#ffd23f');
  else if (banner.t > 0 && state === 'running' && !paused) my += pixFit(banner.text, my, 2, '#ffd23f');
  if (achShow.t > 0 && state === 'running' && !paused) my += pixFit(L('Logro: ', 'Achievement: ') + achShow.text, my, 2, '#9be564');
  if (tipShow && state === 'running' && !paused) {                // tutorial tip: white text on a dark band, under the messages
    dryText = true; const th = pixFit(TIPS[tipShow.id], my, 2); dryText = false;
    ctx.fillStyle = 'rgba(10,10,30,.6)'; ctx.fillRect(insetL + 6, my - 4, W - insetL - insetR - 12, th + 2);
    my += pixFit(TIPS[tipShow.id], my, 2, '#ffffff') + 4;
  }
  // floating texts ("Cerca! +20") follow the player but stay on screen and below the messages
  let py = my + 4;                                                // several at once stack downwards
  popups.forEach((p) => {
    const w = [...p.text.normalize('NFC')].length * 12 - 2;
    const x = Math.min(W - insetR - 12 - w / 2, Math.max(insetL + 12 + w / 2, PX + 24));
    const y = Math.min(GROUND - 30, Math.max(py, GROUND - P.h - 70 - (50 - p.t) * 0.6));
    py = y + 20;
    ctx.globalAlpha = Math.min(1, p.t / 15); pixText(p.text, x, y, 2, 'center', p.color); ctx.globalAlpha = 1;
  });

  drawIris();
  const ty = GROUND * 0.38;
  if (paused) {
    // the pause menu is a DOM overlay
  } else if (state === 'ready') {
    const lines = [{ t: animal.name, s: 4, gap: 4 }, { t: L('Toca la pantalla o pulsa espacio', 'Tap the screen or press space'), s: 2 },
      { t: ABILITY[animal.id][0] + ': ' + ABILITY[animal.id][1], s: 2, c: '#ffd23f', gap: 4 }];
    const md = duel ? duel.mode : mode;
    if (duel) lines.push({ t: L('Duelo: supera los ' + duel.score + ' de ' + duel.name, 'Duel: beat the ' + duel.score + ' of ' + duel.name), s: 2, c: '#ffd23f', gap: 2 });
    if (md !== 'normal') lines.push({ t: md === 'zen' ? L('Modo zen: no puedes perder, no cuenta', 'Zen mode: you cannot lose, nothing counts') : L('Modo difícil: más rápido y más pájaros', 'Hard mode: faster, more birds'), s: 2, c: md === 'zen' ? '#9be564' : '#ff6b6b', gap: 2 });
    lines.push({ t: daily.done ? L('Reto del día: completado', 'Daily challenge: done') : L('Reto: ', 'Challenge: ') + dailyText(daily), s: 2, c: '#9be564' });
    stackLines(lines, ty - 14, my);
  } else if (state === 'over') {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, W, H);
    const lines = [{ t: 'Game over', s: 4, c: '#ffd23f', gap: 4 }, { t: L('Toca o pulsa espacio para reintentar', 'Tap or press space to retry'), s: 2, gap: 6 }];
    const add = (t, c) => lines.push({ t, s: 2, c });
    if (duel) add(duelBeat ? L('Duelo ganado a ', 'Duel won against ') + duel.name + '! +' + (Math.floor(score) - duel.score) : L('Puntos que faltan para superar a ', 'Points left to beat ') + duel.name + ': ' + (duel.score + 1 - Math.floor(score)), duelBeat ? '#ffd23f' : '#ffffff');
    if (coinsRun + coinsMissed) add(L('Monedas: ', 'Coins: ') + coinsRun + ' / ' + (coinsRun + coinsMissed) + (coinsMissed ? L(' - perdidas: ', ' - missed: ') + coinsMissed : ''), '#ffd23f');
    if (dailyDoneRun) add(L('Reto del día completado! +', 'Daily challenge done! +') + dailyDoneRun, '#9be564');
    else if (!daily.done) add(L('Reto: ', 'Challenge: ') + Math.min(daily.n, dailyProgress()) + ' / ' + daily.n, '#9be564');
    if (missions.length) { const d = missions.filter((x) => x.done); add(L('Misiones: ', 'Missions: ') + d.length + ' / ' + missions.length + (d.length ? ' +' + d.reduce((a, x) => a + x.m.reward, 0) : ''), '#9be564'); }
    if (newlyUnlocked.length) add(L('Nuevo: ', 'New: ') + newlyUnlocked.join(', '), '#ffd23f');
    if (lastRank) {
      const wk = lastRank.week ? L('Semana #', 'Week #') + lastRank.week.all.rank + ' - ' : '';
      add(wk + 'Global #' + lastRank.all.rank + ' - ' + animal.name + ' #' + lastRank.animal.rank, '#7fd0ff');
    }
    if (newAch.length) add(L('Logros: ', 'Achievements: ') + newAch[0] + (newAch.length > 1 ? ' +' + (newAch.length - 1) : ''), '#9be564');
    stackLines(lines, ty - 14, my);
  }
}
