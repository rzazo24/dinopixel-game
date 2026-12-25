// DinoPixel - fase especial: la excavación, un túnel en busca de fósiles bajo rocas que se caen si se quedan sin tierra.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- the dig (bonus stage) ---------- */
// It takes turns with the others and shares their state (maze, with kind 'dig'), clock, intro and summary. A cut through the ground, seen from the side.
// It moves while the finger (or the key) is down and stops on the next cell when you let go; a quick swipe is one cell. A tunnel is quicker than earth.
// A rock with nothing below shakes and then falls down the tunnel until it breaks. Caught under it, you lose a heart; without hearts the stage ends, not the run.
const DG_COLS = 17, DG_ROWS = 9, DG_GOAL = 14, DG_LIVES = 3;   // the ground (row 0 is the surface, already open); fossils to find
const DG_DIG = 0.055, DG_WALK = 0.12;                    // cells per frame, through earth and along a tunnel
const DG_SHAKE = 42, DG_FALL = 0.15, DG_SAFE = 70;       // frames a rock shakes; cells per frame it falls; frames of protection after a hit
const DG_BONE = 25, DG_SQUASH = 50;                      // points per fossil, and for a mole under a rock (finding them all pays like the others: MZ_CLEAR, MZ_PRIZE)
const DG_MOLE = 0.06, DG_WARN = 80;                      // from the second lap a mole crosses digging, announced at the edge

