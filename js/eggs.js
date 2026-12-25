// DinoPixel - fase especial: la lluvia de huevos, que se cogen con la cesta y se llevan al nido esquivando piedras.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- the rain of eggs (bonus stage) ---------- */
// It takes turns with the others and shares their state (maze, with kind 'eggs'), clock, intro and summary; you move sideways like in the climb.
// The hens on the beam lay eggs. Those you catch go to the basket and only count once left in a nest (one on each side), so carrying many is a risk:
// a rock costs a heart and the whole basket. Without hearts the stage ends, not the run. Heights (y) are in cells and grow upwards.
const EG_COLS = 17, EG_ROWS = 9, EG_GOAL = 24, EG_LIVES = 3, EG_FULL = 8;   // the yard; eggs to take to the nests; what the basket holds
const EG_SPEED = 0.15, EG_DRAG = 0.28;                   // cells per frame sideways: with the keys, and at most behind the finger
const EG_FALL = 0.062, EG_ROCK = 0.08, EG_TOP = 7.3, EG_LINE = 1.75;   // cells per frame they fall (to begin with), from where, and how high the basket is
const EG_POINTS = 15, EG_GOLD = 3, EG_SAFE = 80;         // points per egg in the nest; how many a golden one is worth; frames of protection after a hit
const EG_LAY = 26, EG_NEST = 1.5;                        // frames a hen shakes before laying; how close to the edge the nests are
const EG_HENS = [2.9, 5.14, 7.38, 9.62, 11.86, 14.1];    // where they sit

