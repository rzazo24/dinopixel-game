// DinoPixel - fase especial: el cruce, carriles con los obstáculos móviles de la zona, vistos desde arriba.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- the crossing (bonus stage) ---------- */
// The other bonus stage: it takes turns with the maze and shares its state (maze, with kind 'cross'), clock, intro and summary.
// Hop up through the lanes, one cell at a time, from strip to strip: CR_STEPS stretches of 6 lanes.
// A hit costs a heart and sends you back to the last strip; without hearts the stage ends, not the run.
const CR_COLS = 19, CR_ROWS = 9, CR_STEPS = 3;           // rows 0, 4 and 8 are safe strips; the top one is the next stretch's start
const CR_HOP = 8, CR_SLIDE = 36;                         // frames a hop takes; and moving on to the next stretch
const CR_ROW = 10, CR_ARRIVE = 50;                       // points per row reached and per stretch (clearing it pays like the maze: MZ_CLEAR, MZ_PRIZE)
const CR_LIVES = 3, CR_SAFE = 50;                        // hearts; and frames of protection after losing one
const crLane = (y) => y % 4 !== 0;

function makeCross(r, hard, w) {                         // hard: laps done; w: how wide the zone's mover is, in cells
  const h = Math.min(4, hard);
  return Array.from({ length: CR_STEPS }, (_, s) => {
    const lanes = [], food = {}, blocks = new Set();
    for (let y = 1; y < CR_ROWS - 1; y++) {
      if (!crLane(y)) continue;
      // free: frames during which a cell stays clear between two movers. Everything else follows from it, so there is always a way
      const prev = lanes[y - 1], dir = prev && r() < 0.75 ? -prev.dir : r() < 0.5 ? 1 : -1;
      const v = (0.035 + r() * 0.035) * (1 + 0.1 * s + 0.08 * h), free = 110 - 8 * s - 6 * h - r() * 30, gap = w + 0.7 + v * free;
      lanes[y] = { dir, v, gap, w, n: Math.ceil((CR_COLS + 4) / gap), off: r() * gap };
      if (r() < 0.6) food[y * CR_COLS + 1 + ((r() * (CR_COLS - 2)) | 0)] = 1;   // a coin on the road
    }
    while (blocks.size < 4) blocks.add((r() * CR_COLS) | 0);   // the middle strip: a few things to go round, and a coin
    let x; do { x = (r() * CR_COLS) | 0; } while (blocks.has(x));
    food[4 * CR_COLS + x] = 1;
    return { lanes, food, blocks };
  });
}
const crWidth = () => { const m = MOVERS[ZONE_MOVER[BIOMES[biome].id]]; return 0.85 * m.w / m.h; };
function crMovers(l, t) {                                // where the middle of each one is, in cells
  const span = l.n * l.gap;
  return Array.from({ length: l.n }, (_, i) => (((l.off + i * l.gap + l.dir * l.v * t) % span) + span) % span - 2);
}
function startCross() {
  enterStage({
    kind: 'cross', steps: makeCross(courseRand(runSeed, 8e6 + Math.floor(score / BIOME_LEN)), lap, crWidth()), step: 0, clock: 0, lives: CR_LIVES, safe: 0, slide: 0, top: CR_ROWS - 1,
    me: { x: CR_COLS >> 1, y: CR_ROWS - 1, dx: 0, dy: 0, p: 0, face: 1 },
  });
}
const crFree = (x, y) => x >= 0 && x < CR_COLS && y >= 0 && y < CR_ROWS && !(y === 4 && maze.steps[maze.step].blocks.has(x));
function crHit() {
  const [x, y] = mzPos(maze.me), row = Math.round(y), l = maze.steps[maze.step].lanes[row];
  return !!l && crMovers(l, maze.clock).some((m) => Math.abs(m - x) < l.w * 0.42 + 0.28);
}
function crLand() {                                      // on a cell: coin, new row, end of the stretch
  const e = maze.me, st = maze.steps[maze.step], k = e.y * CR_COLS + e.x;
  if (st.food[k]) { delete st.food[k]; mzScore(COIN_POINTS); earnCoins(coinValue({})); maze.coins++; mzPop('+' + COIN_POINTS, '#ffd23f'); sfx.coin(); }
  if (e.y < maze.top) { maze.top = e.y; mzScore(CR_ROW); }
  if (e.y > 0) return;
  mzScore(CR_ARRIVE); mzPop('+' + CR_ARRIVE, '#9be564');
  if (maze.step < CR_STEPS - 1) { maze.slide = CR_SLIDE; maze.want = null; sfx.mile(); haptic(20); return; }
  mzScore(MZ_CLEAR); stats.bonus += MZ_PRIZE; stats.crosses = (stats.crosses || 0) + 1;
  endMaze('clear');
}
function crHurt() {
  if (!--maze.lives) return endMaze('hit');
  const e = maze.me, back = e.y > 4 ? CR_ROWS - 1 : 4;   // the strip it came from
  e.x += Math.round(e.dx * e.p); e.y = back; e.dx = e.dy = e.p = 0; maze.want = null; maze.safe = CR_SAFE;
  for (let i = 0; !crFree(e.x, e.y); i++) e.x += (i % 2 ? 1 : -1) * (i + 1) * (e.x < CR_COLS / 2 ? -1 : 1);   // something stands there: the nearest free cell
  sfx.die(); haptic(60);
}
function updateCross(dt) {
  const e = maze.me;
  if (maze.safe > 0) maze.safe -= dt;
  if (maze.slide > 0) {                                  // the way moves down; the clock waits
    if ((maze.slide -= dt) <= 0) { maze.slide = 0; maze.step++; e.y = maze.top = CR_ROWS - 1; }
    return;
  }
  if (!e.dx && !e.dy && maze.want) {
    const [dx, dy] = maze.want; maze.want = null;
    if (dx) e.face = dx;
    if (crFree(e.x + dx, e.y + dy)) { e.dx = dx; e.dy = dy; e.p = 0; beep(420, 560, 0.05, 'square', 0.03); }
  }
  if (e.dx || e.dy) {
    e.p += dt / CR_HOP;
    if (e.p >= 1) { e.x += e.dx; e.y += e.dy; e.dx = e.dy = e.p = 0; crLand(); }
  }
  if (maze.outro || maze.slide) return;
  if (maze.safe <= 0 && crHit()) { crHurt(); if (maze.outro) return; }
  if ((maze.t -= dt) <= 0) endMaze('time');
}

