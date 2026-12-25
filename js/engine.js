// DinoPixel - estado de la partida, obstáculos, física y colisiones.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- state ---------- */
let animal = ANIMALS.find((a) => a.id === store.get('dp-animal', 'dino')) || ANIMALS[0];
if (!unlocked(animal)) animal = ANIMALS[0];
let state = 'ready';                                    // ready | running | over
let paused = false;
let score, speed, hi, night = 0, nightTarget = 0, worldX, distSince, gap, mile, flash, diedAt;
let obstacles, dust, animT, flapT = 0, jumpHeld = false, runTime = 0;
let recordBeat = false, duelBeat = false;                // "Nuevo récord!" / "Has superado a..." already shown this run
let runSeed = 0, spawnN = 0, rand = Math.random;         // this run's course (see duel.js): every spawn draws from its own stream
let items = [], coinsRun = 0, coinsMissed = 0, magnetT = 0, starT = 0, slowT = 0;   // pickups (see addItems); coins that went by uncollected
let banner = { text: '', t: 0 }, newlyUnlocked = [];
let runToken = null, lastRank = null, pendingRun = null;
let biome = 0, biomePrev = 0, biomeT = 1, gear = 'none';   // gear: the accessory worn this run (fixed at the start)   // online ranking (see the ranking section below)
let bufT = 0, shakeT = 0, popups = [], combo = 0, patternQ = [];
let missions = [], runBest = {}, boss = null, bossZone = -1;
// Laps: after the last zone the tour starts again, each lap with its own weather (wind, fog, storm; then in pairs)
const LAP_LEN = BIOME_LEN * BIOMES.length;
const LAPS = [[], ['wind'], ['fog'], ['storm'], ['wind', 'storm'], ['wind', 'fog']];
const lapTwists = (l) => (l < LAPS.length ? LAPS[l] : LAPS[1 + (l - 1) % (LAPS.length - 1)]);
const TWIST_NAME = { wind: L('Viento', 'Wind'), fog: L('Niebla', 'Fog'), storm: L('Tormenta', 'Storm') };
const lapPrize = (l) => Math.min(150, 25 + 25 * l);      // coins for completing a lap: 50, 75, 100... up to 150
const GUST_EVERY = 420, GUST_LEN = 210, GUST_LIFT = 0.12;   // wind: ~3.5 s gusts every 7 s that make jumps float (12% less gravity)
// Zones: the first lap goes in order; later ones are shuffled with the run's seed (never the same zone twice in a row) and lit differently (LOOKS in scenery.js)
let zoneNo = 0, look = 0, lookPrev = 0;                  // zones passed in this run; the lap whose light is on, and the one it blends from
function zoneOrder(l) {
  const a = BIOMES.map((_, i) => i);
  if (!l) return a;
  const r = courseRand(runSeed, 2e6 + l), before = zoneOrder(l - 1)[a.length - 1];
  for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  if (a[0] === before) a.push(a.shift());
  return a;
}
const lapOf = (zn) => Math.floor(zn / BIOMES.length), zoneAt = (zn) => zoneOrder(lapOf(zn))[zn % BIOMES.length];
let perks = new Set(), perk = null, perkDue = false, perkAt = -Infinity, perkShown = 0, shieldAt = 0;   // perks (perks.js): owned in this run; the options on offer, or null; one is due; when the last one was offered
let evt = null, evAt = -Infinity, evZone = -1, evLast = '';   // surprise event going on (events.js), when the last one ended, its zone and kind
let fightAt = -Infinity, bossOut = null;                 // boss fights (boss.js): running time when the last one ended; the beaten boss on its way out
let calmPts = 0;                                         // points earned in bonus stages: they do not speed the run up
let mazeAt = -Infinity;                                  // running time when the last maze ended (they are spaced by time: with combos, points fly)
let portal = null;                                       // on the way to a bonus stage or back (portal.js)
let lap = 0, maze = null, stageN = 0;                    // maze: the bonus stage being played (maze.js, cross.js, chicks.js, climb.js, dig.js, eggs.js, memo.js), or null; how many there have been in this run
const twist = (id) => lapTwists(lap).includes(id);
const gust = () => (twist('wind') && flapT % GUST_EVERY < GUST_LEN ? Math.sin(flapT % GUST_EVERY / GUST_LEN * Math.PI) ** 0.5 : 0);   // 0..1, eases in and out
// Modes: normal; hard (faster, more birds, marked in the ranking); zen (you can't lose, nothing is saved or ranked,
// and it can start in any zone you have reached). runMode is fixed when a run starts.
const MODES = ['normal', 'hard', 'zen'];
let mode = MODES.includes(store.get('dp-mode', 'normal')) ? store.get('dp-mode', 'normal') : 'normal', runMode = 'normal', zenZone = 0, zenStats = null;
// Tutorial: a short tip the first time each thing shows up (once per device profile; Ajustes > Consejos turns them off / back on)
let tipsOn = store.get('dp-tips', '1') === '1', tipQ = [], tipShow = null;
const tipsSeen = jsonList('dp-tips-seen');
const TIPS = {
  jump: L('Toca o pulsa espacio para saltar. Mantén para saltar más alto', 'Tap or press space to jump. Hold to jump higher'),
  fall: L('En el aire, desliza abajo (o pulsa abajo) para caer rápido', 'In the air, swipe down (or press down) to drop fast'),
  ball: L('En el aire, desliza abajo (o pulsa abajo): caes hecho una bola y rompes lo que aplastes', 'In the air, swipe down (or press down): you drop as a ball and smash what you land on'),
  hop: L('Salta justo al tocar el suelo: cada salto seguido llega más alto', 'Jump right as you touch the ground: each one in a row goes higher'),
  bird: L('Pájaro bajo o medio: sáltalo. Pájaro alto: pasa por debajo', 'Low or middle bird: jump it. High bird: run under it'),
  coin: L('Monedas: +10 puntos, y se gastan en la tienda', 'Coins: +10 points, and you spend them in the shop'),
  gold: L('Monedas doradas: valen 2, pero están en sitios con riesgo', 'Gold coins: worth 2, but they sit in risky spots'),
  shield: L('Escudo: aguanta un golpe. Se acumulan', 'Shield: takes one hit. They stack'),
  magnet: L('Imán: atrae las monedas cercanas unos segundos', 'Magnet: pulls in nearby coins for a few seconds'),
  star: L('Estrella: suma 1 al multiplicador de puntos durante 8 segundos', 'Star: adds 1 to your score multiplier for 8 seconds'),
  clock: L('Reloj: todo va a cámara lenta unos segundos', 'Clock: everything goes in slow motion for a few seconds'),
  rocket: L('Cohete: 4 segundos volando. Llévalo arriba y abajo a por las monedas', 'Rocket: 4 seconds of flight. Steer it up and down for the coins'),
  mover: L('Este obstáculo va más rápido que el suelo: salta un poco antes', 'This obstacle moves faster than the ground: jump a bit earlier'),
  combo: L('Combo: esquiva sin que te den. Con 10, todo puntúa x2', 'Combo: dodge without getting hit. At 10, everything scores x2'),
  close: L('Por los pelos! Pasar muy cerca de un obstáculo da puntos', 'Close call! Passing very near an obstacle gives points'),
  pit: L('Agujero: sáltalo, no se puede pisar', 'Pit: jump over it, there is no ground there'),
  swoop: L('Pájaro rojo: viene alto pero baja en picado. Sáltalo', 'Red bird: it comes in high but swoops down. Jump over it'),
  drop: L('Cae una roca: la sombra dice dónde. Salta sobre ella', 'A rock is falling: the shadow shows where. Jump over it'),
  evcoins: L('Lluvia de monedas: no hay obstáculos. Salta a por las doradas', 'Coin rain: no obstacles. Jump for the gold ones'),
  evmoon: L('Gravedad baja: saltas más y flotas. Cae rápido si te pasas', 'Low gravity: you jump higher and float. Drop fast if you overshoot'),
  evflock: L('Bandada: solo pájaros. Salta los bajos y pasa bajo los altos', 'Flock: only birds. Jump the low ones and run under the high ones'),
  evdark: L('Apagón: solo ves lo que tienes cerca. Reacciona rápido', 'Blackout: you only see what is near. React fast'),
  boss: L('Jefe de zona: aguanta hasta la zona siguiente para superarlo', 'Zone boss: hold on until the next zone to beat it'),
  fight: L('Jefe: la franja roja avisa. Si es baja, salta. Si es alta, no saltes', 'Boss: the red strip is a warning. If it is low, jump. If it is high, stay down'),
  ammo: L('Coge la bomba y se la devuelves al jefe', 'Catch the bomb to throw it back at the boss'),
  wind: L('Viento: con cada racha flotas más al saltar. Cae rápido si te pasas', 'Wind: every gust makes your jumps float. Drop fast if you overshoot'),
  fog: L('Niebla: los obstáculos se ven más tarde. Estate atento', 'Fog: you see obstacles later. Stay sharp'),
  storm: L('Tormenta: hay más obstáculos que se mueven', 'Storm: more moving obstacles'),
  missions: L('Cada partida trae 3 misiones con premio: míralas en la pausa', 'Every run brings 3 missions with a prize: see them in the pause menu'),
};
function tip(id) {
  if (!tipsOn || runMode === 'zen' && id === 'missions' || tipsSeen.includes(id) || tipQ.includes(id) || (tipShow && tipShow.id === id)) return;
  tipQ.push(id);
}
function updateTips(dt) {
  if (tipShow && (tipShow.t -= dt) <= 0) tipShow = null;
  if (!tipShow && tipQ.length) {
    const id = tipQ.shift();
    tipShow = { id, t: 270 };                            // ~4.5 s each, one at a time
    tipsSeen.push(id); store.set('dp-tips-seen', JSON.stringify(tipsSeen));
  }
}
const HARD = { start: 7.5, max: 15, ramp: 7000, birds: 0.45, birdsFrom: 150 };   // this run's mini-missions; the zone boss (end-of-zone wave)   // combo: obstacles dodged in a row without a hit                // jump buffer, screen shake, floating texts ("Cerca! +20")
const MIN_H = 75, CUT_V = 4;                           // variable jump: released early => cut once above MIN_H
const P = { h: 0, vy: 0, doubled: false, shield: 0, ownShield: 0, inv: 0, charge: 0, dodge: 0, fly: 0, flyTo: 0, ball: 0, tired: 0, hops: 0, land: 0, ram: 0, ramCd: 0, loot: 0 };