// What falls and when: eggs one by one (never far from the last one), rocks and some coins on their own
function makeEggs(r, hard) {
  const h = Math.min(4, hard), list = [];
  let hen = (r() * EG_HENS.length) | 0;
  for (let t = 40; t < MZ_TIME - 60; t += 52 - 2 * h - 10 * t / MZ_TIME + r() * 12) {
    const ways = EG_HENS.map((_, i) => i).filter((i) => i !== hen && Math.abs(i - hen) < 4);
    hen = ways[(r() * ways.length) | 0];
    const gold = r() < 0.08;
    list.push({ kind: gold ? 'gold' : 'egg', at: t, hen, x: EG_HENS[hen], v: (EG_FALL + 0.004 * h + 0.012 * t / MZ_TIME) * (gold ? 1.35 : 1) });
  }
  for (let t = 220; t < MZ_TIME - 60; t += 105 - 11 * h + r() * 70) list.push({ kind: 'rock', at: t, x: 2 + r() * (EG_COLS - 4), v: EG_ROCK + 0.005 * h });
  for (let t = 300 + r() * 200; t < MZ_TIME - 60; t += 330 + r() * 200) list.push({ kind: 'coin', at: t, x: 2 + r() * (EG_COLS - 4), v: 0.06 });
  return list.sort((a, b) => a.at - b.at);
}
function startEggs() {
  enterStage({
    kind: 'eggs', cols: EG_COLS, cell: egCell, list: makeEggs(courseRand(runSeed, 15e6 + Math.floor(score / BIOME_LEN)), lap), clock: 0, air: [], splats: [],
    n: 0, right: 0, held: 0, lives: EG_LIVES, safe: 0, dir: 0, tx: null, me: { x: EG_COLS / 2, y: 0, face: 1, go: false },
  });
}
const egCell = () => Math.max(8, Math.floor(Math.min((H - 62) / EG_ROWS, (W - insetL - insetR - 92) / EG_COLS)));   // (92: the count and the hearts fit on the left)
function egPop(text, color) { maze.pops.push({ text, color, x: maze.me.x - 0.5, y: EG_ROWS - 3.8, t: 50 }); }
function egCatch(o) {
  if (o.kind === 'coin') { mzScore(COIN_POINTS); earnCoins(coinValue({})); maze.coins++; egPop('+' + COIN_POINTS, '#ffd23f'); sfx.coin(); return true; }
  if (maze.held >= EG_FULL) { if (!maze.pops.some((p) => p.full)) { egPop(L('Llena!', 'Full!'), '#ff8a1a'); maze.pops[maze.pops.length - 1].full = true; } return false; }   // it goes by and breaks
  maze.held = Math.min(EG_FULL, maze.held + (o.kind === 'gold' ? EG_GOLD : 1));
  beep(420 + maze.held * 40, 620 + maze.held * 40, 0.06, 'square', 0.04); haptic(10);
  return true;
}
function egNest() {                                      // on a nest: the basket is emptied and counts
  const k = maze.held; maze.held = 0; maze.n += k; if (maze.me.x > EG_COLS / 2) maze.right += k; mzScore(k * EG_POINTS); egPop('+' + k * EG_POINTS, '#9be564'); sfx.mile(); haptic(20);
  if (maze.n < EG_GOAL) return;
  mzScore(MZ_CLEAR); stats.bonus += MZ_PRIZE; stats.eggs = (stats.eggs || 0) + 1;
  endMaze('clear');
}
function egHurt() {
  for (let i = 0; i < maze.held; i++) maze.splats.push({ x: maze.me.x + (i - maze.held / 2) * 0.35, t: 60 });
  maze.held = 0;
  if (!--maze.lives) return endMaze('hit');
  maze.safe = EG_SAFE; egPop('-1', '#ff6b6b'); sfx.die(); haptic(60);
}
function updateEggs(dt) {
  const e = maze.me;
  maze.clock += dt; if (maze.safe > 0) maze.safe -= dt;
  sideMove(dt, EG_SPEED, EG_DRAG);
  maze.splats.forEach((s) => { s.t -= dt; }); maze.splats = maze.splats.filter((s) => s.t > 0);
  while (maze.list.length && maze.list[0].at <= maze.clock) maze.air.push({ ...maze.list.shift(), y: EG_TOP });
  maze.air.forEach((o) => { if (o.kind === 'rock' && !o.up) { o.up = true; o.y += 1.5; } });   // rocks come from above the picture
  for (const o of maze.air) {
    const y0 = o.y; o.y -= o.v * dt;
    const near = Math.abs(o.x - e.x);
    if (o.kind === 'rock') {
      if (o.y < EG_LINE + 0.3 && o.y > 0 && near < 0.75 && maze.safe <= 0) { o.gone = true; egHurt(); if (maze.outro) return; } else if (o.y <= 0) { o.gone = true; beep(110, 60, 0.08, 'square', 0.04); }
    } else if (y0 >= EG_LINE && o.y < EG_LINE && near < 1.05 && egCatch(o)) o.gone = true;   // over the edge of the basket
    else if (o.y <= 0) { o.gone = true; if (o.kind !== 'coin') { maze.splats.push({ x: o.x, t: 60 }); beep(240, 120, 0.05, 'square', 0.02); } }
  }
  maze.air = maze.air.filter((o) => !o.gone);
  if (maze.held && (e.x < EG_NEST || e.x > EG_COLS - EG_NEST)) { egNest(); if (maze.outro) return; }
  if ((maze.t -= dt) <= 0) endMaze('time');
}

