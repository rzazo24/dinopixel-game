// DinoPixel - fase especial: parejas, tarjetas boca abajo que se levantan de dos en dos.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- pairs (bonus stage) ---------- */
// It takes turns with the others and shares their state (maze, with kind 'memo'), clock, intro and summary.
// Cards with animals, face down. You see them all for a moment, and then turn them over two at a time: two alike stay up, two different ones go back.
// Only the clock can end it. From the second lap there is one more pair and two cards swap places after every other miss; from the third, after every miss.
// maze.cards: { f: animal, k: 0 face down to 1 face up (what is drawn), done }. maze.open: the ones turned over; maze.wait: frames until a miss goes back.
const MM_PAIRS = [[8, 2], [9, 3]];                       // pairs and rows: in the first lap, and later
const MM_PAIR = 40;                                      // points per pair, besides its coin (all of them pay like the others: MZ_CLEAR, MZ_PRIZE)
const MM_PEEK = 130, MM_LOOK = 50, MM_SWAP = 45, MM_TURN = 8;   // frames: seeing them all, seeing a miss, two swapping, turning a card over
const MM_COLORS = ['#e8596f', '#f0a23a', '#f2d24a', '#5fbf5a', '#3fb8b0', '#4a90e2', '#8f6be0', '#e07ac0', '#9aa4b8'];

function makeDeck(r, pairs) {                            // that many different animals, twice each, shuffled; each one with its own colour
  const mix2 = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const kinds = mix2(ANIMALS.map((_, i) => i)).slice(0, pairs);
  return mix2([...kinds, ...kinds].map((f, i) => ({ f, c: i % pairs, k: 0, done: false })));
}
function startMemo() {
  const r = courseRand(runSeed, 16e6 + Math.floor(score / BIOME_LEN)), [pairs, rows] = MM_PAIRS[lap ? 1 : 0];
  enterStage({ kind: 'memo', r, cards: makeDeck(r, pairs), pairs, rows, found: 0, open: [], wait: 0, miss: 0, peek: MM_PEEK - 15 * Math.min(4, lap), swap: null, cur: 0, keys: fine, me: { x: 0, y: 0, dx: 0, dy: 0, p: 0 } });
}
const mmCols = () => maze.cards.length / maze.rows;
function mmBack() {                                      // the two that did not match go face down again; from the second lap, now and then two swap places
  maze.open = []; maze.wait = 0; maze.miss++;
  if (!lap || lap === 1 && maze.miss % 2) return;
  const left = maze.cards.map((c, i) => i).filter((i) => !maze.cards[i].done), a = left[(maze.r() * left.length) | 0], other = left.filter((i) => maze.cards[i].f !== maze.cards[a].f);
  if (!other.length) return;                             // (only one pair left)
  const b = other[(maze.r() * other.length) | 0];
  [maze.cards[a], maze.cards[b]] = [maze.cards[b], maze.cards[a]]; maze.swap = { a, b, t: MM_SWAP }; beep(300, 600, 0.2, 'square', 0.03);
}
function mmFlip(i) {                                     // the player turns card i over
  if (maze.intro > 0 || maze.outro || maze.peek > 0 || maze.swap) return;
  if (maze.wait > 0) { mmBack(); if (maze.swap) return; }   // no need to wait for the last two to go back
  const c = maze.cards[i];
  if (!c || c.done || maze.open.includes(i)) return;
  maze.open.push(i); beep(420, 620, 0.05, 'square', 0.03); haptic(10);
  if (maze.open.length < 2) return;
  const o = maze.cards[maze.open[0]];
  if (o.f !== c.f) { maze.wait = MM_LOOK; return beep(220, 150, 0.14, 'triangle', 0.09); }
  o.done = c.done = true; maze.open = []; maze.found++;
  mzScore(MM_PAIR + COIN_POINTS); earnCoins(coinValue({})); maze.coins++; haptic(20);
  maze.pops.push({ text: '+' + (MM_PAIR + COIN_POINTS), color: '#ffd23f', x: i % mmCols(), y: (i / mmCols()) | 0, t: 50 });
  if (maze.found < maze.pairs) return sfx.coin();
  mzScore(MZ_CLEAR); stats.bonus += MZ_PRIZE; stats.memos = (stats.memos || 0) + 1;
  endMaze('clear');
}
function mmMove(dx, dy) {                                // arrow keys: the frame goes from card to card, and round the edges
  const n = mmCols(), x = maze.cur % n, y = (maze.cur / n) | 0;
  maze.keys = true; maze.cur = (y + dy + maze.rows) % maze.rows * n + (x + dx + n) % n;
}
function updateMemo(dt) {
  maze.cards.forEach((c, i) => { const up = maze.peek > 0 || c.done || maze.open.includes(i); c.k = Math.max(0, Math.min(1, c.k + (up ? dt : -dt) / MM_TURN)); });
  if (maze.peek > 0) { if ((maze.peek -= dt) <= 0) beep(600, 300, 0.12, 'square', 0.04); return; }   // the clock does not run while you see them all, nor while two swap
  if (maze.swap) { if ((maze.swap.t -= dt) <= 0) maze.swap = null; return; }
  if (maze.wait > 0 && (maze.wait -= dt) <= 0) mmBack();
  if ((maze.t -= dt) <= 0) endMaze('time');
}