const specks = Array.from({ length: 110 }, () => ({ x: rnd(0, 1400), y: rnd(GROUND + 10, H - 4), w: Math.floor(rnd(1, 4)) * 2 }));
const clouds = Array.from({ length: 7 }, (_, i) => ({ x: i * 170 + rnd(0, 60), y: rnd(20, Math.max(40, GROUND - 110)), s: rnd(3, 5) | 0 }));
const snow = Array.from({ length: 60 }, () => ({ x: rnd(0, 1400), y: rnd(0, 400), v: rnd(0.6, 1.4), p: rnd(0, 6) }));   // Christmas snowfall
const stars = Array.from({ length: 70 }, () => ({ x: rnd(0, 1400), y: rnd(4, 220), p: rnd(0, 6) }));

function reset() {
  score = 0; speed = START_SPEED; worldX = 0; distSince = 0; gap = 320; mile = 0; flash = 0;
  night = 0; nightTarget = 0; animT = 0; flapT = 0;
  obstacles = []; dust = [];
  items = []; coinsRun = 0; coinsMissed = 0; magnetT = 0; starT = 0; slowT = 0; recordBeat = false; duelBeat = false; spawnN = 0;
  bufT = 0; shakeT = 0; popups = []; patternQ = []; combo = 0; boss = null; bossZone = -1;
  P.h = 0; P.vy = 0; P.doubled = false; P.inv = 0; P.charge = 0; P.dodge = 0; P.foxCd = 0; P.fly = 0; P.fast = false; P.ball = 0; P.tired = 0; P.hops = 0; P.land = 0; P.ram = 0; P.ramCd = 0; P.loot = 0; maze = null; portal = null; stageN = 0; mazeAt = -Infinity; calmPts = 0; evt = null; evAt = -Infinity; evZone = -1; evLast = ''; fightAt = -Infinity; bossOut = null;
  perks = new Set(); perk = null; perkDue = false; perkAt = -Infinity; shieldAt = 0;
  P.shield = animal.id === 'dog' ? 1 : 0;
  P.ownShield = P.shield;   // the dog's own shield (used first); only it counts for the achievement
  banner = { text: '', t: 0 }; newlyUnlocked = [];
  newAch = []; achQ = []; achShow = { text: '', t: 0 }; runTime = 0;
  biome = 0; biomePrev = 0; biomeT = 1; lap = 0; zoneNo = 0; look = lookPrev = 0;
  gear = gearOf(animal.id);
  hi = Number(store.get('dp-hi-' + animal.id, '0'));
}
reset();

