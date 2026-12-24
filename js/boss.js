// DinoPixel - jefes de zona: cada uno sale en persona, avisa y lanza sus propios ataques.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- boss fights ---------- */
// The end of a zone brings its boss in person if FIGHT_EVERY seconds of running have gone by since the last one; if not, the usual
// wave (see engine.js). With combos a zone lasts a few seconds, so a fight is timed in frames, not in points: the score walks to the
// end of the zone as the fight goes on (fightPoints) and the combo multiplies the prize instead.
// Everything is planned at the start (planFight) by the moment each shot REACHES you, so the rhythm is the same on any screen and speed.
const FIGHT_EVERY = 40, FIGHT_ENTER = 60, FIGHT_REST = 30, FIGHT_COINS = 6;
const BOSS_W = 88, BOSS_H = 88, bossX = () => W - insetR - BOSS_W - 14;
const bossArt = (half, pal) => sprite(half.map((r) => r + [...r].reverse().join('')), pal);   // rows are left halves, mirrored
const BOSSES = {
  desert: { name: L('Rey cactus', 'Cactus king'), atks: [['spineLo', 'spineHi', 'spineLo'], ['tumble', 'tumble'], ['spineHi', 'tumble']],
    img: bossArt([
      '......y...y', '......yy.yy', '......yyyyy', '......yyryy', '.....gggggg', '....ggggggg', '....gkkgggg', 'gg..gwwkkgg', 'gG..gwrwggg', 'gg..gggggGg', 'gG..gggggGg',
      'ggggggkkkkk', 'Gggggggwkwk', '.GGggggkkkk', '....gGgggGg', '....ggggggg', '....gggGggg', '....gGggggg', '....ggggggG', '....gggGggg', '....gGggggg', '...GGGGGGGG',
    ], { g: '#3f9a4a', G: '#2a6e34', y: '#ffd23f', r: '#e53935', w: '#ffffff', k: '#14281a' }) },
  snow: { name: 'Yeti', atks: [['snowball', 'snowball'], ['icicle', 'icicle'], ['snowball', 'icicle']],
    img: bossArt([
      '..h........', '..hh..wwwww', '..hhhwwwwww', '...hwwwwwww', '....wwbbbbb', '....wbkkbbb', '....wbwwkbb', '....wbwrwbb', '..wwwbbbbbb', '.wwwwbbkkkk', 'wwwwwbkwkwk',
      'wwwwwwkkkkk', 'wwswwwwbbbb', 'wwswwwwwwww', 'wwswwwsswww', 'wwswwwwwwss', 'wwswwwwwwww', 'bbbwwwwwwww', 'bb.wwwswwww', '...wwwwwwww', '...wwwww...', '..bbbbbb...',
    ], { w: '#f4f9ff', s: '#b4c8de', b: '#6fa0cc', h: '#8a6a4a', k: '#14243a', r: '#e53935' }) },
  city: { name: L('Semáforo loco', 'Mad traffic light'), atks: [['car', 'sign', 'car'], ['bus'], ['sign', 'bus']],
    img: bossArt([
      '........yyy', '...dddddddd', '...dkkddddd', '...dwwkkddd', '...dwrwwddd', '...dddddddd', '...dddddooo', '.ydddddoooo', '.yddddooooo', '...ddddoooo', '...dddddooo',
      '...dddddddd', '...dddddooo', '.ydddddoooo', '.yddddooooo', '...ddddoooo', '...dddddooo', '...dddddddd', '...DDDDDDDD', '.....ss....', '.....ss....', '...ssss....',
    ], { d: '#3a3f4a', D: '#23262e', y: '#ffd23f', o: '#15171c', s: '#8a909a', w: '#ffffff', r: '#e53935', k: '#0c0d10' }) },
  jungle: { name: L('Gorila', 'Gorilla'), atks: [['cocoLo', 'cocoHi', 'cocoLo'], ['quake', 'quake'], ['cocoHi', 'quake']],
    img: bossArt([
      '......ddddd', '.....dddddd', '....ddddddd', '....ddttttt', '...tdtkkttt', '...tdtwwktt', '....dtwrwtt', '....dtttttt', '..dddtttkkt', '.ddddtttttt', 'dddddtkkkkk',
      'ddddddtwkwk', 'dddDddtkkkk', 'dddDddddttt', 'dddDdddtttt', 'dddDddttttt', 'dddDddttttt', 'dddDddtttTt', 'dddDddddttt', 'dddDddddddd', 'tttDddddd..', 'tttddddtt..',
    ], { d: '#4a3a34', D: '#2e2420', t: '#b08a6a', T: '#8a6a4c', w: '#ffffff', r: '#e53935', k: '#1a1210' }) },
  volcano: { name: L('Gólem de lava', 'Lava golem'), atks: [['crack', 'crack'], ['rock', 'rock', 'flame'], ['flame', 'crack']],
    img: bossArt([
      '.......yo..', '......ooy.o', '.....rrrrrr', '....rrrrrrr', '....rkkrrrr', '....ryyokrr', '....rryyorr', '....rrrrrrr', '.rrrrroyoyo', 'rrrrrrrrooo', 'rrorrrrrrrr',
      'rrorrRrrrro', 'rroorRrrooy', 'rrrorRroyyy', 'rrrorRroyyy', 'rrrrrRrrooy', 'RrrrRRrrrro', 'Rrrr.Rrrrrr', 'RRRR.Rrrorr', '.....Rrrooo', '.....Rrrr..', '....RRRRR..',
    ], { r: '#6a5650', R: '#443430', o: '#ff6a1a', y: '#ffd23f', k: '#241a18' }) },
  graveyard: { name: L('Calabaza gigante', 'Giant pumpkin'), atks: [['ghost', 'ghost'], ['bat', 'ghost', 'bat'], ['ghost', 'bat']],
    img: bossArt([
      '...........', '.........gg', '........ggg', '..........g', '.......gggg', '....ooooooo', '..oooOooooo', '.oooOoooooo', '.ooyOoooooO', 'ooOyyoooooO', 'ooOyyyooooO',
      'ooOyyyyoooO', 'ooOooooooyO', 'ooOoooooyyy', 'ooOoooooooO', 'ooOyoyoyoyo', 'ooOyyyyyyyy', '.oOoyyyyyyy', '.ooOoyoyoyy', '..oOooooooO', '...ooOooooO', '.....oooooo',
    ], { o: '#f28a1a', O: '#c4600e', y: '#ffe04a', g: '#3a7a2a' }) },
  northpole: { name: L('Cascanueces', 'Nutcracker'), atks: [['gift', 'gift', 'bauble'], ['bauble', 'caneHi', 'bauble'], ['caneHi', 'gift']],
    img: bossArt([
      '......kkkkk', '.....kkkkkk', '.....kkkkky', '.....kkkkyy', '.....kkkkky', '.....yyyyyy', '.....wffkff', '.....wfkkff', '.....wfwbff', '.....wwffff', '.....wmmmff',
      '..yyywwmmmm', '.yyyyyftftf', '.rrrrrwwwww', '.rrRrrrwwww', '.rrRryrrwww', '.rrRrryyyyy', '.rrRrrrrryy', '.ffRkkkkkyy', '.ff.bbbbb..', '....bbbbb..', '...kkkkkk..',
    ], { k: '#1c1c28', y: '#ffd23f', w: '#f4f4ff', f: '#f2c49a', b: '#2a4aa0', m: '#5a3a1e', t: '#ffffff', r: '#d32f2f', R: '#8a1a1a' }) },
};
const BOSS_IDS = Object.keys(BOSSES);                    // (their order is the bit of each one in stats.bossKinds)