/* ---------- drawing ---------- */
function drawCross() {
  const B = BIOMES[biome], pal = { ...DAY, ...B.day }, road = mix(pal.ground, '#1b1b3a', 0.55), line = mix(road, '#ffffff', 0.18), safe = mix(pal.hill2, '#1b1b3a', 0.15), lite = mix(safe, '#ffffff', 0.25), dark = mix(safe, '#000000', 0.35);
  ctx.fillStyle = mix('#12132b', '#000000', 0.35); ctx.fillRect(0, 0, W, H);
  const top = 50, c = Math.max(8, Math.floor(Math.min((H - top - 8) / CR_ROWS, (W - insetL - insetR - 16) / CR_COLS)));
  const fw = c * CR_COLS, fh = c * CR_ROWS, x0 = Math.round(insetL + (W - insetL - insetR - fw) / 2), y0 = Math.round(top + (H - top - 8 - fh) / 2);
  const down = maze.slide > 0 ? Math.round((1 - maze.slide / CR_SLIDE) * (CR_ROWS - 1) * c) : 0;
  const cx = (x) => Math.round(x0 + (x + 0.5) * c), spec = MOVERS[ZONE_MOVER[B.id]], mh = Math.round(c * 0.85), mw = Math.round(mh * spec.w / spec.h);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, fw, fh); ctx.clip();
  const stretch = (n, oy) => {
    const st = maze.steps[n];
    for (let y = 0; y < CR_ROWS; y++) {
      const py = oy + y * c;
      if (py + c <= y0 || py >= y0 + fh) continue;
      ctx.fillStyle = crLane(y) ? road : safe; ctx.fillRect(x0, py, fw, c);
      if (!crLane(y)) { ctx.fillStyle = lite; ctx.fillRect(x0, py, fw, 2); ctx.fillStyle = dark; ctx.fillRect(x0, py + c - 3, fw, 3); }
      else if (crLane(y - 1)) { ctx.fillStyle = line; for (let x = 0; x < CR_COLS; x++) ctx.fillRect(x0 + x * c + (c >> 2), py - 1, c >> 1, 2); }
      if (y === 0 && n === CR_STEPS - 1) for (let i = 0; i * 6 < fw; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#1b1b2b' : '#ffffff'; ctx.fillRect(x0 + i * 6, py + c - 12 + j * 6, 6, 6); }   // the finish line
      if (y === 4) st.blocks.forEach((x) => { const img = OBST[B.obs[x % B.obs.length]] || cactusImg, h = c - 2, w = Math.round(h * img.width / img.height); blit(img, cx(x) - (w >> 1), py, w, h); });
      for (let x = 0; x < CR_COLS; x++) if (st.food[y * CR_COLS + x]) blit(COINS[Math.floor(flapT / 10) % 2], cx(x) - 7, py + ((c - 14) >> 1), 14, 14);
      const l = st.lanes[y];
      if (l) crMovers(l, maze.clock).forEach((m) => { ctx.save(); ctx.translate(cx(m), 0); ctx.scale(-l.dir, 1); blit(spec.imgs[Math.floor(flapT / 6) % 2], -(mw >> 1), py + ((c - mh) >> 1), mw, mh); ctx.restore(); });   // (the sprites look left)
    }
  };
  stretch(maze.step, y0 + down);
  if (down) stretch(maze.step + 1, y0 + down - (CR_ROWS - 1) * c);
  const lk = lookOf(animal), [ex, ey] = mzPos(maze.me), sz = c >= 20 ? 24 : 16, hop = Math.round(Math.sin(maze.me.p * Math.PI) * 6);
  if (maze.end !== 'hit' && maze.safe <= 0 || Math.floor(flapT / 5) % 2) {
    const py = Math.round(y0 + (ey + 0.5) * c) + down;
    ctx.fillStyle = '#000000'; ctx.globalAlpha = 0.3; ctx.fillRect(cx(ex) - 8, py + sz / 2 - 2, 16, 3); ctx.globalAlpha = 1;
    ctx.translate(cx(ex), 0); ctx.scale(maze.me.face, 1);
    blit(lk.frames[hop ? 1 : 0], -sz / 2, py - hop + sz / 2 - sz * (SP + lk.pad) / SP, sz, sz * (SP + lk.pad) / SP);
  }
  ctx.restore();
  drawPops(x0, y0 + down, c);
  for (let i = 0; i < maze.lives; i++) blit(PERK_IMGS.second, x0 + 4 + i * 20, y0 + fh - 21, 18, 18);
  stageHud([{ t: fine ? L('Avanza y esquiva con las flechas', 'Move with the arrow keys') : L('Toca para avanzar, desliza para ir a los lados', 'Tap to go forward, swipe to go sideways'), s: 2, gap: 2 },
    { t: L('Cruza ' + CR_STEPS + ' tramos con ' + CR_LIVES + ' vidas', 'Cross ' + CR_STEPS + ' stretches with ' + CR_LIVES + ' lives'), s: 2, gap: 2 }],
  { clear: L('Has cruzado!', 'You made it!'), hit: L('Te han dado!', 'You got hit!') });
}