function endZen() {                                     // back from a zen run: forget everything it counted
  if (!zenStats) return;
  const old = JSON.parse(zenStats);
  Object.keys(stats).forEach((k) => { if (!(k in old)) delete stats[k]; });
  Object.assign(stats, old); zenStats = null; persist.on = true;
}
function start() {
  endZen();
  dailyStart();
  reset();
  runMode = duel ? duel.mode : mode;                     // a duel is played in the challenger's mode and on the same course
  runSeed = duel ? duel.seed : newSeed();
  if (runMode === 'zen') {
    zenStats = JSON.stringify(stats); persist.on = false;   // nothing written while it runs (see saveStats / cloudSave)
    score = zenZone * BIOME_LEN; zoneNo = zenZone; lap = look = lookPrev = lapOf(zenZone); biome = biomePrev = zoneAt(zenZone); mile = Math.floor(score / 100); bossZone = zenZone;
    missions = []; perkDue = EXTRAS_ON && lap > 0;         // starting in a later lap: with a perk, as if you had run there
    banner = { text: L('Modo zen', 'Zen mode'), t: 150 };
  } else startMissions();
  tipQ = []; tipShow = null;
  tip('jump'); if (stats.runs > 0 && missions.length) tip('missions');
  if (runMode === 'hard') banner = { text: L('Modo difícil', 'Hard mode'), t: 150 };
  else if (HALLOWEEN && runMode === 'normal') banner = { text: L('Feliz Halloween!', 'Happy Halloween!'), t: 150 };
  else if (CHRISTMAS && runMode === 'normal') banner = { text: NEWYEAR ? L('Feliz ', 'Happy ') + newYear() + '!' : KINGS ? L('Felices Reyes!', 'Happy Three Kings!') : L('Feliz Navidad!', 'Merry Christmas!'), t: 150 };
  if (duel) banner = { text: L('Duelo: supera los ' + duel.score + ' de ' + duel.name, 'Duel: beat the ' + duel.score + ' of ' + duel.name), t: 200 };
  state = 'running';
  stopMusic(0.05); startMusic(true);
  lastRank = null;
  runToken = null;
  showShare(false);
  api('/api/start').then((r) => { if (r.ok && r.data.t) runToken = r.data.t; });   // signed token: lets the server check run time vs score
}

function die() {
  state = 'over';
  shakeT = 16;
  diedAt = performance.now();
  sfx.die();
  stopMusic(0.2);
  haptic([70, 40, 140]);
  if (score > hi) { hi = Math.floor(score); store.set('dp-hi-' + animal.id, String(hi)); animalBest[animal.id] = hi; }
  if (score > best) { best = Math.floor(score); store.set('dp-best', String(best)); }
  if (duel) duel.best = Math.max(duel.best, Math.floor(score));
  dailyEnd();
  stats.runs++;
  if (runMode !== 'zen') weeklyCheck();               // "Juega N partidas" counts at the end of each run
  cloudSaveSoon();                                      // cloud copy (if enabled) a moment after each run
  checkAch();
  saveStats();
  submitRun();
  showShare(score >= DUEL_MIN);
}

const JUMP_BUFFER = 9;                                   // frames (~150 ms) a press in the air is remembered
const FAST_FALL = 10;                                   // down / swipe down in the air: drop at least this fast
function fastFall() {
  if (state !== 'running' || P.h <= 0 || P.fly > 0) return;
  P.vy = Math.min(P.vy, -FAST_FALL); bufT = 0; P.fast = true;
  if (animal.id === 'hedge' && P.tired <= 0) { P.ball = BALL_ROLL; P.tired = BALL_REST; beep(700, 240, 0.12, 'square', 0.05); }
}
// Hedgehog: dropping fast it rolls into a ball that smashes what it falls on, and bounces off it (so it can drop on the next one).
// P.ball: frames of ball left; they only run out once it is not dropping, so it still rolls for a moment on the ground.
// P.tired: frames until the next one, counted from the end of a ball that smashed nothing (or going up and down non-stop would make it invincible).
const BALL_ROLL = 8, BALL_REST = 75, BALL_POINTS = 30, BALL_HOP = 8.5;
const smashes = (o) => P.ball > 0 && P.fly <= 0 && o.type !== 'pit' && o.kind !== 'quake';   // (there is nothing to smash in a pit or a tremor)
function smash(o) {
  o.gone = true; o.close = false; dodged(o);
  score += BALL_POINTS * comboMult(); stats.smashed = (stats.smashed || 0) + 1; checkAch();
  popup(L('Aplastado! +', 'Smashed! +') + BALL_POINTS * comboMult(), '#ffd23f');
  P.vy = BALL_HOP; P.h = Math.max(P.h, 1); P.fast = false; P.doubled = false; P.ball = BALL_ROLL; P.tired = 0;
  shakeT = Math.max(shakeT, 5); beep(180, 90, 0.08, 'square', 0.06); haptic(20); burst(o);
}
const COMBO_X2 = 10, COMBO_X3 = 25;                     // combo needed for double / triple points
const comboMult = () => (combo >= (perks.has('combo') ? PERK_X3 : COMBO_X3) ? 3 : combo >= (perks.has('combo') ? PERK_X2 : COMBO_X2) ? 2 : 1) + (starT > 0 ? 1 : 0);   // the star adds one more
const NEAR_PAD = 14, NEAR_POINTS = 20;                  // passing this close to an obstacle without touching it: bonus
const nearPoints = () => NEAR_POINTS * (perks.has('near') ? 2 : 1);
function popup(text, color) { popups.push({ text, color, t: 50 }); }
const BOOTS = () => (gear === 'boots' ? 1.07 : 1);       // spring boots: +7% take-off speed = ~15% higher
function jump() {
  if (P.fly > 0) return;                               // on the rocket there is nothing to jump
  if (P.h > 0) {
    // cat (or the double jump perk): one extra jump in mid-air
    if ((animal.id === 'cat' || perks.has('jump')) && !P.doubled) { P.doubled = true; P.vy = JUMP_V * 0.8 * BOOTS(); sfx.jump(); puff(4); stats.jumps++; if (animal.id === 'cat') stats.doubles++; checkAch(); }
    else bufT = JUMP_BUFFER;                            // pressed a moment too early: jump as soon as it lands
    return;
  }
  stats.jumps++;
  checkAch();
  const charged = animal.id === 'frog' && P.charge >= FROG_READY;          // frog: ~3/4 s on the ground since the last jump -> super jump
  if (animal.id === 'roo') bounce();
  P.vy = (charged ? JUMP_V * 1.22 : animal.id === 'bunny' ? JUMP_V * 1.1 : JUMP_V * HOPS[P.hops]) * BOOTS();
  P.charge = 0;
  if (P.hops) beep(300 + 70 * P.hops, 650 + 170 * P.hops, 0.12); else sfx.jump();
  puff(8);
}

