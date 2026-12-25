// DinoPixel - fase especial: la fila de pollitos, que se recogen y te siguen sin que puedas pisarlos.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- the line of chicks (bonus stage) ---------- */
// It takes turns with the maze and the crossing and shares their state (maze, with kind 'chicks'), clock, intro and summary.
// Every chick you reach joins the line behind you. Stepping on the line breaks it: from there on they run away and must be gathered again.
const CK_COLS = 17, CK_ROWS = 9, CK_GOAL = 20, CK_OUT = 2;   // the yard; chicks to gather; how many wait on it at a time
const CK_SPEED = 0.095, CK_FASTER = 0.0015;              // cells per frame, and what each chick in the line adds
const CK_POINTS = 20, CK_RUN = 45;                       // points per chick (once each); frames they take to run away
const CK_BIRD = 0.07, CK_WARN = 70;                      // from the second lap a bird crosses the yard, announced at the edge; it comes faster and more often every lap

function makeYard(r, hard) {                             // things to go round, never next to each other or to the fence: there is always a way on
  const blocks = [], far = ([x, y]) => blocks.every(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) > 1);
  for (let i = 0; i < 400 && blocks.length < 5 + Math.min(4, hard); i++) {
    const c = [1 + ((r() * (CK_COLS - 2)) | 0), 1 + ((r() * (CK_ROWS - 2)) | 0)];
    if (far(c) && !(c[1] === CK_ROWS >> 1 && c[0] < 6)) blocks.push(c);
  }
  return blocks;
}
function startChicks() {
  const r = courseRand(runSeed, 9e6 + Math.floor(score / BIOME_LEN));
  enterStage({
    kind: 'chicks', r, blocks: makeYard(r, lap), n: 0, best: 0, body: [], out: [], food: [], turns: [], dir: [1, 0], askedAt: -99, came: null, bird: null,
    me: { x: 2, y: CK_ROWS >> 1, dx: 0, dy: 0, p: 0, face: 1, ox: 0, oy: 0 },
  });
  for (let i = 0; i < 4; i++) maze.food.push(ckSpot());
  ckFill();
  if (lap) maze.bird = ckBird();
}
const ckOpen = (x, y) => x >= 0 && x < CK_COLS && y >= 0 && y < CK_ROWS && !maze.blocks.some(([a, b]) => a === x && b === y);
function ckSpot() {                                      // a free cell, not right in front of you
  const e = maze.me, at = (x, y) => (o) => o.x === x && o.y === y;
  for (let i = 0; ; i++) {
    const x = (maze.r() * CK_COLS) | 0, y = (maze.r() * CK_ROWS) | 0;
    if (ckOpen(x, y) && ![...maze.body, ...maze.out, ...maze.food].some(at(x, y)) && (Math.abs(x - e.x) + Math.abs(y - e.y) > 3 || i > 300)) return { x, y };
  }
}
function ckFill() { while (maze.out.length < CK_OUT && maze.n + maze.out.length < CK_GOAL) maze.out.push({ ...ckSpot(), t: 0 }); }
const ckBird = () => { const dir = maze.r() < 0.5 ? 1 : -1; return { dir, y: (maze.r() * CK_ROWS) | 0, x: dir > 0 ? -1 : CK_COLS, warn: CK_WARN + 30 * Math.max(0, 5 - lap) }; };
// Turning. Turns asked for ahead of time wait in line (up to MZ_AHEAD) and are done in order; the opposite of the last one replaces it. One asked for just
// after passing a cell still counts there: the corner is cut (e.ox, e.oy: what is left to slide). When in doubt, the cell with a chick or a coin that way wins.
const CK_LATE = 0.2, CK_DOUBT = [0.05, 0.6];            // how far past a cell a turn still counts, and where what lies that way decides
const ckFree = (x, y) => ckOpen(x, y) && !maze.body.some((b, i) => i < maze.n - 1 && b.x === x && b.y === y);   // (the last one will have moved on)
function ckSees(x, y, dx, dy) {                          // what there is from a cell on: [2 a chick, 1 a coin, 0 nothing; free cells]
  let best = 0, n = 0;
  while (ckFree(x += dx, y += dy)) { n++; if (maze.out.some((o) => o.x === x && o.y === y && o.t <= 0)) best = 2; else if (!best && maze.food.some((o) => o.x === x && o.y === y)) best = 1; }
  return [best, n];
}
function ckSide(x, y, dx, dy) {                          // turning back takes two turns: which side first (the one with a chick that way, or with more room), or null
  const worth = ([a, b]) => { const [best, n] = ckSees(x + a, y + b, dx, dy); return best * 100 + n; };
  return MZ_DIRS.filter(([a, b]) => a * dx + b * dy === 0 && ckFree(x + a, y + b) && ckFree(x + a + dx, y + b + dy)).sort((p, q) => worth(q) - worth(p))[0] || null;
}
function ckGo(d) { const e = maze.me; [e.dx, e.dy] = maze.dir = [d[0], d[1]]; if (e.dx) e.face = e.dx; }
function ckLate(dx, dy, back) {                          // is it for the cell just left behind, not for the next one?
  const e = maze.me, x = e.x + e.dx, y = e.y + e.dy;
  if (back || e.p < CK_DOUBT[0] || e.p > CK_DOUBT[1]) return e.p < CK_LATE;
  if (!ckFree(x + dx, y + dy)) return true;
  const a = ckSees(e.x, e.y, dx, dy)[0], b = ckSees(x, y, dx, dy)[0];
  return a === b ? e.p < CK_LATE : a > b;
}
function ckDir(dx, dy) {
  const e = maze.me, q = maze.turns, is = (d, x, y) => !!d && d[0] === x && d[1] === y, go = !!(e.dx || e.dy);
  if (flapT - maze.askedAt > MZ_QUICK) q.length = 0;
  if (q.length && is(q[q.length - 1], -dx, -dy)) q.pop();  // up and then down: you meant down
  if (is(q[q.length - 1] || (go ? maze.dir : null), dx, dy)) return;   // already on it (a long swipe says it many times)
  maze.askedAt = flapT;
  if (!q.length && go) {
    const back = is(maze.dir, -dx, -dy);
    if (back && !maze.n) { mzTurn(e); maze.came = null; return ckGo([dx, dy]); }   // nobody behind: back at once
    const to = back ? ckSide(e.x, e.y, dx, dy) : ckFree(e.x + dx, e.y + dy) ? [dx, dy] : null;
    if (to && is(maze.came, e.dx, e.dy) && ckLate(dx, dy, back)) {
      const [x, y] = mzPos(e); ckGo(to); const [nx, ny] = mzPos(e); e.ox += x - nx; e.oy += y - ny; maze.came = null;
      if (!back) return;
    }
  }
  if (q.length === MZ_AHEAD) q.pop();
  q.push([dx, dy]);
}
function ckTurn() {                                      // on a cell: where to go next; false: it stops
  const e = maze.me, q = maze.turns, on = (e.dx || e.dy) && ckOpen(e.x + e.dx, e.y + e.dy);
  maze.came = e.dx || e.dy ? [e.dx, e.dy] : null;
  while (q.length) {
    const [dx, dy] = q[0], back = maze.n > 0 && dx === -maze.dir[0] && dy === -maze.dir[1], x = e.x + dx, y = e.y + dy;
    const to = back ? ckSide(e.x, e.y, dx, dy) : ckOpen(x, y) ? q[0] : null;
    if (to) { if (!back) q.shift(); ckGo(to); return true; }   // (turning back: first to one side, and it stays in line for the next cell)
    if (on && (back || x >= 0 && x < CK_COLS && y >= 0 && y < CK_ROWS)) return true;   // something in the way: at the next cell
    q.shift();                                           // the fence, or nowhere to go: forget it
  }
  if (!on) e.dx = e.dy = 0;
  return on;
}
function ckPos(i) {                                      // chick i of the line: on its way to where the one in front was
  const b = maze.body[i], to = i ? maze.body[i - 1] : maze.me, p = maze.me.p;
  return [b.x + (to.x - b.x) * p, b.y + (to.y - b.y) * p];
}
function ckBreak(i) {                                    // from the i-th on they run away, each one to some free cell
  const lost = maze.body.slice(i).map((b) => ({ fx: b.x, fy: b.y }));
  maze.n = i; maze.body.length = i;
  lost.forEach((b) => maze.out.push({ ...b, ...ckSpot(), t: CK_RUN }));
  mzPop('-' + lost.length, '#ff6b6b'); sfx.die(); haptic(60);
}
function ckLand() {
  const e = maze.me, here = (o) => o.x === e.x && o.y === e.y;
  const f = maze.food.findIndex(here), c = maze.out.findIndex((o) => here(o) && o.t <= 0);
  if (f >= 0) { maze.food.splice(f, 1); mzScore(COIN_POINTS); earnCoins(coinValue({})); maze.coins++; mzPop('+' + COIN_POINTS, '#ffd23f'); sfx.coin(); }
  if (c >= 0) {
    maze.out.splice(c, 1); maze.n++; beep(500 + maze.n * 25, 900 + maze.n * 25, 0.07, 'square', 0.04); haptic(12);
    if (maze.n > maze.best) { maze.best = maze.n; mzScore(CK_POINTS); }
  }
  maze.body.length = Math.min(maze.body.length, maze.n);   // (a new one stays where the last of the line was)
  const hit = maze.body.findIndex(here);
  if (hit >= 0) ckBreak(hit);
  if (maze.n < CK_GOAL) return ckFill();
  mzScore(MZ_CLEAR); stats.bonus += MZ_PRIZE; stats.chicks = (stats.chicks || 0) + 1;
  endMaze('clear');
}
function updateChicks(dt) {
  const e = maze.me;
  maze.out.forEach((o) => { if (o.t > 0) o.t -= dt; });
  e.ox *= 0.72 ** dt; e.oy *= 0.72 ** dt;
  let left = (CK_SPEED + CK_FASTER * maze.n) * dt;
  if (!e.dx && !e.dy) ckTurn();
  while (left > 0 && (e.dx || e.dy)) {
    const step = Math.min(left, 1 - e.p); e.p += step; left -= step;
    if (e.p < 1 - 1e-9) break;
    maze.body.unshift({ x: e.x, y: e.y }); e.x += e.dx; e.y += e.dy; e.p = 0; ckLand();
    if (maze.outro) return;
    ckTurn();
  }
  const b = maze.bird;
  if (b && b.warn > 0) b.warn -= dt;
  else if (b) {
    b.x += b.dir * (CK_BIRD + 0.01 * Math.min(4, lap)) * dt;
    for (let i = 0; i < maze.n; i++) { const [x, y] = ckPos(i); if (Math.abs(x - b.x) + Math.abs(y - b.y) < 0.6) { ckBreak(i); break; } }
    if (b.x < -1.5 || b.x > CK_COLS + 0.5) maze.bird = ckBird();
  }
  if ((maze.t -= dt) <= 0) endMaze('time');
}

