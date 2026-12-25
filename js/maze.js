// DinoPixel - fases especiales entre zonas (lo común a todas) y la primera de ellas: un laberinto visto desde arriba.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- bonus stages ---------- */
// Beating the second zone's boss (3000 points) opens one, and later any boss after MZ_EVERY seconds of running. The run waits meanwhile:
// nothing there can end it. They take turns, starting with either; whichever is on lives in `maze`, and its kind says which one it is.
const STAGES = { maze: () => startMaze(), cross: () => startCross(), chicks: () => startChicks(), climb: () => startClimb(), dig: () => startDig(), eggs: () => startEggs(), memo: () => startMemo() }, STAGE_IDS = Object.keys(STAGES);
const STAGE_ONLY = (location.search.match(/[?&]stage=(\w+)/) || [])[1];   // ?stage=maze|cross|chicks|climb|dig|eggs|memo: always that one, to try it out
function stageKind(n) { return STAGE_IDS.includes(STAGE_ONLY) ? STAGE_ONLY : STAGE_IDS[(n + ((courseRand(runSeed, 7e6)() * STAGE_IDS.length) | 0)) % STAGE_IDS.length]; }
function startStage() { STAGES[stageKind(stageN++)](); }
function enterStage(o) {
  portal = null;
  maze = { t: MZ_TIME, intro: MZ_INTRO, outro: 0, end: '', pts: 0, coins: 0, pops: [], want: null, ...o };
  obstacles = []; items = []; patternQ = []; popups = []; dust = []; shakeT = 0; jumpHeld = false; bufT = 0;
  P.h = 0; P.vy = 0; P.fly = 0; P.doubled = false; P.fast = false; P.ball = 0; P.hops = 0; P.land = 0;
  sfx.unlock(); haptic([40, 60, 40]);
}

/* ---------- the maze ---------- */
// Run through the corridors eating crumbs and coins; birds chase you; a star scares them for a while and lets you catch them.
// It ends when you eat everything, get caught or run out of time, and you keep whatever you got.
const MZ_COLS = 21, MZ_ROWS = 11;                        // odd: corridors on odd cells, walls between them
const MZ_TIME = 2400, MZ_INTRO = 150, MZ_OUTRO = 130, MZ_SCARE = 420;   // frames: 40 s to play, 7 s of scared birds
const MZ_EVERY = 120;                                    // seconds of running (the maze itself does not count) between two mazes
const MZ_SPEED = 0.1, MZ_BIRD = 0.06, MZ_BIRD_MAX = 0.08;   // cells per frame; birds get a little faster every lap
const MZ_CRUMB = 5, MZ_CATCH = 50, MZ_CLEAR = 250, MZ_PRIZE = 25;   // points per crumb / bird / whole maze (it stays under a zone), and coins for clearing it
const EXTRAS_ON = !/[?&]extras=off/.test(location.search);   // (tests of other things jump over the scores where mazes and events come up)
const MZ_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Left half: a random spanning tree without dead ends plus a few loops. Right half: its mirror, joined through three gaps.
function makeMaze(r) {
  const open = Array.from({ length: MZ_ROWS }, () => Array(MZ_COLS).fill(false)), hw = 5, hh = 5;
  const pick = (a) => a[(r() * a.length) | 0], inside = (i, j) => i >= 0 && j >= 0 && i < hw && j < hh;
  const wall = (i, j, [dx, dy]) => [2 * j + 1 + dy, 2 * i + 1 + dx];   // the cell between a node and its neighbour
  const isOpen = (i, j, d) => { const [y, x] = wall(i, j, d); return open[y][x]; };
  const dig = (i, j, d) => { const [y, x] = wall(i, j, d); open[y][x] = true; };
  const stack = [[0, 2]]; open[5][1] = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const next = MZ_DIRS.filter(([dx, dy]) => inside(i + dx, j + dy) && !open[2 * (j + dy) + 1][2 * (i + dx) + 1]);
    if (!next.length) { stack.pop(); continue; }
    const d = pick(next); dig(i, j, d); open[2 * (j + d[1]) + 1][2 * (i + d[0]) + 1] = true; stack.push([i + d[0], j + d[1]]);
  }
  const rows = [0, 1, 2, 3, 4]; rows.splice((r() * 5) | 0, 1); rows.splice((r() * 4) | 0, 1);
  rows.forEach((j) => { open[2 * j + 1][MZ_COLS >> 1] = true; });
  const exits = (i, j) => MZ_DIRS.filter((d) => isOpen(i, j, d)).length;
  const closed = (i, j) => MZ_DIRS.filter((d) => inside(i + d[0], j + d[1]) && !isOpen(i, j, d));
  for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) if (exits(i, j) < 2) dig(i, j, pick(closed(i, j)));
  for (let n = 0; n < 2; n++) { const i = (r() * hw) | 0, j = (r() * hh) | 0, c = closed(i, j); if (c.length) dig(i, j, pick(c)); }
  for (let y = 0; y < MZ_ROWS; y++) for (let x = 0; x < MZ_COLS >> 1; x++) open[y][MZ_COLS - 1 - x] = open[y][x];
  // what lies on the floor: crumbs everywhere, a star in two opposite corners and six coins
  const food = open.map((row) => row.map((o) => (o ? 'crumb' : null)));
  food[5][1] = null;
  if (r() < 0.5) { food[1][1] = food[9][19] = 'star'; } else { food[9][1] = food[1][19] = 'star'; }
  const spots = [];                                      // (not the corners: a mirrored coin could land on a star)
  for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) if ((i || j % 4) && food[2 * j + 1][2 * i + 1] === 'crumb') spots.push([2 * i + 1, 2 * j + 1]);
  for (let n = 0; n < 3; n++) { const [x, y] = spots.splice((r() * spots.length) | 0, 1)[0]; food[y][x] = food[y][MZ_COLS - 1 - x] = 'coin'; }
  return { open, food };
}

