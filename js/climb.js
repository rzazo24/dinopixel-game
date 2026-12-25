// DinoPixel - fase especial: la subida, de plataforma en plataforma mientras sube la lava.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- the climb (bonus stage) ---------- */
// It takes turns with the others and shares their state (maze, with kind 'climb'), clock, intro and summary. Seen from the side.
// The animal bounces on its own; you only move it sideways. Platforms are passed through from below. Lava rises, and never lets the view go back down.
// Touching it costs a heart and throws you up; without hearts the stage ends, not the run. Heights (y) are in cells and grow upwards.
const CL_COLS = 15, CL_ROWS = 9, CL_GOAL = 70, CL_LIVES = 3;   // the shaft: how wide, how much of it is seen, how high the top is
const CL_G = 0.0124, CL_V = 0.273, CL_SPRING = 0.37, CL_BURN = 0.36;   // gravity, and take-off speeds: a bounce (3 cells), a spring (5.5) and off the lava (5.2)
const CL_SPEED = 0.13, CL_DRAG = 0.26;                   // cells per frame sideways: with the keys, and at most behind the finger
const CL_LAVA = 0.02, CL_START = -3.5, CL_GROW = 150;   // how fast the lava rises, and from where; frames a broken platform takes to grow back
const CL_ROW = 6;                                        // points per cell climbed (reaching the top pays like the others: MZ_CLEAR, MZ_PRIZE)