// Kangaroo: a jump asked for right before landing (JUMP_BUFFER) or right after (P.land, frames left) goes higher than the last one, up to the third
const HOPS = [1, 1.1, 1.2], HOP_TIME = 10, HOP_POINTS = 20;
function bounce() {
  P.hops = P.land > 0 ? Math.min(HOPS.length - 1, P.hops + 1) : 0;
  if (P.hops < HOPS.length - 1) return;
  score += HOP_POINTS * comboMult(); popup(L('Rebote! +', 'Bounce! +') + HOP_POINTS * comboMult(), '#ffd23f'); stats.hops = (stats.hops || 0) + 1; checkAch();
}
// Rhino: it knocks down the first thing on the ground it runs into, then recharges (RAM_CD). It keeps the combo, but does not count as a dodge.
const RAM_TIME = 12;                                     // frames: anything touched right after goes down too
const rams = (o) => animal.id === 'rhino' && P.inv <= 0 && P.fly <= 0 && (P.ram > 0 || P.ramCd <= 0) && !['bird', 'pit'].includes(o.type) && !(o.type === 'shot' && (o.kind === 'quake' || SHOTS[o.kind].lane === 'high'));
function ram(o) {
  if (P.ram <= 0) { P.ram = RAM_TIME; P.ramCd = RAM_CD; }
  o.gone = true; stats.rams = (stats.rams || 0) + 1; popup(L('Embestida!', 'Charge!'), '#ff8a2a'); checkAch();
  shakeT = Math.max(shakeT, 8); beep(150, 60, 0.15, 'sawtooth', 0.07); haptic(30); burst(o);
}
function dodged(o) {                                     // passed, or smashed by the hedgehog: it counts, and the combo grows
  stats.dodged++; if (o.type === 'bird') stats.birds++;
  const m0 = comboMult(); combo++; stats.bestCombo = Math.max(stats.bestCombo || 0, combo); runBest.combo = Math.max(runBest.combo || 0, combo);
  if (combo >= 3) tip('combo');
  if (comboMult() > m0) { popup('Combo x' + comboMult() + '!', '#ffd23f'); sfx.mile(); }
}
function burst(o) { for (let i = 0; i < 12; i++) dust.push({ x: o.x + rnd(0, o.w), y: GROUND + o.dy + rnd(0, o.h), vx: rnd(-1, 4), vy: rnd(-3, 0.5), life: rnd(14, 26) }); }
function puff(n) {
  for (let i = 0; i < n; i++) {
    dust.push({ x: PX + rnd(4, 20), y: GROUND - rnd(0, 4), vx: rnd(-2.5, -0.5), vy: rnd(-1.5, -0.2), life: rnd(14, 26) });
  }
}

