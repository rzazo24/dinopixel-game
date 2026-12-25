// DinoPixel - fase especial: memoria, cuatro animales que cantan por turnos y hay que repetir la canción.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- the choir (bonus stage) ---------- */
// It takes turns with the others and shares their state (maze, with kind 'memo'), clock, intro and summary.
// Four singers, each with its colour and its note. They sing a tune and you repeat it by tapping them; every round adds one more note to the same tune.
// A wrong one costs a heart and they sing it again. From the second lap two of them swap places right before your turn.
// maze.who: which singer stands in each place, left to right. maze.phase: show (they sing) - swap - play (your turn) - good / bad (a moment to see it) - show...
const MM_FIRST = 3, MM_ROUNDS = 5, MM_LIVES = 3;         // notes in the first round; rounds
const MM_NOTE = 8, MM_ROUND = 30;                        // points per note repeated and per round (all of them pay like the others: MZ_CLEAR, MZ_PRIZE)
const MM_SWAP = 40, MM_GOOD = 45, MM_BAD = 60;           // frames each pause lasts
const MM_SINGERS = [
  { id: 'bunny', c: '#f0609a', f: 330 }, { id: 'cat', c: '#f5c542', f: 415 }, { id: 'dino', c: '#4cbf5a', f: 494 }, { id: 'peng', c: '#4a9fe8', f: 659 },
];

function makeTune(r) {                                   // never the same one three times in a row, and at least three singers
  const tune = [];
  while (tune.length < MM_FIRST + MM_ROUNDS - 1) {
    const s = (r() * 4) | 0, n = tune.length;
    if (n > 1 && tune[n - 1] === s && tune[n - 2] === s || n === 3 && new Set([...tune, s]).size < 3) continue;
    tune.push(s);
  }
  return tune;
}
function startMemo() {
  const r = courseRand(runSeed, 16e6 + Math.floor(score / BIOME_LEN));
  enterStage({ kind: 'memo', r, tune: makeTune(r), who: [0, 1, 2, 3], from: null, round: 0, k: 0, lives: MM_LIVES, phase: 'show', wait: 30, lit: -1, litT: 0, wrong: -1, me: { x: 0, y: 0, dx: 0, dy: 0, p: 0 } });
}
const mmLen = () => MM_FIRST + maze.round;               // notes in this round
const mmBeat = () => 28 - 2 * Math.min(4, lap) - maze.round;   // frames from one note to the next: quicker every round and every lap
function mmSing(s, t) { maze.lit = s; maze.litT = t; beep(MM_SINGERS[s].f, MM_SINGERS[s].f, t / 60, 'triangle', 0.12); }
function mmPhase(phase, wait) { maze.phase = phase; maze.wait = wait; maze.k = 0; if (phase === 'show') maze.wrong = -1; }
function mmTurn() {                                      // they have finished: your turn, or first two of them swap places
  if (!lap || maze.phase === 'swap') return mmPhase('play', 0);
  const a = (maze.r() * 4) | 0, b = (a + 1 + ((maze.r() * 3) | 0)) % 4;
  maze.from = maze.who.slice(); [maze.who[a], maze.who[b]] = [maze.who[b], maze.who[a]];
  mmPhase('swap', MM_SWAP); beep(300, 600, 0.2, 'square', 0.03);
}
function mmPick(place) {                                 // the player taps a place (0 to 3)
  if (maze.phase !== 'play' || maze.intro > 0 || maze.outro) return;
  const s = maze.who[place];
  if (s !== maze.tune[maze.k]) {
    maze.wrong = s; maze.lit = -1; maze.litT = 0;
    if (!--maze.lives) return endMaze('hit');
    sfx.die(); haptic(60); return mmPhase('bad', MM_BAD);
  }
  mmSing(s, 14); haptic(10); mzScore(MM_NOTE); maze.k++;
  if (maze.k < mmLen()) return;
  mzScore(MM_ROUND + COIN_POINTS); earnCoins(coinValue({})); maze.coins++; maze.round++;
  if (maze.round < MM_ROUNDS) { mmPhase('good', MM_GOOD); return sfx.mile(); }
  mzScore(MZ_CLEAR); stats.bonus += MZ_PRIZE; stats.memos = (stats.memos || 0) + 1;
  endMaze('clear');
}
function updateMemo(dt) {
  if (maze.litT > 0 && (maze.litT -= dt) <= 0) maze.lit = -1;
  if (maze.phase !== 'play' && (maze.wait -= dt) <= 0) {
    if (maze.phase === 'good' || maze.phase === 'bad') mmPhase('show', 25);
    else if (maze.phase === 'swap') mmTurn();
    else if (maze.k < mmLen()) { mmSing(maze.tune[maze.k++], mmBeat() * 0.65); maze.wait += mmBeat(); }
    else mmTurn();
  }
  if (maze.phase === 'play' && !maze.outro && (maze.t -= dt) <= 0) endMaze('time');   // the clock only runs in your turn
}