// The way up: each platform within reach of the one below (`main`), plus some loose ones to the sides.
function makeClimb(r, hard) {
  const h = Math.min(4, hard), w = 2.9 - 0.1 * h, plats = [{ kind: 'solid', x: CL_COLS / 2, y: 0, w: CL_COLS, amp: 0, main: true }], coins = [];
  const inside = (x, m) => Math.max(m, Math.min(CL_COLS - m, x));
  let y = 0, x = CL_COLS / 2, last = 'solid';
  while (CL_GOAL - y > 2.4) {
    y = Math.min(CL_GOAL - 1.6, y + 1.7 + r() * (0.5 + 0.05 * h));
    const k = r(), odd = 0.2 + 0.04 * h;                 // never two that break in a row, nor one before one that moves; the first ones are all firm
    const kind = y < 6 ? 'solid' : k < odd && last !== 'weak' ? 'weak' : k < 2 * odd && last !== 'weak' ? 'move' : k > 0.9 && last !== 'spring' && y < CL_GOAL - 7 ? 'spring' : 'solid';
    const amp = kind === 'move' ? 1 + r() * 0.8 : 0, m = w / 2 + amp;
    const side = x < 4.5 ? 1 : x > CL_COLS - 4.5 ? -1 : r() < 0.5 ? 1 : -1, px = x;
    x = inside(x + side * (1.6 + r() * 2.4), m); last = kind;
    plats.push({ kind, x, y, w, amp, v: 0.02 + 0.003 * h + r() * 0.012, ph: r() * 6.28, main: true });
    if (r() < 0.3) coins.push({ x: inside(x + (r() - 0.5) * 2, 1), y: y + 1.6 });
    const ex = r() * (CL_COLS - w) + w / 2, ey = y + 0.8 + r() * 0.4;   // a loose one, clear of the way, sometimes with a coin
    if (r() < 0.45 && Math.min(Math.abs(ex - x), Math.abs(ex - px)) > 3.6 && ey < CL_GOAL - 1.5) {
      plats.push({ kind: r() < 0.4 ? 'weak' : 'solid', x: ex, y: ey, w: w - 0.5, amp: 0 });
      if (r() < 0.6) coins.push({ x: ex, y: ey + 0.9 });
    }
  }
  plats.push({ kind: 'goal', x: CL_COLS / 2, y: CL_GOAL, w: CL_COLS, amp: 0, main: true });
  return { plats, coins0: coins };                       // (`coins` is what the summary counts)
}
function startClimb() {
  enterStage({
    kind: 'climb', ...makeClimb(courseRand(runSeed, 13e6 + Math.floor(score / BIOME_LEN)), lap), clock: 0, lives: CL_LIVES, cam: -1, lava: CL_START, top: 0, base: 0, dir: 0, tx: null,
    me: { x: CL_COLS / 2, y: 0, vy: CL_V, face: 1, sq: 0 },
  });
}
const clX = (p) => p.x + (p.amp ? p.amp * Math.sin(maze.clock * p.v + p.ph) : 0);
function clPop(text, color) { maze.pops.push({ text, color, x: maze.me.x - 0.5, y: -maze.me.y, t: 50 }); }   // (drawPops counts downwards, from the middle of a cell)
const clCell = () => Math.max(8, Math.floor(Math.min((H - 62) / CL_ROWS, (W - insetL - insetR - 100) / CL_COLS)));   // (100: the height and the hearts on the left, the gauge on the right)
function clDrag(px) {                                    // the finger moved this many logical px: a short movement goes a long way
  if (!maze.outro) maze.tx = Math.max(0.5, Math.min(CL_COLS - 0.5, (maze.tx === null ? maze.me.x : maze.tx) + px * 1.4 / clCell()));
}
function clLand(p) {
  const e = maze.me;
  e.y = p.y; e.sq = 8; maze.base = Math.max(maze.base, p.y);
  if (p.kind === 'goal') {
    e.vy = 0; mzScore(MZ_CLEAR); stats.bonus += MZ_PRIZE; stats.climbs = (stats.climbs || 0) + 1;
    return endMaze('clear');
  }
  e.vy = p.kind === 'spring' ? CL_SPRING : CL_V;
  if (p.kind === 'spring') { p.sprung = 14; sfx.power(); haptic(20); } else beep(360, 520, 0.05, 'square', 0.025);
  if (p.kind === 'weak') p.gone = CL_GROW;               // it holds you once
}
function updateClimb(dt) {
  const e = maze.me, y0 = e.y;
  maze.clock += dt; if (e.sq > 0) e.sq -= dt;
  maze.plats.forEach((p) => { if (p.gone > 0) p.gone -= dt; if (p.sprung > 0) p.sprung -= dt; });
  // sideways: the keys, or behind the finger
  let vx = 0;
  if (maze.dir) { vx = maze.dir * CL_SPEED * dt; maze.tx = null; } else if (maze.tx !== null) vx = Math.max(-CL_DRAG * dt, Math.min(CL_DRAG * dt, maze.tx - e.x));
  e.x = Math.max(0.5, Math.min(CL_COLS - 0.5, e.x + vx));
  if (Math.abs(vx) > 0.01) e.face = Math.sign(vx);
  e.y += e.vy * dt - CL_G * dt * dt / 2; e.vy -= CL_G * dt;
  if (e.y < y0) {                                        // coming down: the highest platform it went through
    const under = maze.plats.filter((p) => !(p.gone > 0) && p.y <= y0 && p.y >= e.y && Math.abs(clX(p) - e.x) < p.w / 2 + 0.3).sort((a, b) => b.y - a.y)[0];
    if (under) clLand(under);
  }
  const row = Math.min(CL_GOAL, Math.floor(e.y));
  if (row > maze.top) { mzScore((row - maze.top) * CL_ROW); maze.top = row; }
  if (maze.outro) return;
  maze.coins0 = maze.coins0.filter((c) => {
    if (Math.abs(c.x - e.x) > 0.8 || Math.abs(c.y - e.y - 0.4) > 0.8) return true;
    mzScore(COIN_POINTS); earnCoins(coinValue({})); maze.coins++; clPop('+' + COIN_POINTS, '#ffd23f'); sfx.coin(); return false;
  });
  const cam = Math.max(maze.base - 3.4, e.y - 6.5);        // the view goes up with the platforms you reach, and never down
  if (cam > maze.cam) maze.cam += (cam - maze.cam) * Math.min(1, 0.1 * dt);
  maze.lava = Math.max(maze.lava + CL_LAVA * (1 + 0.15 * Math.min(4, lap)) * dt, maze.base ? maze.cam - 0.3 : CL_START);   // (on the ground, a few seconds to find your feet)
  if (e.y <= maze.lava) {
    if (!--maze.lives) return endMaze('hit');
    e.y = maze.lava; e.vy = CL_BURN; sfx.die(); haptic(60);
  }
  if ((maze.t -= dt) <= 0) endMaze('time');
}