// The shots. lane: where the warning strip goes (low: jump; high: stay on the ground; none: a shadow or the ground itself warns).
const SPINE_IMG = sprite(['..........gg..', '.gggggggggggg.', 'wwggggggggggGG', '.GGGGGGGGGGGG.', '..........GG..'], { g: '#a8e08a', G: '#4a9a4a', w: '#ffffff' });
const CANE_IMG = sprite(['.wrrw.........', 'wr..wrrwwrrwwr', 'rw..rrwwrrwwrr', 'r.............'], { w: '#ffffff', r: '#e53935' });
const SHOTS = {
  spineLo: { lane: 'low', w: 42, h: 15, dy: -31, imgs: [SPINE_IMG] },
  spineHi: { lane: 'high', w: 42, h: 15, dy: -90, imgs: [SPINE_IMG] },
  tumble: { lane: 'low', w: 30, h: 30, dy: -28, imgs: MOVERS.tumbleweed.imgs },
  snowball: { lane: 'low', w: 24, h: 24, dy: -22, grow: 44, imgs: MOVERS.snowball.imgs },   // it gets bigger as it rolls
  car: { lane: 'low', w: 54, h: 27, dy: -25, imgs: MOVERS.car.imgs },
  bus: { lane: 'low', w: 108, h: 36, dy: -34, imgs: ['g', 'k'].map((h) => sprite([           // long: hold the jump
    '.yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy.', 'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy', 'ywwwyywwwwyywwwwyywwwwyywwwwyywwwwyy', 'ywwwyywwwwyywwwwyywwwwyywwwwyywwwwyy', 'ywwwyywwwwyywwwwyywwwwyywwwwyywwwwyy',
    'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy', 'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr', 'lyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyt', 'yyyykkkyyyyyyyyyyyyyyyyyyyyykkkyyyyy', 'yyykk' + h + 'kkyyyyyyyyyyyyyyyyyykk' + h + 'kkyyyy', '...kk' + h + 'kk..................kk' + h + 'kk....', '....kkk.....................kkk.....',
  ], { y: '#f2b71e', w: '#bfe6ff', r: '#c4501e', k: '#1a1a1a', g: '#cfd8dc', l: '#ffffff', t: '#ff4d4d' })) },
  sign: { lane: 'high', w: 30, h: 30, dy: -98, imgs: [sprite(['...rrrr...', '..rrrrrr..', '.rrrrrrrr.', 'rrrrrrrrrr', 'rwwwwwwwwr', 'rwwwwwwwwr', 'rrrrrrrrrr', '.rrrrrrrr.', '..rrrrrr..', '...rrrr...'], { r: '#d8322a', w: '#ffffff' })] },
  cocoLo: { lane: 'low', w: 27, h: 27, dy: -25, hop: 'lo', imgs: MOVERS.coconut.imgs },       // bounces lower and lower: on the ground when it gets to you
  cocoHi: { lane: 'high', w: 27, h: 27, dy: -25, hop: 'hi', imgs: MOVERS.coconut.imgs },      // big bounces: it goes over you
  quake: { lane: 'low', w: 48, h: 24, dy: -22, stomp: true, imgs: ['m', 'd'].map((a) => sprite(['........m.......', '...' + a + '...mmm...' + a + '..', '..mmm.mmmmm.mmm.', '.mmmmmmmmmmmmmmm', 'mmmdmmmmdmmmmdmm', 'mmdddmmdddmmdddm', 'dddddddddddddddd', 'dddddddddddddddd'], { m: '#a87a4a', d: '#6b4426' })) },
  flame: { lane: 'low', w: 30, h: 33, dy: -31, imgs: [['.....r....', '..r.rr....'], ['....r.....', '....rr.r..']].map((top) => sprite([...top, '..rrrrr.r.', '.rrorrrrr.', '.rooorrrr.', 'rroooorrrr', 'rrooyooorr', 'rooyyyoorr', 'rooyyyyoor', '.rooyyoor.', '..rrrrrr..'], { r: '#e2412a', o: '#ff8a1a', y: '#ffe04a' })) },
  ghost: { lane: 'low', w: 30, h: 30, dy: -28, fade: true, imgs: MOVERS.ghost.imgs },         // it almost vanishes half way
  bat: { lane: 'high', w: 42, h: 27, dy: -96, imgs: batImgs },
  bauble: { lane: 'low', w: 33, h: 33, dy: -31, imgs: [[[3, 2], [2, 3], [5, 5], [6, 5]], [[7, 3], [6, 2], [4, 6], [5, 6]]].map((m) => sprite(ballRows(11, m), { f: '#d32f2f', s: '#8f1d1d', m: '#ffd23f' })) },
  caneHi: { lane: 'high', w: 42, h: 15, dy: -90, imgs: [CANE_IMG] },
  rock: { drop: 'rock', stomp: true }, icicle: { drop: 'icicle', stomp: true }, gift: { drop: 'present' },
  crack: { pit: 66, stomp: true },                       // the ground opens
};
OBST.icicle = sprite(['bbbbbbbbbb', 'bwwbbbbbbs', '.bwbbbbbs.', '.bwbbbbbs.', '.bwbbbbbs.', '..bwbbbs..', '..bwbbbs..', '..bwbbbs..', '...bwbs...', '...bwbs...', '....bs....', '....bs....', '....b.....'], { b: '#a8dcf4', w: '#ffffff', s: '#6fb0d4' });
POWER_IMGS.ammo = sprite(['.....yo.', '....k.y.', '...kk...', '..kkkk..', '.kwkkkk.', 'kwkkkkkk', 'kkkkkkkk', 'kkkkkkkk', '.kkkkkk.', '..kkkk..'], { k: '#3a3f55', w: '#cfd8ff', y: '#ffd23f', o: '#ff8a1a' }, '#f4f4ff');   // light edge: it is for you
const FALL_T = 56;                                       // frames ahead of you where the things that fall (or open) show up: they come with the ground