/* ---------- drawing, and where to tap ---------- */
function mmBox() {                                       // the cards, centred in what the count on the left leaves free
  const n = mmCols(), x = insetL + 60, room = W - insetR - 12 - x, tall = H - 56 - 12;
  const cw = Math.floor(Math.min(room / n, 104, tall / maze.rows / 0.95)), ch = Math.floor(Math.min(tall / maze.rows, cw * 1.45));
  return { x: Math.round(x + (room - cw * n) / 2), y: Math.round(56 + (tall - ch * maze.rows) / 2), cw, ch, n };
}
function mmTap(px, py) {                                 // logical px
  const b = mmBox(), x = Math.floor((px - b.x) / b.cw), y = Math.floor((py - b.y) / b.ch);
  if (x >= 0 && x < b.n && y >= 0 && y < maze.rows) { maze.keys = false; maze.cur = y * b.n + x; mmFlip(maze.cur); }
}
function drawMemo() {
  const pal = { ...DAY, ...BIOMES[biome].day }, b = mmBox(), back = mix(pal.hill2, '#2a2f6a', 0.6), sw = maze.swap;
  ctx.fillStyle = mix('#12132b', '#000000', 0.35); ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = mix(pal.lip, '#1b1b3a', 0.62); ctx.fillRect(b.x - 6, b.y - 6, b.cw * b.n + 12, b.ch * maze.rows + 12);
  const at = (i) => [b.x + (i % b.n + 0.5) * b.cw, b.y + (((i / b.n) | 0) + 0.5) * b.ch], q = sw ? Math.max(0, sw.t / MM_SWAP) : 0, s = q * q * (3 - 2 * q);
  const order = maze.cards.map((_, i) => i).sort((i, j) => (sw ? (i === sw.a || i === sw.b) - (j === sw.a || j === sw.b) : 0));   // (the two that swap, on top)
  order.forEach((i) => {
    const c = maze.cards[i], w = (b.cw - 8) * Math.max(0.06, Math.abs(2 * c.k - 1)), h = b.ch - 8, face = c.k > 0.5;
    let [x, y] = at(i);
    if (sw && (i === sw.a || i === sw.b)) { const [ox, oy] = at(i === sw.a ? sw.b : sw.a); x += (ox - x) * s; y += (oy - y) * s - Math.sin(q * Math.PI) * (i === sw.a ? 14 : -14); }   // still on its way from where the other one is
    const l = Math.round(x - w / 2), t = Math.round(y - h / 2), rw = Math.round(w), col = MM_COLORS[c.c];
    const missed = maze.wait > 0 && maze.open.includes(i);
    ctx.fillStyle = '#0b0818'; ctx.fillRect(l - 2, t - 2, rw + 4, h + 6);
    ctx.fillStyle = !face ? back : c.done ? mix(col, '#12132b', 0.45) : col; ctx.fillRect(l, t, rw, h);
    ctx.fillStyle = missed ? '#ff6b6b' : !face ? mix(back, '#ffffff', 0.35) : c.done ? '#9be564' : '#ffffff';   // the edge: green once found, red for a miss
    ctx.fillRect(l, t, rw, 3); ctx.fillRect(l, t + h - 3, rw, 3); ctx.fillRect(l, t, 3, h); ctx.fillRect(l + rw - 3, t, 3, h);
    if (rw < b.cw * 0.45) return;                        // edge on: nothing to see yet
    const k = w / (b.cw - 8);
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(k, 1);
    if (face) {
      const sz = Math.max(16, Math.floor(Math.min(b.cw - 12, h * 0.66) / 16) * 16);
      ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(-(b.cw >> 1) + 10, -Math.round(h * 0.34), b.cw - 20, Math.round(h * 0.68));
      if (c.done) ctx.globalAlpha = 0.75;
      blit(ANIMALS[c.f].frames[0], -sz / 2, -sz / 2, sz, sz); ctx.globalAlpha = 1;
    } else {                                             // the back: a paw print
      const u = Math.max(2, Math.floor(b.cw / 20)); ctx.fillStyle = mix(back, '#ffffff', 0.35);
      [[-2, 0, 4, 3], [-3, 1, 6, 2], [-4, -2, 2, 2], [-2, -4, 2, 2], [1, -4, 2, 2], [3, -2, 2, 2]].forEach(([a, d, f, g]) => ctx.fillRect(a * u, d * u, f * u, g * u));
    }
    ctx.restore();
  });
  if (maze.keys && !maze.outro && maze.peek <= 0) {      // where the keys are
    const [x, y] = at(maze.cur), w = b.cw - 2, h = b.ch - 2, l = Math.round(x - w / 2), t = Math.round(y - h / 2);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(l, t, w, 3); ctx.fillRect(l, t + h - 3, w, 3); ctx.fillRect(l, t, 3, h); ctx.fillRect(l + w - 3, t, 3, h);
  }
  const mx = insetL + 28;                                // pairs found, on the left
  [0, 5].forEach((d) => { ctx.fillStyle = '#0b0818'; ctx.fillRect(mx - 13 + d, 62 + d, 18, 22); ctx.fillStyle = d ? '#ffd23f' : '#e8e8ff'; ctx.fillRect(mx - 11 + d, 64 + d, 14, 18); });
  pixText(String(maze.found), mx, 98, 3, 'center', '#ffd23f'); pixText('/' + maze.pairs, mx, 124, 2, 'center', '#e8e8ff');
  maze.pops.forEach((p) => pixText(p.text, b.x + (p.x + 0.5) * b.cw, b.y + (p.y + 0.5) * b.ch - 20 - (50 - p.t) * 0.5, 2, 'center', p.color));
  stageHud([{ t: fine ? L('Levanta tarjetas con el ratón, o flechas y espacio', 'Turn cards over with the mouse, or arrows and space') : L('Toca las tarjetas para levantarlas', 'Tap the cards to turn them over'), s: 2, gap: 2 },
    { t: L('Encuentra las ' + maze.pairs + ' parejas', 'Find the ' + maze.pairs + ' pairs'), s: 2, gap: 2 },
    { t: lap ? L('Ojo: al fallar, algunas se cambian de sitio', 'Careful: after a miss, some swap places') : L('Fíjate bien: al empezar las verás todas', 'Look closely: you will see them all at first'), s: 2, c: '#7fd0ff' }],
  { clear: L('Todas las parejas!', 'Every pair found!') });
}