/* ---------- drawing, and where to tap ---------- */
const mmBox = () => { const x = insetL + 60, w = Math.min(560, W - insetR - x - 16), top = 112; return { x: Math.round(x + (W - insetR - 16 - x - w) / 2), w, top, h: Math.min(240, H - top - 12) }; };   // (60: the hearts are on the left)
function mmTap(px, py) {                                 // logical px: the whole column of each singer counts
  const b = mmBox(), i = Math.floor((px - b.x) / (b.w / 4));
  if (py > b.top - 30 && i >= -1 && i <= 4) mmPick(Math.max(0, Math.min(3, i)));
}
const NOTE_IMG = sprite(['...ww..', '...www.', '...w.ww', '...w..w', '.www...', 'wwww...', '.ww....'], { w: '#ffffff' });
const MM_ARROWS = ['left', 'down', 'up', 'right'].map((d) => ({ left: ['..w..', '.ww..', 'wwwww', '.ww..', '..w..'], down: ['..w..', '..w..', 'wwwww', '.www.', '..w..'], up: ['..w..', '.www.', 'wwwww', '..w..', '..w..'], right: ['..w..', '..ww.', 'wwwww', '..ww.', '..w..'] })[d]).map((rows) => sprite(rows, { w: '#ffffff' }));
function drawMemo() {
  const pal = { ...DAY, ...BIOMES[biome].day }, b = mmBox(), cw = b.w / 4, sing = maze.phase === 'show', mine = maze.phase === 'play' && maze.intro <= 0 && !maze.outro;
  ctx.fillStyle = mix('#12132b', '#000000', 0.35); ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = mix(pal.lip, '#1b1b3a', 0.5); ctx.fillRect(b.x - 6, b.top - 6, b.w + 12, b.h + 12);
  const floor = Math.round(b.h * 0.3);
  [0, 1].forEach((pass) => maze.who.forEach((s, place) => {   // the panels and then the singers; when two swap, they cross over
    const S = MM_SINGERS[s], k = maze.phase === 'swap' ? Math.max(0, Math.min(1, maze.wait / MM_SWAP)) : 0, was = k ? maze.from.indexOf(s) : place, at = place + (was - place) * k * k * (3 - 2 * k);
    const x = Math.round(b.x + at * cw), w = Math.round(cw) - 4, on = maze.lit === s, bad = maze.wrong === s && Math.floor(flapT / 6) % 2;
    const dim = mix(S.c, '#12132b', on ? 0 : mine ? 0.45 : 0.68), hop = on ? Math.round(Math.sin(Math.min(1, maze.litT / 14) * Math.PI) * 10) + 4 : k && was < place ? Math.round(Math.sin(k * Math.PI) * b.h * 0.2) : 0;   // (one jumps over the other)
    if (!pass) {
      ctx.fillStyle = bad ? '#ffffff' : dim; ctx.fillRect(x + 2, b.top, w, b.h);
      ctx.fillStyle = mix(dim, '#ffffff', on ? 0.5 : 0.18); ctx.fillRect(x + 2, b.top, w, 4);
      ctx.fillStyle = mix(dim, '#000000', 0.35); ctx.fillRect(x + 2, b.top + b.h - floor, w, floor);
      if (fine) blit(MM_ARROWS[place], x + 2 + (w >> 1) - 8, b.top + b.h - (floor >> 1) - 4, 16, 16);
      return;
    }
    const a = ANIMALS.find((z) => z.id === S.id), sz = Math.max(32, Math.floor(Math.min(cw * 0.6, b.h * 0.5) / 16) * 16), cx = x + 2 + (w >> 1), y = b.top + b.h - floor + 6 - sz - hop;
    ctx.fillStyle = '#000000'; ctx.globalAlpha = 0.3; ctx.fillRect(cx - (sz >> 2) - 4, b.top + b.h - floor + 4, (sz >> 1) + 8, 4); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(cx, 0); ctx.scale(place < 2 ? 1 : -1, 1); blit(a.frames[on ? 1 : 0], -(sz >> 1), y, sz, sz); ctx.restore();   // they face the middle
    if (on) blit(NOTE_IMG, cx + (place < 2 ? 1 : -1) * (sz >> 1) - 9, y - 16, 18, 21);
  }));
  for (let i = 0; i < maze.lives; i++) blit(PERK_IMGS.second, insetL + 22, b.top + i * 24, 18, 18);
  // whose turn it is, and one dot per note
  const n = maze.outro ? 0 : mmLen(), y = b.top - 22, dw = 18, x0 = Math.round(b.x + b.w / 2 - n * dw / 2);
  if (maze.intro <= 0 && !maze.outro) {
    const [t, c] = sing ? [L('Escucha...', 'Listen...'), '#e8e8ff'] : maze.phase === 'swap' ? [L('Cambio!', 'Swap!'), '#ff8a1a'] : mine ? [L('Te toca!', 'Your turn!'), '#9be564'] : maze.phase === 'bad' ? [L('Otra vez!', 'Again!'), '#ff6b6b'] : [L('Bien!', 'Good!'), '#ffd23f'];
    pixText(t, b.x + b.w / 2, y - 28, 3, 'center', c);
    for (let i = 0; i < n; i++) { const done = maze.phase === 'good' || (mine && i < maze.k); ctx.fillStyle = '#000000'; ctx.fillRect(x0 + i * dw + 3, y, 12, 12); ctx.fillStyle = done ? '#9be564' : sing && i < maze.k ? '#e8e8ff' : '#4a4d78'; ctx.fillRect(x0 + i * dw + 5, y + 2, 8, 8); }
  }
  stageHud([{ t: fine ? L('Repite la canción con las flechas', 'Repeat the tune with the arrow keys') : L('Tócalos en el orden en que cantan', 'Tap them in the order they sing'), s: 2, gap: 2 },
    { t: L('Cada ronda canta uno más', 'Every round adds one more'), s: 2, gap: 2 }, ...(lap ? [{ t: L('Ojo: se cambian de sitio', 'Careful: they swap places'), s: 2, c: '#7fd0ff' }] : [{ t: L('Tienes ' + MM_LIVES + ' vidas', 'You have ' + MM_LIVES + ' lives'), s: 2, c: '#7fd0ff' }])],
  { clear: L('Concierto perfecto!', 'A perfect concert!'), hit: L('Qué desafinado!', 'Out of tune!') });
}