function startMaze() {
  const zn = Math.floor(score / BIOME_LEN), m = makeMaze(courseRand(runSeed, 1e6 + zn));   // same maze for both sides of a duel
  const birds = [[19, 5], [19, 1], [19, 9]].slice(0, lap ? 3 : 2);   // a third bird from the second lap
  enterStage({
    kind: 'maze', turns: [], askedAt: -99, came: null, ...m, left: m.food.flat().filter(Boolean).length, scare: 0,
    me: { x: 1, y: 5, dx: 0, dy: 0, p: 0, face: 1 },
    birds: birds.map(([x, y], i) => ({ x, y, hx: x, hy: y, dx: 0, dy: 0, p: 0, i, wait: i * 90 })),
  });
}
// the climb and the eggs: only sideways, while the key is down or behind the finger (maze.cols wide, maze.cell() px each)
const sideways = () => !!maze && (maze.kind === 'climb' || maze.kind === 'eggs');
function sideDrag(px) {                                  // the finger moved this many logical px: a short movement goes a long way
  if (!maze.outro) maze.tx = Math.max(0.5, Math.min(maze.cols - 0.5, (maze.tx === null ? maze.me.x : maze.tx) + px * 1.4 / maze.cell()));
}
function sideMove(dt, key, finger) {                     // key, finger: cells per frame at most
  const e = maze.me; let vx = 0;
  if (maze.dir) { vx = maze.dir * key * dt; maze.tx = null; } else if (maze.tx !== null) vx = Math.max(-finger * dt, Math.min(finger * dt, maze.tx - e.x));
  e.x = Math.max(0.5, Math.min(maze.cols - 0.5, e.x + vx));
  e.go = Math.abs(vx) > 0.01; if (e.go) e.face = Math.sign(vx);
}
function mazeDir(dx, dy) { if (maze && !maze.outro && maze.kind === 'maze') return mzPress(dx, dy); if (maze && !maze.outro && maze.kind === 'chicks') return ckDir(dx, dy); if (maze && maze.kind === 'dig') return dgPress(dx, dy); if (maze && maze.kind === 'memo') return mmPick(dx < 0 ? 0 : dy > 0 ? 1 : dy < 0 ? 2 : 3); if (sideways()) { if (dx) maze.dir = dx; return; } if (maze && !maze.outro && !(maze.kind === 'cross' && (maze.intro > 0 || maze.slide > 0))) maze.want = [dx, dy]; }   // (in the crossing, a press too early would be a hop onto the road)
const mzOpen = (x, y) => !!(maze.open[y] && maze.open[y][x]);
const mzPos = (e) => [e.x + e.dx * e.p, e.y + e.dy * e.p];
function mzPop(text, color) { const [x, y] = mzPos(maze.me); maze.pops.push({ text, color, x, y, t: 50 }); }
function mzScore(n) { score += n; maze.pts += n; calmPts += n; }