// Shots by the frame they reach you: at; go: when they are thrown; warn: when the boss starts to wind up. One extra attack from lap 2.
function planFight(zone) {
  const r = courseRand(runSeed, 12e6 + zoneNo), atks = BOSSES[zone].atks, n = lap ? 4 : 3;
  const fly = lap ? 40 : 46, wind = lap ? 26 : 32, beat = 56 - Math.min(9, lap * 3), order = atks.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
  const last = obstacles.reduce((m, o) => Math.max(m, o.x + o.w), 0);   // what is already on the road goes by first
  const f = { zone, t: 0, n, shots: [], ammo: 0, hits: 0, lunge: 0, hurt: 0, back: null, done: false, to: (Math.floor(score / BIOME_LEN) + 1) * BIOME_LEN };
  let t = Math.max(FIGHT_ENTER, last / speed - wind - fly + 45);
  for (let i = 0; i < n; i++) {
    const kinds = atks[order[i % order.length]].slice();
    if (lap > 1) kinds.push(kinds[(r() * kinds.length) | 0]);   // from lap 3 each attack is one shot longer
    kinds.forEach((kind, k) => {
      const lead = SHOTS[kind].lane ? fly : FALL_T;
      t += k ? beat + r() * 14 : wind + lead;
      f.shots.push({ kind, atk: i, at: t, go: t - lead, warn: t - lead - wind, on: false });
    });
    if (i === n - 3) { f.ammo = t + 46; t += FIGHT_REST; }   // a bomb goes loose in a breather: catch it to throw it back
  }
  f.end = t + 22;
  return f;
}
const fightOn = () => (boss && boss.fight) || null;
const fightPoints = (dt) => { const f = fightOn(), left = f.end - f.t; return Math.max(0, f.to - 1 - score) * Math.min(1, dt / Math.max(dt, left)); };
const atkLeft = (f) => new Set(f.shots.filter((s) => s.at > f.t).map((s) => s.atk)).size;   // attacks to go: its life bar