/* ---------- drawing ---------- */
const EGG_IMGS = [{ w: '#fff6e0', d: '#d8c49a' }, { w: '#ffd23f', d: '#c98a1a' }].map((pal) => sprite(['..ww..', '.wwww.', '.wwww.', 'wwwwww', 'wwwwwd', 'wwwwdd', '.wwdd.'], pal));   // plain and golden
const BASKET_IMG = sprite(['bbbbbbbbbbbb', 'dbdbdbdbdbdb', '.bdbdbdbdbd.', '.dbdbdbdbdb.', '..bbbbbbbb..'], { b: '#c98a4a', d: '#8a5526' });
const NEST_IMG = sprite(['s.ss......ss.s', 'ssdssssssssdss', '.sdssdssdssds.', '..ssdssssdss..', '...ssssssss...'], { s: '#d8b05a', d: '#8a6428' });
function drawEggs() {
  const pal = { ...DAY, ...BIOMES[biome].day }, c = egCell(), fw = c * EG_COLS, fh = c * EG_ROWS, e = maze.me, hen = ANIMALS.find((a) => a.id === 'chick').frames;
  ctx.fillStyle = mix('#12132b', '#000000', 0.35); ctx.fillRect(0, 0, W, H);
  const x0 = Math.round(insetL + (W - insetL - insetR - fw) / 2), y0 = Math.round(50 + (H - 58 - fh) / 2), sx = (x) => Math.round(x0 + x * c), sy = (y) => Math.round(y0 + fh - c * 0.7 - y * c);
  ctx.fillStyle = mix(pal.lip, '#1b1b3a', 0.3); ctx.fillRect(x0 - 4, y0 - 4, fw + 8, fh + 8);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, fw, fh); ctx.clip();
  const sky = mix(pal.skyT, '#1b1b3a', 0.45);            // darkish, so that eggs and rocks stand out
  for (let i = 0; i < 6; i++) { ctx.fillStyle = mix(sky, pal.skyB, i * 0.07); ctx.fillRect(x0, y0 + Math.round(fh * i / 6), fw, Math.ceil(fh / 6)); }
  ctx.fillStyle = mix(pal.hill2, sky, 0.55); for (let x = 0; x < fw; x += 6) { const h = Math.round((1.5 + 0.7 * Math.sin(x / 47) + 0.3 * Math.sin(x / 19)) * c); ctx.fillRect(x0 + x, sy(0) - h, 6, h); }
  ctx.fillStyle = pal.ground; ctx.fillRect(x0, sy(0), fw, c); ctx.fillStyle = pal.lip; ctx.fillRect(x0, sy(0), fw, 3);
  // the beam and the hens; the one about to lay shakes
  const by = sy(EG_TOP) + Math.round(c * 0.1), hs = Math.max(16, Math.floor(c / 8) * 8);
  ctx.fillStyle = '#5e3a1e'; ctx.fillRect(x0, by, fw, 6); ctx.fillStyle = '#a0672e'; ctx.fillRect(x0, by, fw, 3);
  EG_HENS.forEach((x, i) => {
    const lay = maze.list.some((o) => o.hen === i && o.at - maze.clock < EG_LAY) && maze.intro <= 0, wob = lay ? (Math.floor(flapT / 3) % 2) * 2 - 1 : 0;
    ctx.save(); ctx.translate(sx(x) + wob, 0); ctx.scale(x < e.x ? 1 : -1, 1); blit(hen[lay ? Math.floor(flapT / 4) % 2 : 0], -hs / 2, by - hs, hs, hs); ctx.restore();
  });
  [0.95, EG_COLS - 0.95].forEach((x, side) => {          // the nests fill up as you bring them
    const w = Math.round(c * 1.8), h = Math.round(w * 7 / 16), s = Math.round(c * 0.42), full = Math.min(6, Math.ceil((side ? maze.right : maze.n - maze.right) / 3));
    for (let i = full - 1; i >= 0; i--) blit(EGG_IMGS[0], sx(x) + Math.round(((i % 4) - 1.5 + (i > 3 ? 1 : 0)) * s * 0.8) - (s >> 1), sy(0) - h - Math.round(s * (i > 3 ? 0.85 : 0.35)), s, Math.round(s * 1.15));
    blit(NEST_IMG, sx(x) - (w >> 1), sy(0) - h + 2, w, h); if (maze.held && Math.floor(flapT / 14) % 2) pixText('!', sx(x), sy(0) - h - 30, 2, 'center', '#9be564');
  });
  maze.splats.forEach((s) => { ctx.globalAlpha = Math.min(1, s.t / 20); ctx.fillStyle = '#fff6e0'; ctx.fillRect(sx(s.x) - 7, sy(0) - 2, 14, 4); ctx.fillStyle = '#ffb42a'; ctx.fillRect(sx(s.x) - 2, sy(0) - 4, 5, 4); ctx.globalAlpha = 1; });
  // you, with the basket on your head and what it carries
  const lk = lookOf(animal), sz = Math.max(16, Math.floor(c * 0.9 / 8) * 8), th = sz * (SP + lk.pad) / SP, bw = Math.round(c * 1.5), bh = Math.round(c * 0.68), top = sy(EG_LINE);
  if (maze.end !== 'hit' && maze.safe <= 0 || Math.floor(flapT / 5) % 2) {
    ctx.save(); ctx.translate(sx(e.x), 0); ctx.scale(e.face, 1); blit(lk.frames[e.go ? Math.floor(flapT / 6) % 2 : 0], -sz / 2, sy(0) - th, sz, th); ctx.restore();
    const es = Math.round(c * 0.4);
    for (let i = maze.held - 1; i >= 0; i--) blit(EGG_IMGS[0], sx(e.x) - (bw >> 1) + 3 + Math.round((i % 4 + (i > 3 ? 0.5 : 0)) * (bw - 6 - es * 0.8) / 4), top - Math.round(es * (i > 3 ? 1.35 : 0.75)), es, Math.round(es * 1.15));
    blit(BASKET_IMG, sx(e.x) - (bw >> 1), top, bw, bh);
  }
  maze.air.forEach((o) => {
    const s = Math.round(c * (o.kind === 'rock' ? 0.9 : 0.55)), y = sy(o.y);
    if (o.kind === 'rock') { const k = Math.max(0, 1 - o.y / EG_TOP), w = Math.round(c * (0.4 + 0.6 * k)); ctx.globalAlpha = 0.25 + 0.35 * k; ctx.fillStyle = '#000000'; ctx.fillRect(sx(o.x) - (w >> 1), sy(0) + 1, w, 4); ctx.globalAlpha = 1; blit(DG_ROCK_IMG, sx(o.x) - (s >> 1), y - s, s, s); }   // with its shadow on the ground
    else if (o.kind === 'coin') blit(COINS[Math.floor(flapT / 10) % 2], sx(o.x) - 7, y - 14, 14, 14);
    else blit(EGG_IMGS[o.kind === 'gold' ? 1 : 0], sx(o.x) - (s >> 1), y - Math.round(s * 1.15), s, Math.round(s * 1.15));
  });
  ctx.restore();
  const mx = Math.round((insetL + x0 - 4) / 2);          // the count and the hearts, on the left
  blit(EGG_IMGS[0], mx - 8, y0 + 2, 16, 18);
  pixText(String(maze.n), mx, y0 + 26, 3, 'center', '#ffd23f'); pixText('/' + EG_GOAL, mx, y0 + 52, 2, 'center', '#e8e8ff');
  for (let i = 0; i < maze.lives; i++) blit(PERK_IMGS.second, mx - 9, y0 + 76 + i * 22, 18, 18);
  drawPops(x0, y0, c);
  stageHud([{ t: fine ? L('Muévete con las flechas y coge huevos', 'Move with the arrow keys and catch eggs') : L('Mueve el dedo a los lados y coge huevos', 'Slide your finger sideways and catch eggs'), s: 2, gap: 2 },
    { t: L('Lleva ' + EG_GOAL + ' a los nidos de los lados', 'Take ' + EG_GOAL + ' to the nests on the sides'), s: 2, gap: 2 }, { t: L('Una piedra rompe los de la cesta', 'A rock breaks the ones in the basket'), s: 2, c: '#7fd0ff' }],
  { clear: L('Nidos llenos!', 'The nests are full!'), hit: L('Demasiadas piedras!', 'Too many rocks!') });
}