function mazeEat(x, y) {
  const f = maze.food[y][x];
  if (!f) return;
  maze.food[y][x] = null; maze.left--;
  if (f === 'coin') { mzScore(COIN_POINTS); earnCoins(coinValue({})); maze.coins++; sfx.coin(); }
  else if (f === 'star') { maze.scare = MZ_SCARE; sfx.power(); haptic(30); maze.birds.forEach((b) => { if (b.dx || b.dy) mzTurn(b); }); }
  else { mzScore(MZ_CRUMB); beep(maze.left % 2 ? 520 : 620, 560, 0.03, 'square', 0.02); }
  if (!maze.left) {
    mzScore(MZ_CLEAR); stats.bonus += MZ_PRIZE; stats.mazes = (stats.mazes || 0) + 1;
    endMaze('clear');
  }
}
function endMaze(how) {
  maze.end = how; maze.outro = MZ_OUTRO;
  if (how === 'caught' || how === 'hit') { sfx.die(); haptic(60); } else if (how === 'clear') { sfx.unlock(); haptic([40, 60, 40]); } else sfx.mile();
  saveStats(); checkAch();
}
function leaveMaze() {                                   // back to the run: a clear road and a moment of protection
  maze = null; mazeAt = runTime; P.inv = Math.max(P.inv, 90); distSince = 0; gap = 420; jumpHeld = false; comeBack();
}
function mzTurn(e) { e.x += e.dx; e.y += e.dy; e.dx = -e.dx; e.dy = -e.dy; e.p = 1 - e.p; }   // half way along: go back
// Turns are asked for ahead of time and wait in line (up to MZ_AHEAD): each one is taken at the first way there is. Two quick ones are both done, in order;
// a later one (MZ_QUICK frames) means you changed your mind and replaces them. And one asked for just after going past its way still counts.
const MZ_AHEAD = 3, MZ_QUICK = 40, MZ_LATE = 0.6;
function mzPress(dx, dy) {
  const e = maze.me, q = maze.turns, is = (d, x, y) => !!d && d[0] === x && d[1] === y;
  if (flapT - maze.askedAt > MZ_QUICK) q.length = 0;
  if (q.length && is(q[q.length - 1], -dx, -dy)) q.pop();  // up and then down: you meant down
  if (is(q[q.length - 1] || (e.dx || e.dy ? [e.dx, e.dy] : null), dx, dy)) return;   // already on it (a long swipe says it many times)
  maze.askedAt = flapT;
  if (!q.length && (e.dx || e.dy)) {
    if (is([e.dx, e.dy], -dx, -dy)) return mzTurn(e);    // back the way you came, at once
    if (e.p < MZ_LATE && is(maze.came, e.dx, e.dy) && mzOpen(e.x + dx, e.y + dy)) mzTurn(e);   // straight past the way a moment ago: back to it
  }
  if (q.length === MZ_AHEAD) q.pop();
  q.push([dx, dy]);
}
function mzWay() {                                       // on a cell: where to go next; false: it stops
  const e = maze.me, q = maze.turns, on = (e.dx || e.dy) && mzOpen(e.x + e.dx, e.y + e.dy);
  maze.came = e.dx || e.dy ? [e.dx, e.dy] : null;
  while (q.length) {
    if (mzOpen(e.x + q[0][0], e.y + q[0][1])) { [e.dx, e.dy] = q.shift(); return true; }
    if (on) return true;                                 // not here: maybe at the next one
    q.shift();                                           // the end of the corridor and no way there: on to the next one
  }
  if (!on) e.dx = e.dy = 0;
  return on;
}
function mzPlayer(dt) {
  const e = maze.me;
  let left = MZ_SPEED * dt;
  if (!e.dx && !e.dy) mzWay();
  while (left > 0 && !maze.outro && (e.dx || e.dy)) {
    const step = Math.min(left, 1 - e.p); e.p += step; left -= step;
    if (e.p < 1 - 1e-9) break;
    e.x += e.dx; e.y += e.dy; e.p = 0; mazeEat(e.x, e.y); mzWay();
  }
  if (e.dx) e.face = e.dx;
}
function mzBird(b, dt) {
  if (b.wait > 0) { b.wait -= dt; return; }
  let left = Math.min(MZ_BIRD_MAX, MZ_BIRD + 0.005 * lap) * (maze.scare > 0 ? 0.6 : 1) * dt;
  while (left > 0) {
    if (!b.dx && !b.dy) {
      // never turns back on its own; usually takes the way closest to its target (or furthest when scared), sometimes any
      const [mx, my] = [maze.me.x, maze.me.y], ahead = b.i === 1 ? 4 : 0;
      const tx = mx + maze.me.dx * ahead, ty = my + maze.me.dy * ahead;
      let ways = MZ_DIRS.filter(([dx, dy]) => mzOpen(b.x + dx, b.y + dy));
      if (ways.length > 1 && b.last) ways = ways.filter(([dx, dy]) => dx !== -b.last[0] || dy !== -b.last[1]);
      const far = ([dx, dy]) => (Math.abs(b.x + dx - tx) + Math.abs(b.y + dy - ty)) * (maze.scare > 0 ? -1 : 1);
      const d = Math.random() < (b.i === 2 ? 0.55 : 0.3) ? ways[(Math.random() * ways.length) | 0] : ways.slice().sort((p, q) => far(p) - far(q))[0];
      [b.dx, b.dy] = d; b.last = d;
    }
    const step = Math.min(left, 1 - b.p); b.p += step; left -= step;
    if (b.p < 1 - 1e-9) break;
    b.x += b.dx; b.y += b.dy; b.dx = 0; b.dy = 0; b.p = 0;
  }
}
function updateMaze(dt) {
  stats.timeSec += dt / 60 / simPace();
  flapT += dt;
  if (maze.kind === 'cross') maze.clock += dt;            // the traffic never stops
  if (maze.intro > 0) { maze.intro -= dt; return; }
  if (maze.outro) { if ((maze.outro -= dt) <= 0) leaveMaze(); return; }
  maze.pops.forEach((p) => { p.t -= dt; }); maze.pops = maze.pops.filter((p) => p.t > 0);
  if (maze.kind === 'cross') return updateCross(dt);
  if (maze.kind === 'chicks') return updateChicks(dt);
  if (maze.kind === 'climb') return updateClimb(dt);
  if (maze.kind === 'dig') return updateDig(dt);
  if (maze.kind === 'eggs') return updateEggs(dt);
  if (maze.kind === 'memo') return updateMemo(dt);
  if (maze.scare > 0) maze.scare -= dt;
  mzPlayer(dt);
  if (maze.outro) return;
  const [mx, my] = mzPos(maze.me);
  for (const b of maze.birds) {
    mzBird(b, dt);
    const [bx, by] = mzPos(b);
    if (b.wait > 0 && maze.scare > 0 || Math.abs(bx - mx) + Math.abs(by - my) > 0.7) continue;
    if (maze.scare > 0) {                                // caught: back to its corner for a while
      mzPop('+' + MZ_CATCH, '#7fd0ff'); mzScore(MZ_CATCH); sfx.coin(); haptic(20);
      Object.assign(b, { x: b.hx, y: b.hy, dx: 0, dy: 0, p: 0, last: null, wait: Math.max(180, maze.scare) });
    } else return endMaze('caught');
  }
  if ((maze.t -= dt) <= 0) endMaze('time');
}