function makeDig(r, hard) {                              // rocks never touch (not even at the corners), so there is a way to every cell
  const h = Math.min(4, hard), open = Array.from({ length: DG_ROWS }, (_, y) => Array(DG_COLS).fill(!y)), food = {}, rocks = [];
  const at = (x, y) => y * DG_COLS + x, rock = (x, y) => rocks.some((o) => o.x === x && o.y === y);
  for (let i = 0; i < 600 && rocks.length < 9 + h; i++) {
    const x = (r() * DG_COLS) | 0, y = 1 + ((r() * (DG_ROWS - 2)) | 0);
    if (rocks.every((o) => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) > 1)) rocks.push({ x, y, shake: 0, fall: false, gone: 0 });
  }
  rocks.slice(0, 6).forEach((o) => { food[at(o.x, o.y + 1)] = 'bone'; });   // the first ones have a fossil right below
  for (const [what, n] of [['bone', DG_GOAL - 6], ['coin', 6]]) for (let i = 0, k = 0; k < n; i++) {
    const x = (r() * DG_COLS) | 0, y = 2 + ((r() * (DG_ROWS - 2)) | 0);
    if (food[at(x, y)] || rock(x, y) || (i < 400 && Object.keys(food).some((c) => Math.abs(c % DG_COLS - x) + Math.abs(((c / DG_COLS) | 0) - y) < 2))) continue;
    food[at(x, y)] = what; k++;
  }
  return { open, food, rocks };
}
function startDig() {
  const r = courseRand(runSeed, 14e6 + Math.floor(score / BIOME_LEN));
  enterStage({
    kind: 'dig', r, ...makeDig(r, lap), n: 0, lives: DG_LIVES, safe: 0, dir: null, next: null, bits: [], mole: null,
    me: { x: DG_COLS >> 1, y: 0, dx: 0, dy: 0, p: 0, face: 1 },
  });
  if (lap) maze.mole = dgMole();
}
const dgRock = (x, y) => maze.rocks.find((o) => !o.fall && !o.gone && o.x === x && o.y === y);
const dgIn = (x, y) => x >= 0 && x < DG_COLS && y >= 0 && y < DG_ROWS;
function dgMole() {                                      // along a row without rocks: the last one never has any
  const dir = maze.r() < 0.5 ? 1 : -1, free = Array.from({ length: DG_ROWS - 1 }, (_, i) => i + 1).filter((y) => !maze.rocks.some((o) => !o.gone && Math.ceil(o.y) === y)), y = free[(maze.r() * free.length) | 0];
  return { dir, y, x: dir > 0 ? -1 : DG_COLS, warn: DG_WARN + 40 * Math.max(0, 5 - lap) };
}
function dgPress(dx, dy) { if (!maze.outro) maze.dir = maze.next = [dx, dy]; }
function dgLetGo(d) { if (maze && maze.kind === 'dig' && (!d || maze.dir && maze.dir[0] === d[0] && maze.dir[1] === d[1])) maze.dir = null; }
function dgOpen(x, y) {
  if (!dgIn(x, y) || maze.open[y][x]) return;
  maze.open[y][x] = true;
  for (let i = 0; i < 5; i++) maze.bits.push({ x: x + 0.2 + Math.random() * 0.6, y: y + 0.3 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.06, vy: -0.04 * Math.random(), t: 22 });
}
function dgLand() {                                      // on a cell: what was buried there
  const e = maze.me, k = e.y * DG_COLS + e.x, f = maze.food[k];
  if (!f) return;
  delete maze.food[k];
  if (f === 'coin') { mzScore(COIN_POINTS); earnCoins(coinValue({})); maze.coins++; mzPop('+' + COIN_POINTS, '#ffd23f'); sfx.coin(); return; }
  maze.n++; mzScore(DG_BONE); mzPop('+' + DG_BONE, '#f4ead0'); beep(400 + maze.n * 30, 800 + maze.n * 30, 0.08, 'square', 0.04); haptic(15);
  if (maze.n < DG_GOAL) return;
  mzScore(MZ_CLEAR); stats.bonus += MZ_PRIZE; stats.digs = (stats.digs || 0) + 1;
  endMaze('clear');
}
function dgMove(dt) {
  const e = maze.me;
  if (maze.next && (e.dx || e.dy) && maze.next[0] === -e.dx && maze.next[1] === -e.dy) { mzTurn(e); maze.next = null; }   // back out of there, even half way
  let left = dt;                                         // in frames: earth and tunnel go at different speeds
  while (left > 1e-9 && !maze.outro) {
    if (!e.dx && !e.dy) {
      const d = maze.next || maze.dir; maze.next = null;
      if (!d) return;
      if (d[0]) e.face = d[0];
      if (!dgIn(e.x + d[0], e.y + d[1]) || dgRock(e.x + d[0], e.y + d[1])) return;
      [e.dx, e.dy] = d;
    }
    const v = maze.open[e.y + e.dy][e.x + e.dx] && !e.slow ? DG_WALK : DG_DIG, step = Math.min(left, (1 - e.p) / v);
    e.slow = v === DG_DIG;                               // (a cell opens half way, but it is earth to the end)
    e.p += step * v; left -= step;
    if (e.p >= 0.5) dgOpen(e.x + e.dx, e.y + e.dy);
    if (e.p < 1 - 1e-9) return;
    e.x += e.dx; e.y += e.dy; e.dx = e.dy = e.p = 0; e.slow = false; dgLand();
  }
}
function dgRocks(dt) {
  const [mx, my] = mzPos(maze.me);
  for (const o of maze.rocks) {
    if (o.gone) { o.gone += dt; continue; }
    if (!o.fall) {
      if (o.shake) { if ((o.shake += dt) >= DG_SHAKE - 3 * Math.min(4, lap)) { o.fall = true; o.y0 = o.y; dgOpen(o.x, o.y); } } else if (dgIn(o.x, o.y + 1) && maze.open[o.y + 1][o.x]) { o.shake = 0.01; beep(150, 110, 0.12, 'square', 0.04); }
      continue;
    }
    const floor = Math.floor(o.y + 1e-9);
    o.y += DG_FALL * dt;
    for (let y = floor; y < o.y; y++) if (!dgIn(o.x, y + 1) || !maze.open[y + 1][o.x]) { o.y = y; o.gone = 1; beep(120, 50, 0.12, 'square', 0.06); break; }   // it breaks where the tunnel ends
    const m = maze.mole;
    if (m && m.warn <= 0 && Math.abs(m.x - o.x) < 0.7 && Math.abs(m.y - o.y) < 0.7) { maze.pops.push({ text: '+' + DG_SQUASH, color: '#7fd0ff', x: o.x, y: m.y, t: 50 }); mzScore(DG_SQUASH); sfx.coin(); o.gone = 1; maze.mole = dgMole(); }
    if (maze.safe <= 0 && Math.abs(mx - o.x) < 0.6 && Math.abs(my - o.y) < 0.75) { o.gone = 1; dgHurt(); if (maze.outro) return; }
  }
  maze.rocks = maze.rocks.filter((o) => o.gone < 25);
}
function dgHurt() {
  if (!--maze.lives) return endMaze('hit');
  maze.safe = DG_SAFE; mzPop('-1', '#ff6b6b'); sfx.die(); haptic(60);
}
function updateDig(dt) {
  if (maze.safe > 0) maze.safe -= dt;
  maze.bits.forEach((b) => { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 0.004 * dt; b.t -= dt; }); maze.bits = maze.bits.filter((b) => b.t > 0);
  dgMove(dt);
  if (!maze.outro) dgRocks(dt);
  if (maze.outro) return;
  const m = maze.mole;
  if (m && m.warn > 0) m.warn -= dt;
  else if (m) {
    m.x += m.dir * (DG_MOLE + 0.005 * Math.min(4, lap)) * dt;
    const x = Math.round(m.x), [mx, my] = mzPos(maze.me);
    if (dgIn(x, m.y) && !maze.food[m.y * DG_COLS + x] && !dgRock(x, m.y)) dgOpen(x, m.y);   // it digs round fossils and rocks
    if (maze.safe <= 0 && Math.abs(m.x - mx) + Math.abs(m.y - my) < 0.7) { dgHurt(); if (maze.outro) return; }
    if (m.x < -1.5 || m.x > DG_COLS + 0.5) maze.mole = dgMole();
  }
  if ((maze.t -= dt) <= 0) endMaze('time');
}