/* ---------- obstacles ---------- */
// Pickups. Coins (+10 points) come in an arc over a cactus (collected by jumping it) or in a row after an obstacle
// (low: just run through; high: jump). Rarely, a power-up (POWERS) floats at jump height.
const COIN_POINTS = 10, RISKY_FROM = 500;
const LONGER = () => (perks.has('long') ? 1.5 : 1);      // perk: power-ups last longer
const MAGNET_TIME = () => ((gear === 'scarf' ? 600 : 360) + upg.magnet * 60) * LONGER(), MAGNET_REACH = () => (magnetT <= 0 ? (perks.has('magnet') || animal.id === 'coon' ? PERK_REACH : 0) : gear === 'scarf' ? 260 : 170);   // magnet scarf: 10 s and a longer reach
const BIRD_LEAD = () => (gear === 'goggles' ? speed * 50 : 0);   // aviator goggles: birds start further out, announced at the edge
// Power-ups and how often each one comes up. Star: +1 multiplier. Clock: slow motion (the whole simulation, jumps included, so
// nothing becomes impossible to clear). Rocket: you steer it up and down (flyMove, flyDir) after a wavy row of coins,
// nothing hurts you (it knocks away what it touches) and it lands with a moment of protection.
const POWERS = { shield: 0.28, magnet: 0.24, star: 0.18, clock: 0.18, rocket: 0.12 }, POWER_IDS = Object.keys(POWERS);
const STAR_TIME = 480, SLOW_TIME = 240, SLOW = 0.35, FLY_TIME = 240, FLY_COINS = 12;
const flyH = () => Math.min(150, GROUND - 100);          // where it takes off to: high enough to clear it all, still on screen on small phones
const FLY_LOW = 16, FLY_KEY = 3.6, flyTop = () => flyH() + 15;   // how low (coins on the ground) and how high it goes; px per frame with the keys
let flyDir = 0;                                          // up / down key held: 1 / -1
function flyMove(d) { P.flyTo = Math.max(FLY_LOW, Math.min(flyTop(), P.flyTo + d)); }
const slowPace = () => maze ? 1 : 1 - SLOW * Math.max(0, Math.min(1, slowT / 30));   // 0.65 while it lasts, back to normal over the last half second
function pickPower(r) {
  for (const k of POWER_IDS) if ((r -= POWERS[k]) < 0) return k;
  return 'shield';
}
function addItems(o) {
  const r = rand();
  if (score > 400 && r < (0.1 + upg.power * 0.012) * (perks.has('powers') ? 2 : 1)) {   // "Más potenciadores": up to 16%
    items.push({ kind: pickPower(rand()), x: o.x + o.w + 120, dy: -80, w: 18, h: 18 });
    tip(items[items.length - 1].kind);
    return;
  }
  if (score < 50 || r > (gear === 'collar' ? 0.85 : 0.5)) return;   // lucky collar: coins after most obstacles
  // risky spots (from 500 points): gold coins worth 2, right above a low/mid bird or high over a cactus (a full jump)
  if (score > RISKY_FROM && rand() < 0.3 + upg.gold * 0.06 &&   // "Fiebre del oro": up to 60%
      !(o.type === 'bird' && o.dy === BIRD_HIGH)) {
    const top = o.type === 'bird' ? o.dy - 22 : -(o.h + 78);
    tip('gold');
    for (let i = 0; i < 3; i++) items.push({ kind: 'coin', v: 2, x: o.x + o.w / 2 - 27 + i * 18, dy: top - 18, w: 18, h: 18 });
    return;
  }
  tip('coin');
  if (o.type === 'cactus' && rand() < 0.6) {
    const n = 5, cx = o.x + o.w / 2, span = 150;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) - 0.5;
      items.push({ kind: 'coin', x: cx + u * span - 7, dy: -(o.h + 30 + 50 * (1 - 4 * u * u)), w: 14, h: 14 });
    }
  } else {
    const high = rand() < 0.5, n = 3 + ((rand() * 3) | 0), x0 = o.x + o.w + 60;
    for (let i = 0; i < n; i++) items.push({ kind: 'coin', x: x0 + i * 24, dy: high ? -95 : -36, w: 14, h: 14 });
  }
}
function earnCoins(v) {
  coinsRun += v; stats.coins += v;
  if (HALLOWEEN) stats.candy += v;                       // coins are candies at Halloween ("Truco o trato")
  if (CHRISTMAS) stats.gifts += v;                       // and presents at Christmas ("Feliz Navidad")
}
const coinValue = (it) => (it.v || 1) * (perks.has('coins') ? 2 : 1);   // gold coins in risky spots are worth 2; the perk doubles them all
const LOOT_EVERY = 5;                                    // raccoon: one in this many coins counts twice
function collect(it) {
  if (it.kind === 'ammo') return throwBack();            // a boss's bomb
  if (it.kind === 'coin') {
    const lucky = animal.id === 'coon' && ++P.loot % LOOT_EVERY === 0, v = coinValue(it) * (lucky ? 2 : 1);
    if (lucky) { stats.loot = (stats.loot || 0) + 1; popup(L('Moneda doble!', 'Double coin!'), '#ffd23f'); }
    if (it.v > 1) runBest.gold = (runBest.gold || 0) + 1;
    score += COIN_POINTS * v * comboMult(); earnCoins(v);
    sfx.coin(); checkAch();
  } else if (it.kind === 'shield') {
    P.shield++; sfx.power(); banner = { text: (P.shield > 1 ? L('Escudo x', 'Shield x') + P.shield : L('Escudo', 'Shield')) + '!', t: 90 };   // shields stack
  } else if (it.kind === 'star') {
    starT += STAR_TIME * LONGER(); sfx.power(); banner = { text: L('Estrella! Puntos x', 'Star! Points x') + comboMult() + ' ' + Math.ceil(starT / 60) + ' s', t: 90 };
  } else if (it.kind === 'clock') {
    slowT += SLOW_TIME * LONGER(); sfx.power(); banner = { text: L('Cámara lenta!', 'Slow motion!'), t: 90 };
  } else if (it.kind === 'rocket') {
    if (P.fly <= 0) P.flyTo = flyH();
    P.fly = FLY_TIME * LONGER(); P.vy = 0; P.doubled = false; P.fast = false; P.ball = 0; bufT = 0; sfx.power(); haptic([30, 30, 30]);
    banner = { text: fine ? L('Cohete! Arriba y abajo con las flechas', 'Rocket! Up and down with the arrow keys') : L('Cohete! Mueve el dedo arriba y abajo', 'Rocket! Move your finger up and down'), t: 120 };
    const r = courseRand(runSeed, 11e6 + spawnN), long = 50 + r() * 14, mid = (flyTop() + FLY_LOW) / 2, first = Math.asin((flyH() - mid) / (flyTop() - mid));   // the row starts at take-off height, goes down and waves
    for (let i = 0; i < (LONGER() > 1 ? 20 : FLY_COINS); i++) {
      const h = mid + (flyTop() - mid) * 0.95 * Math.sin(Math.PI - first + i * 15 / long * Math.PI / 1.5);
      items.push({ kind: 'coin', x: PX + speed * (45 + i * 15), dy: -(h + 31), w: 14, h: 14 });
    }
  } else {
    magnetT += MAGNET_TIME(); sfx.power(); banner = { text: L('Imán!', 'Magnet!') + ' ' + Math.ceil(magnetT / 60) + ' s', t: 90 };   // magnet time stacks
  }
  if (it.kind !== 'coin') { stats.powers = (stats.powers || 0) | 1 << POWER_IDS.indexOf(it.kind); checkAch(); }   // which ones have been used ("Arsenal")
  for (let i = 0; i < 6; i++) dust.push({ x: it.x + it.w / 2, y: GROUND + it.dy + it.h / 2, vx: rnd(-1.5, 1.5), vy: rnd(-1.5, 1), life: rnd(10, 18) });
}
// A moving obstacle for the current zone, or null when it would catch up with the previous obstacle too much
// (it moves faster than the ground, so the gap to the one in front shrinks until that one passes the player).
const MOVER_FROM = 800;
function makeMover() {
  const kind = ZONE_MOVER[BIOMES[biome].id], spec = MOVERS[kind];
  let extra = lerp(spec.extra[0], spec.extra[1], rand());
  const prev = obstacles[obstacles.length - 1];
  if (prev && prev.x > PX) {
    const pe = prev.extra || 0, safe = speed * 30 + 80;
    const room = (W + 20) - (prev.x + prev.w) - safe;              // gap we can afford to lose
    extra = Math.min(extra, pe + room * (1 + pe) / (prev.x - PX));
  }
  if (extra < 0.12) return null;
  const dy = 2 - spec.h;
  return { type: 'mover', kind, x: W + 20, dy, base: dy, w: spec.w, h: spec.h, extra, phase: 0, zone: BIOMES[biome].id };
}
function spawnBird(top) {
  const lead = BIRD_LEAD();                      // goggles: the bird is placed further out and everything after it shifts too
  tip('bird');
  obstacles.push({ type: 'bird', x: W + 20 + lead, dy: top, w: 14 * S, h: 9 * S });
  addItems(obstacles[obstacles.length - 1]);
  return lead;
}
function spawnCactus(n, bigOK = true) {
  const parts = [];
  let w = 0, h = 0;
  for (let i = 0; i < n; i++) {
    const big = bigOK && n < 3 && rand() < 0.4;   // 3-cactus groups stay small so they remain jumpable
    const k = big ? 4 : 3;
    const kinds = BIOMES[biome].obs, rs = rand(), rk = rand();   // always two draws, so the season does not change the course
    const kind = SEASON && rs < 0.2 ? (HALLOWEEN ? 'pumpkin' : 'xtree') : kinds[(rk * kinds.length) | 0];   // pumpkins / Christmas trees among the cacti
    parts.push({ k, dx: w, kind });
    w += 10 * k + 6;
    h = Math.max(h, 13 * k);
  }
  obstacles.push({ type: 'cactus', x: W + 20, dy: 2 - h, w: w - 6, h, parts, zone: BIOMES[biome].id });
  addItems(obstacles[obstacles.length - 1]);
  return 0;
}
// Hand-made sequences (from PATTERN_FROM points): tight gaps inside, then a long breather. Each step spawns one obstacle.
const BIRD_HIGH = -100, BIRD_MID = -58, BIRD_LOW = -34;   // high: run under it; mid and low: jump over it (there is no crouching)
const PATTERN_FROM = 600, PATTERN_CHANCE = 0.18;
const PATTERNS = {
  stairs: [() => spawnCactus(1), () => spawnCactus(2), () => spawnCactus(1, false)],
  sandwich: [() => spawnCactus(1, false), () => spawnBird(BIRD_LOW), () => spawnCactus(1, false)],
  underpass: [() => spawnBird(BIRD_HIGH), () => spawnBird(BIRD_HIGH), () => spawnCactus(2)],
  triple: [() => spawnCactus(1, false), () => spawnCactus(1, false), () => spawnCactus(1, false)],
};
// New from the second lap on: they take the place of some cacti (NEW_FROM: the lap each one starts in; lap 1 is the second)
const NEW_FROM = { pit: 1, swoop: 2, drop: 3 };
const newChance = (k) => (lap < NEW_FROM[k] ? 0 : Math.min(0.25, 0.2 + 0.02 * (lap - NEW_FROM[k])));
function spawnNew() {                                    // spawns one of them, or returns false: a plain cactus then
  const r = courseRand(runSeed, 3e6 + spawnN);           // a stream of its own, so the rest of the course stays as it was
  let x = r();
  const kind = Object.keys(NEW_FROM).find((k) => (x -= newChance(k)) < 0);
  if (!kind) return false;
  if (kind === 'swoop') { spawnBird(BIRD_HIGH); obstacles[obstacles.length - 1].swoop = true; }
  else {
    obstacles.push(kind === 'pit' ? { type: 'pit', x: W + 20, dy: 0, w: 60 + Math.round(r() * 50), h: 0, zone: BIOMES[biome].id }
      : { type: 'drop', x: W + 20, dy: -GROUND - 40, w: 30, h: 39, zone: BIOMES[biome].id });
    addItems(obstacles[obstacles.length - 1]);
  }
  tip(kind);
  return true;
}
// where a swooping bird or a falling rock is, from how many frames away it is (the player always gets ~1/3 s with it already in place)
const approach = (o, from, to) => Math.max(0, Math.min(1, (PX + speed * from - o.x) / (speed * (from - to))));
function moveNew(o) {
  if (o.swoop) { const k = approach(o, 42, 22); o.dy = lerp(BIRD_HIGH, BIRD_LOW, k * k * (3 - 2 * k)); }
  else if (o.type === 'drop' && !o.landed) {
    const k = approach(o, 50, 26); o.dy = lerp(-GROUND - 40, 2 - o.h, k * k);
    if (k === 1) { o.landed = true; beep(110, 55, 0.12, 'triangle', 0.12); for (let i = 0; i < 8; i++) dust.push({ x: o.x + rnd(-6, o.w + 6), y: GROUND - rnd(0, 6), vx: rnd(-2, 2), vy: rnd(-2, -0.4), life: rnd(12, 22) }); }
  }
}
const tightGap = () => speed * 30 + 130;
function spawn() {
  rand = courseRand(runSeed, spawnN++);
  let lead = 0;
  const rg = rand(), rb = rand(), rm = rand(), rt = rand(), rp = rand();   // gap, bird?, mover?, type, pattern?: drawn first, whatever the score and gear turn them into
  if (spawnEvent(rg)) return;
  if (boss) {                                           // zone boss: a wave of the zone's moving obstacle
    if (lap && rand() < 0.25) lead = spawnBird([BIRD_HIGH, BIRD_MID, BIRD_LOW][(rand() * 3) | 0]);   // from the second lap, with birds
    else {
      const m = makeMover();
      if (m) obstacles.push(m); else spawnCactus(1, false);
    }
    gap = speed * 30 + 170 + rg * 80; distSince = -lead;
    return;
  }
  if (!patternQ.length && score > PATTERN_FROM && rp < PATTERN_CHANCE) {
    const names = Object.keys(PATTERNS);
    patternQ = PATTERNS[names[(rand() * names.length) | 0]].slice();
  }
  if (patternQ.length) {
    lead = patternQ.shift()();
    gap = patternQ.length ? tightGap() : tightGap() * 2.4;   // the last step is followed by a breather
    distSince = -lead;
    return;
  }
  const birdOK = runMode === 'hard' ? score > HARD.birdsFrom && rb < HARD.birds : score > 300 && rb < 0.3;
  const mover = !birdOK && score > MOVER_FROM && rm < (twist('storm') ? 0.45 : 0.25) ? makeMover() : null;
  if (mover) { obstacles.push(mover); tip('mover'); }
  else if (birdOK) lead = spawnBird([BIRD_HIGH, BIRD_MID, BIRD_LOW][(rt * 3) | 0]);
  else if (!spawnNew()) spawnCactus(1 + ((rt * (score > 150 ? 3 : 2)) | 0));
  gap = speed * 30 + 120 + rg * 260;
  distSince = -lead;
}