/* ---------- drawing ---------- */
function drawMaze() {
  if (maze.kind === 'cross') return drawCross();
  if (maze.kind === 'chicks') return drawChicks();
  if (maze.kind === 'climb') return drawClimb();
  if (maze.kind === 'dig') return drawDig();
  if (maze.kind === 'eggs') return drawEggs();
  if (maze.kind === 'memo') return drawMemo();
  const wall = mix(BIOMES[biome].day.hill2 || DAY.hill2, '#1b1b3a', 0.35), dark = mix(wall, '#000000', 0.35), lite = mix(wall, '#ffffff', 0.25), floor = '#12132b';
  ctx.fillStyle = mix(floor, '#000000', 0.35); ctx.fillRect(0, 0, W, H);
  const top = 50, c = Math.max(8, Math.floor(Math.min((H - top - 8) / MZ_ROWS, (W - insetL - insetR - 16) / MZ_COLS)));
  const x0 = Math.round(insetL + (W - insetL - insetR - c * MZ_COLS) / 2), y0 = Math.round(top + (H - top - 8 - c * MZ_ROWS) / 2);
  ctx.fillStyle = floor; ctx.fillRect(x0, y0, c * MZ_COLS, c * MZ_ROWS);
  for (let y = 0; y < MZ_ROWS; y++) for (let x = 0; x < MZ_COLS; x++) {
    const px = x0 + x * c, py = y0 + y * c, f = maze.food[y][x];
    if (!maze.open[y][x]) {
      ctx.fillStyle = wall; ctx.fillRect(px, py, c, c);
      if (!mzOpen(x, y - 1)) { /* wall above: one block */ } else { ctx.fillStyle = lite; ctx.fillRect(px, py, c, 2); }
      if (mzOpen(x, y + 1)) { ctx.fillStyle = dark; ctx.fillRect(px, py + c - 4, c, 4); }
    } else if (f === 'crumb') { ctx.fillStyle = '#ffe9b0'; ctx.fillRect(px + (c >> 1) - 1, py + (c >> 1) - 1, 3, 3); }
    else if (f) {
      const s = f === 'star' ? 16 + Math.round(Math.sin(flapT / 8)) * 2 : 14;
      blit(f === 'star' ? STAR_IMG : COINS[Math.floor(flapT / 10) % 2], px + ((c - s) >> 1), py + ((c - s) >> 1), s, s);
    }
  }
  const at = (e) => { const [x, y] = mzPos(e); return [Math.round(x0 + (x + 0.5) * c), Math.round(y0 + (y + 0.5) * c)]; };
  const scared = maze.scare > 0 && (maze.scare > 100 || Math.floor(maze.scare / 10) % 2);
  maze.birds.forEach((b) => {
    if (b.wait > 0 && maze.scare > 0) return;            // caught: it comes back when the scare is over
    const [x, y] = at(b), img = (HALLOWEEN ? batNightImgs : birdImgs)[Math.floor(flapT / 10) % 2];
    if (b.dx) b.face = -b.dx;                            // (the sprite looks left)
    ctx.save(); ctx.translate(x, 0); ctx.scale(b.face || 1, 1); blit(scared ? tint(img, '#7fd0ff') : img, -14, y - 9, 28, 18); ctx.restore();
  });
  const lk = lookOf(animal), moving = maze.me.dx || maze.me.dy, [mx, my] = at(maze.me), sz = c >= 20 ? 24 : 16;
  if (maze.end !== 'caught' || Math.floor(flapT / 5) % 2) {
    ctx.save(); ctx.translate(mx, 0); ctx.scale(maze.me.face, 1);   // it faces the way it goes
    blit(lk.frames[moving ? Math.floor(flapT / 6) % 2 : 0], -sz / 2, my + sz / 2 - sz * (SP + lk.pad) / SP, sz, sz * (SP + lk.pad) / SP);
    ctx.restore();
  }
  drawPops(x0, y0, c);
  stageHud([{ t: fine ? L('Muévete con las flechas', 'Move with the arrow keys') : L('Desliza el dedo hacia donde quieras ir', 'Swipe the way you want to go'), s: 2, gap: 2 },
    { t: L('Cómetelo todo y evita a los pájaros', 'Eat everything and avoid the birds'), s: 2, gap: 2 }, { t: L('Con una estrella puedes atraparlos', 'With a star you can catch them'), s: 2, c: '#7fd0ff' }],
  { clear: L('Laberinto completo!', 'Maze cleared!'), caught: L('Te han pillado!', 'Caught!') });
}
function drawPops(x0, y0, c) { maze.pops.forEach((p) => pixText(p.text, x0 + (p.x + 0.5) * c, y0 + p.y * c - 14 - (50 - p.t) * 0.4, 2, 'center', p.color)); }
function stageHud(how, ends) {                           // score, clock, the notice at the start (how to play) and the summary (ends: titles by maze.end)
  if (!hudBottom || flapT % 30 < 1) measureHud();
  drawHUD();
  if (paused) return;
  // time left, between the pause button and the score
  const right = W - 86 - insetR - 94 - 12, w = Math.min(160, right - hudLeft), bx = Math.round((hudLeft + right - w) / 2), k = Math.max(0, maze.t / MZ_TIME);
  pixText(Math.ceil(Math.max(0, maze.t) / 60) + ' s', bx + w / 2, 10, 2, 'center', k < 0.25 ? '#ff6b6b' : '#ffffff');
  ctx.fillStyle = '#000000'; ctx.fillRect(bx, 30, w, 8);
  ctx.fillStyle = k < 0.25 ? '#ff6b6b' : '#9be564'; ctx.fillRect(bx + 2, 32, Math.round((w - 4) * k), 4);
  if (maze.intro <= 0 && !maze.outro) return;
  const lines = maze.intro > 0
    ? [{ t: L('Fase especial!', 'Bonus stage!'), s: 2, gap: 2 }, { t: STAGE_NAMES[maze.kind], s: 4, c: '#ffd23f', gap: 6 }, ...how]
    : [{ t: ends[maze.end] || L('Tiempo!', 'Time is up!'), s: 4, c: '#ffd23f', gap: 6 },
      { t: '+' + maze.pts + L(' puntos', ' points') + (maze.coins ? L(', monedas: ', ', coins: ') + maze.coins : ''), s: 2, gap: 2 },
      ...(maze.end === 'clear' && runMode !== 'zen' ? [{ t: L('Premio: +', 'Prize: +') + MZ_PRIZE + L(' monedas', ' coins'), s: 2, c: '#9be564', gap: 2 }] : []),
      { t: L('La carrera sigue!', 'The run goes on!'), s: 2, c: '#9be564' }];
  ctx.fillStyle = 'rgba(10,10,30,.72)'; ctx.fillRect(0, 48, W, H - 48);
  stackLines(lines, H * 0.36, 54);
}