function throwShot(s) {
  const k = SHOTS[s.kind], f = fightOn();
  s.on = true; f.lunge = 12;
  const mid = PX + 24;                                   // the middle of the player: what "at" is measured to
  if (k.drop) obstacles.push({ type: 'drop', look: k.drop, x: mid + speed * (s.at - f.t) - 15, dy: -GROUND - 40, w: 30, h: 39, zone: f.zone });
  else if (k.pit) obstacles.push({ type: 'pit', x: mid + speed * (s.at - f.t) - k.pit / 2, dy: 0, w: 4, h: 0, open: k.pit, zone: f.zone });
  else { const x = bossX(); obstacles.push({ type: 'shot', kind: s.kind, x, dy: k.dy, w: k.w, h: k.h, v: (x + k.w / 2 - mid) / (s.at - f.t), zone: f.zone }); }
  if (k.stomp) { shakeT = Math.max(shakeT, 6); beep(90, 45, 0.16, 'triangle', 0.14); for (let i = 0; i < 10; i++) dust.push({ x: bossX() + rnd(0, BOSS_W), y: GROUND - rnd(0, 6), vx: rnd(-3, 1), vy: rnd(-2.5, -0.4), life: rnd(14, 26) }); }
  else beep(420, 160, 0.1, 'square', 0.05);
}
function moveShot(o, dt) {                               // what each shot does on its way; u: frames left to reach you
  if (o.open) { o.w = Math.min(o.open, o.w + 5 * dt); return; }
  const k = SHOTS[o.kind], u = (o.x + o.w / 2 - PX - 24) / o.v;
  if (k.grow) { o.w = o.h = Math.max(k.w, Math.min(k.grow, k.grow - (u - 6) * 0.75)); o.dy = 2 - o.h; }
  if (k.hop === 'hi') o.dy = k.dy - 104 * Math.abs(Math.cos(Math.PI * u / 34));
  if (k.hop === 'lo') o.dy = k.dy - Math.min(90, Math.abs(u) * 2.2) * Math.abs(Math.sin(Math.PI * u / 20));
  o.fade = k.fade ? Math.max(0.2, Math.min(1, Math.abs(u - 21) / 9)) : 1;
}
function updateFight(dt) {                               // every step of a fight; at its end the score is already at the next zone
  const f = fightOn();
  f.t += dt; distSince = 0; gap = speed * 30;            // nothing else spawns, and the road stays clear for a moment afterwards
  if (f.lunge > 0) f.lunge -= dt;
  if (f.hurt > 0) f.hurt -= dt;
  f.shots.forEach((s) => { if (!s.on && f.t >= s.go) throwShot(s); });
  if (f.ammo && f.t >= f.ammo - 48) {                    // the loose bomb, at jump height
    const x = bossX(); items.push({ kind: 'ammo', x, dy: -128, w: 24, h: 30, v: (x + 12 - PX - 24) / (f.ammo - f.t) }); f.ammo = 0; tip('ammo');
  }
  if (f.back && (f.back.t += dt / 16) >= 1) {            // your throw gets there: it loses the last attack it had
    f.back = null; f.hits++; f.hurt = 40; shakeT = Math.max(shakeT, 8); beep(200, 50, 0.25, 'sawtooth', 0.1); haptic(40);
    popup(L('En el blanco!', 'Direct hit!'), '#ffd23f');
    const a = f.shots[f.shots.length - 1].atk, cut = f.shots.filter((s) => s.atk === a);
    if (cut[0].warn > f.t) { f.shots = f.shots.filter((s) => s.atk !== a); f.end = f.shots[f.shots.length - 1].at + 22; }
  }
  if (f.t >= f.end) { f.done = true; score = f.to; }
}
function throwBack() {                                   // the bomb is caught (see collect)
  const f = fightOn();
  if (f) f.back = { t: 0, y: P.h + 40 };
  sfx.jump(); haptic(20);
}
function endFight(f, stage) {                            // beaten: it falls and leaves coins on the road (straight to your pocket if a bonus stage opens now)
  fightAt = runTime; stats.bossKinds = (stats.bossKinds || 0) | 1 << BOSS_IDS.indexOf(f.zone);
  bossOut = { zone: f.zone, t: 0 }; shakeT = 12; haptic([40, 40, 80]);
  const n = FIGHT_COINS * (f.hits ? 2 : 1);
  if (stage) { for (let i = 0; i < n; i++) earnCoins(coinValue({})); return; }
  for (let i = 0; i < n; i++) items.push({ kind: 'coin', x: bossX() + i * 24, dy: -36, w: 14, h: 14 });
}