/* ---------- zone bosses and mini-missions ---------- */
const bossLen = () => (lap ? 350 : 250), bossPoints = () => (lap ? 200 : 100);   // tougher from the second lap: longer, with birds, worth double
const BOSS_NAME = {
  desert: L('Tormenta de arena', 'Sandstorm'), snow: L('Avalancha', 'Avalanche'), city: L('Hora punta', 'Rush hour'),
  jungle: L('Lluvia de cocos', 'Coconut rain'), volcano: L('Erupción', 'Eruption'), graveyard: L('Noche de fantasmas', 'Ghost night'),
  northpole: L('Trineo desbocado', 'Runaway sleigh'),
};
// Three per run, picked at random; each pays coins (like the daily challenge prize: spendable, not for coin achievements)
const MISSIONS = [
  { id: 'birds', n: 5, reward: 20, text: (n) => L('Esquiva ' + n + ' pájaros', 'Dodge ' + n + ' birds'), val: () => stats.birds - runBest.birds0 },
  { id: 'coins', n: 20, reward: 20, text: (n) => L('Recoge ' + n + ' monedas', 'Collect ' + n + ' coins'), val: () => coinsRun },
  { id: 'close', n: 3, reward: 25, text: (n) => L(n + ' esquivas por los pelos', n + ' near misses'), val: () => (stats.close || 0) - runBest.close0 },
  { id: 'combo', n: 15, reward: 25, text: (n) => L('Combo de ' + n, 'A ' + n + ' combo'), val: () => runBest.combo || 0 },
  { id: 'zone', n: 1500, reward: 20, text: () => L('Llega a la segunda zona', 'Reach the second zone'), val: () => score },
  { id: 'gold', n: 3, reward: 25, text: (n) => L('Coge ' + n + ' monedas doradas', 'Grab ' + n + ' gold coins'), val: () => runBest.gold || 0 },
  { id: 'boss', n: 1, reward: 30, text: () => L('Supera un jefe de zona', 'Beat a zone boss'), val: () => (stats.bosses || 0) - runBest.bosses0 },
];
function startMissions() {
  runBest = { birds0: stats.birds, close0: stats.close || 0, bosses0: stats.bosses || 0 };
  missions = MISSIONS.slice().sort(() => Math.random() - 0.5).slice(0, 3).map((m) => ({ m, done: false }));
}
const missionText = (x) => x.m.text(x.m.n);
const missionProgress = (x) => Math.min(x.m.n, Math.floor(x.m.val()));
function checkMissions() {
  for (const x of missions) {
    if (x.done || x.m.val() < x.m.n) continue;
    x.done = true; stats.bonus += x.m.reward; stats.missions = (stats.missions || 0) + 1;
    popup(L('Misión +', 'Mission +') + x.m.reward, '#9be564'); sfx.ach(); saveStats();
  }
}