/* ---------- drawing ---------- */
const BONE_IMGS = [                                      // a bone, a skull and some ribs
  ['.ww......', 'wwww.....', 'wwwwd....', '.wwwww...', '...wwwww.', '....dwwww', '.....wwww', '......ww.'],
  ['..wwwww..', '.wwwwwww.', 'wwkkwkkww', 'wwkkwkkww', 'wwwwkwwww', '.wwwwwww.', '..wdwdw..', '..wdwdw..'],
  ['....w....', '.wwwwwww.', 'w...w...w', 'w.wwwww.w', '.w..w..w.', '..wwwww..', '.w..w..w.', '....w....'],
].map((rows) => sprite(rows, { w: '#f4ead0', d: '#bfae88', k: '#3a2c22' }));
const MOLE_IMGS = ['.p.....p....', '..p...p.....'].map((feet) => sprite(['..bbbbbb....', '.bbbbbbbbb..', 'bbbbbbbkbbb.', 'bbbbbbbbbbpp', 'bbbbbbbbbbb.', '.cccccccccw.', feet], { b: '#6b5648', c: '#8d7766', k: '#101018', p: '#ff9bb0', w: '#ffffff' }));   // (it looks right)
const DG_ROCK = { f: '#8d847c', s: '#5f574f', m: '#a9a096' }, DG_ROCK_IMG = sprite(ballRows(12, [[3, 4], [4, 5], [8, 7], [6, 2]]), DG_ROCK);
function drawDig() {
  const pal = { ...DAY, ...BIOMES[biome].day }, earth = mix(pal.ground, '#5a3a22', 0.45), hole = mix(mix(pal.ground, '#1b1b3a', 0.8), '#000000', 0.35);
  ctx.fillStyle = mix('#12132b', '#000000', 0.35); ctx.fillRect(0, 0, W, H);
  const c = Math.max(8, Math.floor(Math.min((H - 62) / DG_ROWS, (W - insetL - insetR - 92) / DG_COLS))), fw = c * DG_COLS, fh = c * DG_ROWS;   // (92: the count and the hearts fit on the left)
  const x0 = Math.round(insetL + (W - insetL - insetR - fw) / 2), y0 = Math.round(50 + (H - 58 - fh) / 2), e = maze.me;
  const cx = (x) => Math.round(x0 + (x + 0.5) * c), cy = (y) => Math.round(y0 + (y + 0.5) * c), isOpen = (x, y) => dgIn(x, y) && maze.open[y][x];
  ctx.fillStyle = pal.lip; ctx.fillRect(x0 - 4, y0 - 4, fw + 8, fh + 8);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, fw, fh); ctx.clip();
  ctx.fillStyle = pal.skyB; ctx.fillRect(x0, y0, fw, c);
  for (let y = 1; y < DG_ROWS; y++) {                    // darker the deeper, with specks and pebbles
    const base = mix(earth, '#000000', 0.05 * y), dot = mix(base, '#000000', 0.22), lite = mix(base, '#ffffff', 0.14);
    for (let x = 0; x < DG_COLS; x++) {
      const px = x0 + x * c, py = y0 + y * c, s = (x * 7 + y * 13) % 11;
      ctx.fillStyle = maze.open[y][x] ? hole : base; ctx.fillRect(px, py, c, c);
      if (maze.open[y][x]) continue;
      ctx.fillStyle = dot; ctx.fillRect(px + (s * 5) % (c - 4), py + (s * 9 + 4) % (c - 4), 4, 3); ctx.fillRect(px + (s * 11 + 9) % (c - 3), py + (s * 3 + 13) % (c - 3), 3, 2);
      ctx.fillStyle = lite; ctx.fillRect(px + (s * 8 + 6) % (c - 3), py + (s * 6 + 9) % (c - 3), 3, 2);
      ctx.fillStyle = mix(base, '#000000', 0.4);         // the edge of the tunnels
      if (isOpen(x - 1, y)) ctx.fillRect(px, py, 2, c);
      if (isOpen(x + 1, y)) ctx.fillRect(px + c - 2, py, 2, c);
      if (y > 1 && isOpen(x, y - 1)) ctx.fillRect(px, py, c, 2);
      if (isOpen(x, y + 1)) ctx.fillRect(px, py + c - 2, c, 2);
    }
  }
  for (let x = 0; x < DG_COLS; x++) if (!maze.open[1][x]) { ctx.fillStyle = pal.lip; ctx.fillRect(x0 + x * c, y0 + c, c, 4); }   // the ground outside
  const [ex, ey] = mzPos(e);
  if ((e.dx || e.dy) && !isOpen(e.x + e.dx, e.y + e.dy)) {   // the bite being taken
    const b = Math.round(c * e.p); ctx.fillStyle = hole;
    ctx.fillRect(x0 + (e.x + e.dx) * c + (e.dx < 0 ? c - b : 0), y0 + (e.y + e.dy) * c + (e.dy < 0 ? c - b : 0), e.dx ? b : c, e.dy ? b : c);
  }
  Object.keys(maze.food).forEach((k) => {
    const x = k % DG_COLS, y = (k / DG_COLS) | 0, s = Math.round(c * 0.66);
    if (maze.food[k] === 'coin') blit(COINS[Math.floor(flapT / 10) % 2], cx(x) - 7, cy(y) - 7, 14, 14); else blit(BONE_IMGS[(x * 3 + y) % 3], cx(x) - (s >> 1), cy(y) - (s >> 1), s, Math.round(s * 10 / 11));
  });
  const m = maze.mole;
  if (m && m.warn > 0 && m.warn < DG_WARN && maze.intro <= 0) { if (Math.floor(m.warn / 8) % 2) pixText('!', m.dir > 0 ? x0 + 10 : x0 + fw - 10, cy(m.y) - 10, 3, 'center', '#ff6b6b'); }
  else if (m && m.warn <= 0) { const w = Math.round(c * 1.2), h = Math.round(w * 9 / 14); ctx.save(); ctx.translate(cx(m.x), 0); ctx.scale(m.dir, 1); blit(MOLE_IMGS[Math.floor(flapT / 6) % 2], -(w >> 1), cy(m.y) + (c >> 1) - h, w, h); ctx.restore(); }
  maze.rocks.forEach((o) => {
    if (o.gone) { ctx.fillStyle = DG_ROCK.f; for (let i = 0; i < 6; i++) ctx.fillRect(cx(o.x + Math.cos(i * 1.1) * o.gone * 0.03) - 2, Math.round(cy(o.y) + (c >> 2) + Math.sin(i * 1.7) * o.gone * 0.4), 4, 4); return; }
    const wob = o.shake && !o.fall ? Math.floor(flapT / 3) % 2 * 2 - 1 : 0;
    blit(DG_ROCK_IMG, x0 + o.x * c + wob, Math.round(y0 + o.y * c), c, c);
  });
  const lk = lookOf(animal), sz = Math.max(16, Math.floor(c * 0.9 / 8) * 8), moving = e.dx || e.dy, th = sz * (SP + lk.pad) / SP;
  if (maze.end !== 'hit' && maze.safe <= 0 || Math.floor(flapT / 5) % 2) {
    ctx.save(); ctx.translate(cx(ex), 0); ctx.scale(e.face, 1); blit(lk.frames[moving ? Math.floor(flapT / 6) % 2 : 0], -sz / 2, cy(ey) + (c >> 1) - th, sz, th); ctx.restore();
  }
  ctx.fillStyle = mix(earth, '#ffffff', 0.15); maze.bits.forEach((b) => ctx.fillRect(Math.round(x0 + b.x * c), Math.round(y0 + b.y * c), 3, 3));
  ctx.restore();
  const mx = Math.round((insetL + x0 - 4) / 2);          // the count and the hearts, on the left
  blit(BONE_IMGS[1], mx - 10, y0 + 2, 20, 18);
  pixText(String(maze.n), mx, y0 + 26, 3, 'center', '#ffd23f'); pixText('/' + DG_GOAL, mx, y0 + 52, 2, 'center', '#e8e8ff');
  for (let i = 0; i < maze.lives; i++) blit(PERK_IMGS.second, mx - 9, y0 + 76 + i * 22, 18, 18);
  drawPops(x0, y0, c);
  stageHud([{ t: fine ? L('Mantén las flechas para cavar', 'Hold the arrow keys to dig') : L('Desliza y mantén el dedo para cavar', 'Swipe and hold your finger to dig'), s: 2, gap: 2 },
    { t: L('Desentierra ' + DG_GOAL + ' fósiles', 'Unearth ' + DG_GOAL + ' fossils'), s: 2, gap: 2 }, { t: L('Sin tierra debajo, las rocas caen', 'With no earth below, rocks fall'), s: 2, c: '#7fd0ff' }],
  { clear: L('Esqueleto completo!', 'The skeleton is complete!'), hit: L('Te han aplastado!', 'You got squashed!') });
}