/* ---------- drawing ---------- */
function drawShot(o) {
  const imgs = o.kind === 'bat' && night > 0.5 ? batNightImgs : SHOTS[o.kind].imgs;
  ctx.globalAlpha = o.fade || 1;
  blit(imgs[Math.floor(flapT / 6) % imgs.length], Math.round(o.x), Math.round(GROUND + o.dy), Math.round(o.w), Math.round(o.h));
  ctx.globalAlpha = 1;
}
function drawBoss() {
  if (bossOut) {                                         // falling off the road, blinking
    const k = bossOut.t / 50, img = BOSSES[bossOut.zone].img, y = GROUND - BOSS_H - Math.sin(k * Math.PI * 0.8) * 50 + k * k * 170;
    blit(Math.floor(bossOut.t / 10) % 2 ? tint(img, '#ffffff') : img, bossX() + k * 30, Math.round(y), BOSS_W, BOSS_H);
  }
  const f = fightOn();
  if (!f) return;
  const now = f.shots.find((s) => !s.on && f.t >= s.warn), k = now && SHOTS[now.kind], w = now ? Math.min(1, (f.t - now.warn) / (now.go - now.warn)) : 0;
  // the strip it is about to cross: it fills up in the colour of danger, without blinking
  if (k && k.lane) {
    const y = GROUND + (k.lane === 'low' ? -34 : -112), h = k.lane === 'low' ? 34 : 46, x1 = bossX(), x0 = x1 - (x1 - PX - 60) * Math.min(1, w * 2.2);
    ctx.fillStyle = '#ff3b30'; ctx.globalAlpha = 0.12 + 0.18 * w; ctx.fillRect(x0, y, x1 - x0, h);
    ctx.globalAlpha = 0.75; for (let x = x1 - 14; x > x0; x -= 22) { ctx.fillRect(x, y, 10, 3); ctx.fillRect(x, y + h - 3, 10, 3); }
    ctx.globalAlpha = 1;
  }
  const enter = Math.max(0, 1 - f.t / 40), hop = k && k.stomp ? Math.sin(w * Math.PI) * 26 : Math.abs(Math.sin(f.t / 14)) * 4;
  const x = Math.round(bossX() + enter * enter * (BOSS_W + insetR + 30) + (k && !k.stomp ? w * 9 : 0) - Math.max(0, f.lunge) * 1.3 + (f.hurt > 0 ? Math.sin(f.hurt) * 3 : 0)), y = Math.round(GROUND - BOSS_H - hop);
  const img = BOSSES[f.zone].img;
  blit(f.hurt > 0 && Math.floor(f.hurt / 10) % 2 ? tint(img, '#ffffff') : img, x, y, BOSS_W, BOSS_H);
  if (f.zone === 'city') {                               // its lamps say it too: red, stay; green, jump
    const lit = !k ? 0 : k.lane === 'high' ? 1 : 2, u = BOSS_W / 22;
    [[7, '#ff4d3a', 1], [13, '#5ae06a', 2]].forEach(([row, c, id]) => { ctx.fillStyle = c; ctx.globalAlpha = lit === id ? 1 : 0.3; ctx.fillRect(x + 8 * u, y + row * u, 6 * u, 3 * u); ctx.fillRect(x + 9 * u, y + (row - 1) * u, 4 * u, 5 * u); });
    ctx.globalAlpha = 1;
  }
  const left = atkLeft(f), seg = Math.floor((BOSS_W - 4) / f.n);   // life bar: one piece per attack
  ctx.fillStyle = '#1b1b2b'; ctx.fillRect(x, y - 16, seg * f.n + 2, 9);
  for (let i = 0; i < f.n; i++) { ctx.fillStyle = i < left ? '#ff5a4a' : '#4a4a5e'; ctx.fillRect(x + 2 + i * seg, y - 14, seg - 2, 5); }
  if (f.back) { const b = f.back.t; blit(POWER_IMGS.ammo, Math.round(lerp(PX + 40, x + 30, b)), Math.round(GROUND - lerp(f.back.y, 55, b) - Math.sin(b * Math.PI) * 40), 24, 30); }
}