/* ---------- update ---------- */
function hitbox(o) {
  const y = GROUND + o.dy;
  if (o.type === 'pit') return { x: o.x + 14, y: GROUND - 6, w: o.w - 28, h: 10 };   // only touching the ground counts
  return o.type === 'bird'
    ? { x: o.x + 6, y: y + 6, w: o.w - 12, h: o.h - 12 }
    : { x: o.x + 4, y: y + 4, w: o.w - 8, h: o.h - 4 };
}
function playerBox() {
  return { x: PX + 10, y: GROUND - P.h - 48 + 6, w: 28, h: 40 };
}
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// speed rises fast at first and then more and more slowly towards the maximum; hard mode: faster from the start, and sooner at its maximum
function speedAt(pts) {
  const [s0, s1, ramp] = runMode === 'hard' ? [HARD.start, HARD.max, HARD.ramp] : [START_SPEED, MAX_SPEED, SPEED_RAMP];
  return s0 + (s1 - s0) * (1 - Math.exp(-Math.max(0, pts) / ramp));
}
function update(dt) {
  if (maze && state === 'running') return updateMaze(dt);   // the run waits while the bonus stage is on
  if (state === 'running' && perkDue && !portal) offerPerk();
  if (state === 'running' && perk) return;                  // and while you choose a perk
  if (state === 'running' && portal && updatePortal(dt)) return;   // and while the picture closes on the way to a stage, or opens on the way back
  nightTarget = NEWYEAR ? 1 : Math.floor((score + (HALLOWEEN ? 350 : 0)) / 700) % 2;   // Halloween: night comes sooner; New Year: always night (fireworks)
  night += Math.sign(nightTarget - night) * Math.min(Math.abs(nightTarget - night), 0.006 * dt);
  dust.forEach((d) => { d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt; });
  dust = dust.filter((d) => d.life > 0);
  if (flash > 0) flash -= dt;
  if (banner.t > 0 && !portal) banner.t -= dt;            // (the zone's and the lap's notices wait for the way back)
  if (achShow.t > 0) achShow.t -= dt;
  else if (achQ.length) achShow = { text: achQ.shift(), t: 170 };
  if (P.inv > 0) P.inv -= dt;
  if (state !== 'running') return;
  stats.timeSec += dt / 60 / simPace();                       // real seconds played (dt is scaled by the pace)

  speed = speedAt(score - calmPts);
  const pts = speed * dt * 0.12, fight = fightOn();
  score += fight ? fightPoints(dt) : pts * (animal.id === 'peng' ? 1.5 : 1) * comboMult();   // penguin: +50% points; combos: x2 / x3; a boss in person has its own pace (boss.js)
  if (animal.id === 'peng' && !fight) stats.slidePts += pts * 0.5;
  runTime += dt / 60 / simPace();                             // real seconds survived in this run
  stats.longestRun = Math.max(stats.longestRun || 0, runTime);
  worldX += speed * dt;
  animT += speed * dt;
  flapT += dt;

  // physics
  if (animal.id === 'frog' && P.h === 0) P.charge = Math.min(60, P.charge + dt);   // frog: charges by itself while running on the ground
  if (P.dodge > 0) P.dodge -= dt;
  if (P.foxCd > 0) P.foxCd -= dt;
  if (P.ram > 0) P.ram -= dt;
  if (P.ramCd > 0) P.ramCd -= dt;
  if (P.h === 0 && P.land > 0 && (P.land -= dt) <= 0) P.hops = 0;
  if (P.ball > 0) { if (!P.fast) P.ball -= dt; } else if (P.tired > 0) P.tired -= dt;
  if (starT > 0) starT -= dt;
  if (slowT > 0) slowT -= dt;
  if (P.fly > 0) {                                        // rocket: it goes where you steer it; then a protected fall
    P.fly -= dt; P.vy = 0; if (flyDir) flyMove(flyDir * FLY_KEY * dt);
    P.h += (P.flyTo - P.h) * Math.min(1, 0.2 * dt);
    if (P.fly <= 0) { P.fly = 0; P.inv = Math.max(P.inv, 70); }
  } else if (P.h > 0 || P.vy > 0) {
    if (!jumpHeld && P.vy > CUT_V && P.h >= MIN_H) P.vy = CUT_V;   // released early: shorter jump
    const glide = animal.id === 'chick' && jumpHeld && P.vy < 0;   // chicken: hold while falling to glide
    if (glide) stats.glideSec += dt / 60;
    P.vy -= GRAV * (glide ? 0.3 : 1) * (1 - GUST_LIFT * gust()) * evGravity() * dt;
    P.h += P.vy * dt;
    if (evOn('moon') && P.h > GROUND - 75) { P.h = GROUND - 75; P.vy = Math.min(P.vy, 0); }   // low gravity: not off the top of the screen
    if (P.h <= 0) { P.h = 0; P.vy = 0; P.doubled = false; P.fast = false; P.land = HOP_TIME; puff(5); if (bufT > 0) { bufT = 0; jump(); } }
  } else if (Math.floor(animT) % 18 === 0 && Math.random() < 0.15) puff(1);
  if (P.h > 70 && P.vy < 0 && !P.fast) tip(animal.id === 'hedge' ? 'ball' : animal.id === 'roo' ? 'hop' : 'fall');
  updateTips(dt);
  if (bufT > 0) bufT -= dt;
  if (shakeT > 0) shakeT -= dt;
  popups.forEach((p) => { p.t -= dt; }); popups = popups.filter((p) => p.t > 0);

  // unlocks
  for (const a of ANIMALS) {
    if (runMode !== 'zen' && a.unlock > best && score >= a.unlock && !bought.includes(a.id)) {
      best = Math.floor(score);
      store.set('dp-best', String(best));
      newlyUnlocked.push(a.name);
      banner = { text: a.name + L(' desbloqueado!', ' unlocked!'), t: 200 };
      sfx.unlock();
      haptic([40, 60, 40, 60, 90]);
    }
  }

  if (runMode !== 'zen') { dailyCheck(); weeklyCheck(); }
  if (!recordBeat && hi > 0 && score > hi && runMode !== 'zen') {   // overtaking the record ghost
    recordBeat = true; banner = { text: L('Nuevo récord!', 'New record!'), t: 150 }; sfx.ach(); haptic([30, 40, 30]);
  }

  if (duel && !duelBeat && Math.floor(score) > duel.score) {   // overtaking the rival's ghost: the duel is won, however far the run goes
    duelBeat = true; banner = { text: L('Has superado a ', 'You beat ') + duel.name + '!', t: 180 }; sfx.unlock(); haptic([30, 40, 30, 40, 80]);
    if (!duel.won) { duel.won = true; stats.duels = (stats.duels || 0) + 1; saveStats(); checkAch(); }
  }

  checkMissions();
  // zone boss: the last bossLen() points of every zone are a wave of its moving obstacle; reach the next zone to beat it.
  // Now and then it comes in person instead, with its own attacks (boss.js), and its prize is multiplied by the combo
  if (fight) updateFight(dt);
  if (bossOut && (bossOut.t += dt) > 50) bossOut = null;
  const zn = Math.floor(score / BIOME_LEN);
  let toMaze = false;
  if (!boss && !evt && bossZone < zn && score >= MOVER_FROM && score % BIOME_LEN >= BIOME_LEN - bossLen()) {
    bossZone = zn; boss = { zone: BIOMES[biome].id }; patternQ = [];
    if (EXTRAS_ON && runTime - fightAt >= FIGHT_EVERY) boss.fight = planFight(boss.zone);
    banner = { text: (boss.fight ? L('Jefe: ', 'Boss: ') + BOSSES[boss.zone].name : BOSS_NAME[boss.zone]) + '!', t: 150 }; sfx.power(); shakeT = 8; tip(boss.fight ? 'fight' : 'boss');
  }
  if (boss && (boss.fight ? boss.fight.done : score % BIOME_LEN < BIOME_LEN - bossLen())) {
    const won = bossPoints() * (boss.fight ? comboMult() : 1);
    boss = null; score += won; stats.bosses = (stats.bosses || 0) + 1;
    popup((fight ? L('Jefe superado! +', 'Boss beaten! +') : L('Superado! +', 'Beaten! +')) + won, '#9be564'); sfx.ach();
    toMaze = EXTRAS_ON && zn >= 2 && runTime - mazeAt >= MZ_EVERY;   // a boss opens a bonus stage, from the second one on and not too often
    if (fight) endFight(fight, toMaze);
    checkAch();
  }
  // zones
  const zNow = Math.floor(score / BIOME_LEN);
  if (zNow !== zoneNo) {
    zoneNo = zNow; biomePrev = biome; biome = zoneAt(zNow); lookPrev = look; look = lapOf(zNow); biomeT = 0;
    banner = { text: L('Zona: ', 'Zone: ') + BIOMES[biome].name, t: 150 };
  }
  // a whole lap done: prize, and the next one brings new weather (the notice replaces the zone's)
  const lp = Math.floor(score / LAP_LEN);
  if (lp > lap) {
    lap = lp;
    const names = lapTwists(lap).map((k) => TWIST_NAME[k]).join(' + ');
    banner = { text: L('Vuelta ', 'Lap ') + (lap + 1) + ': ' + names + '!' + (runMode === 'zen' ? '' : ' +' + lapPrize(lap)), t: 220 };
    lapTwists(lap).forEach(tip);
    stats.bonus += lapPrize(lap); stats.laps = (stats.laps || 0) + 1; stats.bestLap = Math.max(stats.bestLap || 1, lap + 1);
    sfx.unlock(); haptic([40, 60, 40]); saveStats(); checkAch();
    perkDue = EXTRAS_ON && runTime - perkAt >= PERK_EVERY;   // offered in the next step (after the bonus stage, if there is one)
  }
  if (biomeT < 1) biomeT = Math.min(1, biomeT + dt / 120);
  if (toMaze) openPortal();                               // (once the zone and lap have changed)

  if (EXTRAS_ON && !portal) maybeEvent();
  if (evt) updateEvent(dt);
  updatePerks();

  // milestone
  const m = Math.floor(score / 100);
  if (m > mile) {
    mile = m;
    if (m > 0) { if (m % 5 === 0) { sfx.mile(); flash = 60; } checkAch(); }   // tick + score blink only every 500 points
  }

  // obstacles
  distSince += speed * dt;
  if (distSince >= gap) spawn();
  const pb = playerBox();
  for (const o of obstacles) {
    o.x -= (o.v || speed * (1 + (o.extra || 0))) * dt;            // movers go faster than the ground; a boss's shots have a speed of their own
    if (o.type === 'shot' || o.open) moveShot(o, dt);
    if (o.type === 'mover' && MOVERS[o.kind].bounce) { o.phase += dt * 0.12; o.dy = o.base - Math.abs(Math.sin(o.phase)) * MOVERS[o.kind].bounce; }
    if (o.type === 'bird') o.f = ((animT / 14) | 0) % 2;
    moveNew(o);
    if (P.fly > 0) {                                        // flown over, or knocked away: neither a hit nor a dodge
      if (o.x < PX + 48) o.hit = true;
      if (overlap(pb, hitbox(o))) { o.gone = true; shakeT = Math.max(shakeT, 5); beep(180, 90, 0.08, 'square', 0.05); haptic(15); burst(o); }   // (never a pit: it does not fly that low)
    }
    else if (smashes(o) && overlap(pb, hitbox(o))) { smash(o); continue; }
    else if (P.inv > 0 && overlap(pb, hitbox(o))) o.hit = true;   // walking through an obstacle while invulnerable is not a dodge
    else if (!o.close) { const hb = hitbox(o); if (overlap(pb, { x: hb.x - NEAR_PAD, y: hb.y - NEAR_PAD, w: hb.w + 2 * NEAR_PAD, h: hb.h + 2 * NEAR_PAD })) o.close = true; }
    if (!o.counted && o.x + o.w < PX) {               // passed the player without touching: dodged
      o.counted = true;
      if (!o.hit) {
        dodged(o);
        if (o.close) { score += nearPoints() * comboMult(); stats.close = (stats.close || 0) + 1; popup(L('Cerca! +', 'Close! +') + nearPoints(), '#7fd0ff'); haptic(12); tip('close'); }   // near miss
        checkAch();
      }
    }
    if (P.fly > 0) continue;
    if (o.type === 'bird' && overlap(pb, hitbox(o))) {
      // turtle: birds never hurt it. fox: the first bird passes through, then the dodge recharges (FOX_CD)
      if (animal.id === 'fox' && P.dodge <= 0 && P.foxCd <= 0) { P.foxCd = FOX_CD; P.dodge = 20; }
      if (animal.id === 'turtle' || (animal.id === 'fox' && P.dodge > 0)) { o.hit = true; continue; }
    }
    if (rams(o) && overlap(pb, hitbox(o))) { ram(o); continue; }
    if (P.inv <= 0 && overlap(pb, hitbox(o))) {
      if (P.shield > 0) {
        P.shield--; P.inv = INVULN; o.hit = true;
        if (P.ownShield) { P.ownShield = 0; stats.shields++; checkAch(); }   // the achievement is about the dog's own shield
        banner = { text: L('Escudo roto!', 'Shield broken!'), t: 90 };
        combo = 0;                                     // a hit breaks the combo
        shakeT = 12;
        sfx.die();
        haptic(60);
      } else if (runMode === 'zen') {                 // zen: a hit only blinks and breaks the combo
        P.inv = INVULN; o.hit = true; combo = 0; shakeT = 10; popup(L('Ay!', 'Ouch!'), '#ff6b6b'); haptic(40);
      } else if (secondLife()) break;
      else { if (o.type === 'pit') P.h = -34; die(); break; }   // it falls in
    }
  }
  obstacles = obstacles.filter((o) => o.x + o.w > -20 && !o.gone);

  // pickups: scroll with the world; the magnet pulls nearby coins towards the player
  if (magnetT > 0) magnetT -= dt;
  const pcx = PX + 24, pcy = -(P.h + 24);
  for (const it of items) {
    it.x -= (it.v && it.kind === 'ammo' ? it.v : speed) * dt;
    if (it.rest && it.dy < it.rest) it.dy = Math.min(it.rest, it.dy + it.fall * dt);   // coin rain: down in 38 frames on any screen, before you get there
    if (it.kind === 'coin' && Math.abs(it.x + 7 - pcx) < MAGNET_REACH()) {
      const k = Math.min(1, 0.15 * dt);
      it.x += (pcx - 7 - it.x) * k; it.dy += (pcy - 7 - it.dy) * k;
    }
    if (!it.got && state === 'running' && overlap(pb, { x: it.x, y: GROUND + it.dy, w: it.w, h: it.h })) { it.got = true; collect(it); }
  }
  items.forEach((it) => { if (!it.got && it.x + it.w <= -20 && it.kind === 'coin' && state === 'running') coinsMissed += coinValue(it); });
  items = items.filter((it) => !it.got && it.x + it.w > -20);
  if (fightOn()) score = Math.min(score, fightOn().to - 1);   // coins and close calls do not end a boss fight
}