/* ---------- drawing ---------- */
function drawChicks() {
  const B = BIOMES[biome], pal = { ...DAY, ...B.day }, floor = mix(pal.hill2, '#1b1b3a', 0.3), alt = mix(floor, '#ffffff', 0.06), fence = mix(pal.lip, '#1b1b3a', 0.2);
  ctx.fillStyle = mix('#12132b', '#000000', 0.35); ctx.fillRect(0, 0, W, H);
  const top = 50, c = Math.max(8, Math.floor(Math.min((H - top - 12) / CK_ROWS, (W - insetL - insetR - 92) / CK_COLS)));   // (92: the count fits on the left)
  const fw = c * CK_COLS, fh = c * CK_ROWS, x0 = Math.round(insetL + (W - insetL - insetR - fw) / 2), y0 = Math.round(top + (H - top - 8 - fh) / 2);
  const cx = (x) => Math.round(x0 + (x + 0.5) * c), cy = (y) => Math.round(y0 + (y + 0.5) * c), s = Math.round(c * 0.62);
  ctx.fillStyle = fence; ctx.fillRect(x0 - 4, y0 - 4, fw + 8, fh + 8);
  for (let y = 0; y < CK_ROWS; y++) for (let x = 0; x < CK_COLS; x++) { ctx.fillStyle = (x + y) % 2 ? floor : alt; ctx.fillRect(x0 + x * c, y0 + y * c, c, c); }
  maze.blocks.forEach(([x, y]) => { const img = OBST[B.obs[(x + y) % B.obs.length]] || cactusImg, h = c - 2, w = Math.round(h * img.width / img.height); blit(img, cx(x) - (w >> 1), y0 + y * c, w, h); });
  maze.food.forEach((o) => blit(COINS[Math.floor(flapT / 10) % 2], cx(o.x) - 7, cy(o.y) - 7, 14, 14));
  const chick = (x, y, step, face, hop = 0) => { ctx.save(); ctx.translate(cx(x), 0); ctx.scale(face, 1); blit(CHICK_IMGS[step], -(s >> 1), cy(y) - (s >> 1) - hop, s, s); ctx.restore(); };
  maze.out.forEach((o, i) => {
    const k = Math.max(0, o.t) / CK_RUN;                 // running away, or waiting with a little hop now and then
    if (k > 0) chick(o.x + (o.fx - o.x) * k, o.y + (o.fy - o.y) * k, Math.floor(flapT / 4) % 2, o.x < o.fx ? -1 : 1);
    else chick(o.x, o.y, 0, i % 2 ? -1 : 1, Math.max(0, Math.round(Math.sin(flapT / 9 + i * 2) * 4)));
  });
  const go = maze.me.dx || maze.me.dy;
  for (let i = maze.n - 1; i >= 0; i--) {
    const [x, y] = ckPos(i), to = i ? maze.body[i - 1] : maze.me, b = maze.body[i];
    if (to.x !== b.x) b.face = Math.sign(to.x - b.x);
    chick(x, y, go ? (Math.floor(flapT / 6) + i) % 2 : 0, b.face || maze.me.face);
  }
  const lk = lookOf(animal), [hx, hy] = mzPos(maze.me), ex = hx + maze.me.ox, ey = hy + maze.me.oy, sz = c >= 20 ? 24 : 16;
  ctx.save(); ctx.translate(cx(ex), 0); ctx.scale(maze.me.face, 1);
  blit(lk.frames[go ? Math.floor(flapT / 6) % 2 : 0], -sz / 2, cy(ey) + sz / 2 - sz * (SP + lk.pad) / SP, sz, sz * (SP + lk.pad) / SP);
  ctx.restore();
  const b = maze.bird;
  if (b && b.warn > 0 && b.warn < CK_WARN && maze.intro <= 0) { if (Math.floor(b.warn / 8) % 2) pixText('!', b.dir > 0 ? x0 + 10 : x0 + fw - 10, cy(b.y) - 10, 3, 'center', '#ff6b6b'); }
  else if (b && b.warn <= 0) { ctx.save(); ctx.translate(cx(b.x), 0); ctx.scale(-b.dir, 1); blit(swoopImgs[Math.floor(flapT / 8) % 2], -17, cy(b.y) - 11, 34, 22); ctx.restore(); }   // (the sprite looks left)
  const mx = Math.round((insetL + x0 - 4) / 2);          // the count, on the left
  blit(CHICK_IMGS[0], mx - 9, y0 + 4, 18, 18);
  pixText(String(maze.n), mx, y0 + 28, 3, 'center', '#ffd23f'); pixText('/' + CK_GOAL, mx, y0 + 54, 2, 'center', '#e8e8ff');
  drawPops(x0, y0, c);
  stageHud([{ t: fine ? L('Muévete con las flechas', 'Move with the arrow keys') : L('Desliza el dedo hacia donde quieras ir', 'Swipe the way you want to go'), s: 2, gap: 2 },
    { t: L('Reúne ' + CK_GOAL + ' pollitos en fila', 'Gather ' + CK_GOAL + ' chicks in a line'), s: 2, gap: 2 }, { t: L('Si pisas la fila, se escapan', 'Step on the line and they run away'), s: 2, c: '#7fd0ff' }],
  { clear: L('Fila completa!', 'The line is complete!') });
}