/* ---------- drawing ---------- */
const SPRING_IMGS = [['.rrrrrr.', '.w....w.', '..wwww..', '.w....w.', '..wwww..'], ['........', '........', '.rrrrrr.', '.w....w.', '..wwww..']].map((rows) => sprite(rows, { r: '#e53935', w: '#d8dce8' }));   // out, pressed
function drawClimb() {
  const pal = { ...DAY, ...BIOMES[biome].day }, rock = mix(pal.hill2, '#1b1b3a', 0.45), back = mix(rock, '#0c0c20', 0.55), brick = mix(back, '#ffffff', 0.05), firm = mix(pal.ground, '#ffffff', 0.35), under = mix(pal.ground, '#000000', 0.45), weak = '#b5793f';
  ctx.fillStyle = mix('#12132b', '#000000', 0.35); ctx.fillRect(0, 0, W, H);
  const c = clCell(), fw = c * CL_COLS, fh = c * CL_ROWS, x0 = Math.round(insetL + (W - insetL - insetR - fw) / 2), y0 = Math.round(50 + (H - 58 - fh) / 2), e = maze.me;
  const sx = (x) => Math.round(x0 + x * c), sy = (y) => Math.round(y0 + fh - (y - maze.cam) * c);
  ctx.fillStyle = rock; ctx.fillRect(x0 - 6, y0 - 4, fw + 12, fh + 8);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, fw, fh); ctx.clip();
  ctx.fillStyle = back; ctx.fillRect(x0, y0, fw, fh);
  ctx.fillStyle = brick;                                 // the far wall goes by at half the speed
  for (let n = Math.floor(maze.cam / 2); n < maze.cam / 2 + CL_ROWS + 1; n++) for (let i = 0; i < 4; i++) ctx.fillRect(sx((n * 5.3 + i * 4 + 60) % (CL_COLS + 1.5) - 1.5), Math.round(y0 + fh - (n - maze.cam / 2) * c), Math.round(c * 1.5), Math.round(c * 0.4));
  const th = Math.max(5, Math.round(c * 0.32));
  maze.plats.forEach((p) => {
    if (p.y < maze.cam - 1 || p.y > maze.cam + CL_ROWS + 1) return;
    const w = Math.round(p.w * c), x = sx(clX(p)) - (w >> 1), y = sy(p.y);
    if (p.kind === 'goal') { for (let i = 0; i * 8 < w; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#1b1b2b' : '#ffffff'; ctx.fillRect(x + i * 8, y + j * 8, 8, 8); } return; }
    if (p.gone > 0) {                                    // its two halves fall; before growing back it blinks
      const t = CL_GROW - p.gone;
      if (t < 40) { ctx.fillStyle = weak; ctx.fillRect(x - (t >> 2), y + Math.round(t * t * 0.06), (w >> 1) - 3, th); ctx.fillRect(x + (w >> 1) + 3 + (t >> 2), y + Math.round(t * t * 0.08), (w >> 1) - 3, th); }
      if (p.gone > 40 || Math.floor(p.gone / 5) % 2) return;
    }
    const main = p.kind === 'weak' ? weak : p.kind === 'move' ? '#5aa9e6' : firm;
    ctx.fillStyle = p.kind === 'solid' || p.kind === 'spring' ? under : mix(main, '#000000', 0.45); ctx.fillRect(x, y, w, th);
    ctx.fillStyle = main; ctx.fillRect(x, y, w, th - 3);
    ctx.fillStyle = mix(main, '#ffffff', 0.4); ctx.fillRect(x, y, w, 2);
    if (p.kind === 'weak') { ctx.fillStyle = '#4a2c14'; [0.25, 0.5, 0.74].forEach((k, i) => { ctx.fillRect(x + Math.round(w * k), y, 2, th - (i % 2 ? 0 : 4)); ctx.fillRect(x + Math.round(w * k) + 2, y + (th >> 1), 3, 2); }); }   // cracks
    if (p.kind === 'move') { ctx.fillStyle = '#ffffff'; [[4, 1], [w - 6, -1]].forEach(([k, d]) => { ctx.fillRect(x + k, y + (th >> 1) - 1, 2, 3); ctx.fillRect(x + k + d * 2, y + (th >> 1) - 2, 2, 5); }); }   // an arrow at each end
    if (p.kind === 'spring') { const s = Math.round(c * 0.85); blit(SPRING_IMGS[p.sprung > 7 ? 1 : 0], x + ((w - s) >> 1), y - Math.round(s * 0.625), s, Math.round(s * 0.7)); }
  });
  maze.coins0.forEach((o) => blit(COINS[Math.floor(flapT / 10) % 2], sx(o.x) - 7, sy(o.y) - 7, 14, 14));
  const lk = lookOf(animal), sz = Math.max(16, Math.floor(c * 0.9 / 8) * 8);
  if (maze.end !== 'hit') {
    const flat = e.sq > 0 && maze.intro <= 0 ? Math.round(sz * 0.12) : 0, th2 = sz * (SP + lk.pad) / SP;   // a little squash on each bounce
    ctx.save(); ctx.translate(sx(e.x), 0); ctx.scale(e.face, 1); blit(lk.frames[e.vy > 0 ? 1 : 0], -sz / 2 - (flat >> 1), sy(e.y) - th2 + flat, sz + flat, th2 - flat); ctx.restore();
  }
  // the lava, over everything: a wavy edge, its glow and some bubbles
  const ly = sy(maze.lava);
  if (ly < y0 + fh + 8) {
    ctx.fillStyle = '#ff8a1a'; ctx.globalAlpha = 0.18; ctx.fillRect(x0, ly - c, fw, c); ctx.globalAlpha = 1;
    for (let x = 0; x < fw; x += 6) {
      const top = ly + Math.round(Math.sin(x / 22 + flapT / 14) * 2);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(x0 + x, top, 6, 3); ctx.fillStyle = '#ff6a1a'; ctx.fillRect(x0 + x, top + 3, 6, 7); ctx.fillStyle = '#c8321e'; ctx.fillRect(x0 + x, top + 10, 6, fh);
    }
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 6; i++) { const k = (flapT / 50 + i * 0.37) % 1; ctx.fillRect(x0 + (i * 97 + 30) % fw, Math.round(ly + 26 - k * 24), 3, 3); }
  }
  ctx.restore();
  // on the left the height and the hearts; on the right the whole shaft, with you, the lava and the top
  const mx = Math.round((insetL + x0 - 6) / 2), gx = Math.min(W - insetR - 14, x0 + fw + 20), at = (y) => Math.round(y0 + fh - Math.max(0, Math.min(1, y / CL_GOAL)) * fh);
  pixText(String(maze.top), mx, y0 + 4, 3, 'center', '#ffd23f'); pixText('/' + CL_GOAL, mx, y0 + 30, 2, 'center', '#e8e8ff');
  for (let i = 0; i < maze.lives; i++) blit(PERK_IMGS.second, mx - 9, y0 + 54 + i * 22, 18, 18);
  ctx.fillStyle = '#000000'; ctx.fillRect(gx - 4, y0 - 2, 8, fh + 4); ctx.fillStyle = '#3a3c5e'; ctx.fillRect(gx - 2, y0, 4, fh);
  ctx.fillStyle = '#ff6a1a'; ctx.fillRect(gx - 2, at(maze.lava), 4, y0 + fh - at(maze.lava));
  ctx.fillStyle = '#ffffff'; ctx.fillRect(gx - 5, y0 - 2, 10, 3); ctx.fillStyle = '#ffd23f'; ctx.fillRect(gx - 6, at(e.y) - 3, 12, 5);
  drawPops(x0, y0 + fh + maze.cam * c, c);
  stageHud([{ t: fine ? L('Muévete con las flechas: salta solo', 'Move with the arrow keys: it jumps on its own') : L('Mueve el dedo a los lados: salta solo', 'Slide your finger sideways: it jumps on its own'), s: 2, gap: 2 },
    { t: L('Llega arriba antes que la lava', 'Reach the top before the lava'), s: 2, gap: 2 }, { t: L('Las marrones se rompen al pisarlas', 'Brown ones break when you step on them'), s: 2, c: '#7fd0ff' }],
  { clear: L('Has llegado arriba!', 'You reached the top!'), hit: L('Te has quemado!', 'You got burnt!') });
}
