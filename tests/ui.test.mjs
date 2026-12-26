// UI tests: drives the real game in headless Chrome (menu, overlays, a run, abilities, achievements, ranking, PWA files).
// The game exposes window.__dp only when the URL has ?test=1.
import { sleep, freePort, suite, startMockRedis, startSite, launchChrome } from './lib.mjs';

const t = suite('UI');
const redisPort = await freePort(), sitePort = await freePort();
const redis = await startMockRedis(redisPort);
const site = await startSite(sitePort, redisPort);
const chrome = await launchChrome({ width: 1000, height: 560 });
const base = site.base, url = base + '/index.html?test=1&season=off&extras=off';   // seasonal events are tested on their own (see Halloween)
const ev = chrome.ev;

async function fresh(seed = '') {                // clean storage (seeded before the game loads, so pagehide cannot overwrite it)
  await chrome.goto(base + '/manifest.json', 300);
  // Spanish texts; and today's daily challenge already done, so a random challenge can't fire its prize mid-test
  // (daily tests seed their own dp-daily)
  await ev(`localStorage.clear(); localStorage.setItem('dp-lang', 'es');
    { const d = new Date(), p = (n) => String(n).padStart(2, '0');
      localStorage.setItem('dp-daily', JSON.stringify({ date: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), type: 'time', n: 9999, animal: null, reward: 50, done: true, best: 0 }));
      const m = new Date(d); m.setDate(m.getDate() - ((m.getDay() + 6) % 7));   // and this week's challenges, already done
      localStorage.setItem('dp-weekly', JSON.stringify({ week: m.getFullYear() + '-' + p(m.getMonth() + 1) + '-' + p(m.getDate()), goals: [], base: {} })); }
    ${seed}`);
  await chrome.goto(url, 1400);
}
const click = (id) => ev(`document.getElementById('${id}').click()`);
const tap = () => ev(`document.getElementById('game').dispatchEvent(new PointerEvent('pointerdown',{clientX:300,clientY:50,bubbles:true}))`);
const esc = () => ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true}))`);
const hidden = (id) => ev(`document.getElementById('${id}').hidden`);
const startRun = async (animalId) => {
  if (animalId) await ev(`document.querySelector('[data-id=${animalId}]').click()`);
  await click('play'); await sleep(300); await tap(); await sleep(150);
};
const noObstacles = () => ev(`window.__clr = setInterval(() => { __dp.o.length = 0; }, 3)`);   // physics tests: nothing in the way
const grounded = () => chrome.waitFor(`__dp.state === 'running' && __dp.P.h === 0`, 8000, 30);   // the run starts with a jump: wait for the landing
const maxHeight = async (script, ms) => {
  await ev(`window.__max = 0; window.__t = setInterval(() => { window.__max = Math.max(window.__max, __dp.P.h); }, 3)`);
  await ev(script); await sleep(ms);
  return ev(`clearInterval(window.__t); window.__max`);
};
const airTime = async (script) => {
  await ev(`window.__air = 0; window.__a = setInterval(() => { if (__dp.P.h > 0) window.__air += 3; }, 3)`);
  await ev(script); await sleep(2800);
  return ev(`clearInterval(window.__a); window.__air`);
};

try {
  /* ---- static / PWA files ---- */
  const man = await (await fetch(base + '/manifest.json')).json();
  t.check('manifest is valid: fullscreen (no system bars) + landscape + start_url', man.display === 'fullscreen' && man.display_override[0] === 'fullscreen' && man.orientation === 'landscape' && man.start_url === './');
  t.check('system bar color matches the menu (no light blue strips)', man.theme_color === '#1d2040' && /<meta name="theme-color" content="#1d2040">/.test(await (await fetch(base + '/index.html')).text()));
  const files = [...man.icons.map((i) => i.src), ...man.screenshots.map((i) => i.src), 'sw.js', 'og-image.png', 'fonts/press-start-2p.woff2'];
  const statuses = await Promise.all(files.map(async (f) => [f, (await fetch(`${base}/${f}`)).status]));
  t.check('icons, screenshots, service worker, preview image and font all exist', statuses.every(([, s]) => s === 200), statuses.filter(([, s]) => s !== 200));

  /* ---- menu ---- */
  await fresh();
  t.check('menu: 13 animal cards, 12 locked on a fresh profile', (await ev(`document.querySelectorAll('.pick').length`)) === 13 && (await ev(`document.querySelectorAll('.pick.locked').length`)) === 12);
  t.check('menu: next unlock hint', (await ev(`document.getElementById('tag').textContent`)).includes('1000'));
  t.check('menu: pixel font loaded', await ev(`document.fonts.check('10px "Press Start 2P"')`));
  t.check('menu: play / speed / sound / ranking / achievements / help buttons', await ev(`['play','pace','mute','music','vol','shop-btn','rank-btn','ach-btn','help-btn'].every(id => document.getElementById(id))`));
  t.check('menu: install errors from Chrome = none', JSON.stringify((await chrome.send('Page.getInstallabilityErrors')).result.installabilityErrors) === '[]');
  const overflow = await (async () => {                       // phone in landscape (short screen): the menu must fit without scrolling
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 340, deviceScaleFactor: 2, mobile: true });
    await sleep(400);
    const r = await ev(`document.documentElement.scrollHeight - innerHeight`);
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
    return r;
  })();
  t.check('menu fits a 844x340 landscape phone without scrolling', overflow <= 0, overflow);

  /* ---- overlays ---- */
  await click('help-btn'); await sleep(200);
  t.check('help opens with 3 tabs', !(await hidden('help')) && (await ev(`document.querySelectorAll('#help .tab').length`)) === 3);
  await ev(`document.querySelector('[data-tab=animals]').click()`); await sleep(100);
  t.check('help: animals tab lists the 13 animals', (await ev(`document.querySelectorAll('#help-body .row').length`)) === 13);
  await esc(); await sleep(100);
  t.check('Esc closes help', await hidden('help'));
  await click('ach-btn'); await sleep(200);
  t.check('achievements screen: 0/44 on a fresh profile', (await ev(`document.getElementById('ach-count').textContent`)) === '0/44' && (await ev(`document.querySelectorAll('.ach').length`)) === 44);
  await esc(); await sleep(100);
  t.check('Esc closes achievements', await hidden('ach'));

  /* ---- a real run: start, die, game over, share, pause ---- */
  await startRun();
  t.check('run starts', (await ev('__dp.state')) === 'running');
  t.check('game over after hitting a cactus', await chrome.waitFor(`__dp.state === 'over'`, 20000));
  t.check('run is counted and "Primeros pasos" is earned', (await ev('__dp.stats.runs')) === 1 && (await ev('!!__dp.ach.first')));
  await sleep(300);
  t.check('share button appears after a run', (await hidden('share-btn')) === false);
  await ev(`window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }`);
  await click('share-btn'); await sleep(200);
  const shared = await ev('window.__shared');
  t.check('share sends score, animal and link', /puntos con Dino en DinoPixel/.test(shared?.text || '') && /\/\?duel=[0-9a-z]+\.\d+\.dino\.n$/.test(shared?.url || ''), shared);
  t.check('sharing earns "Embajador"', await ev(`!!__dp.ach.share`));
  await click('pause-btn'); await sleep(150);
  t.check('pause menu hides the share button', !(await hidden('pause')) && (await hidden('share-btn')));
  await click('resume'); await sleep(150);
  t.check('share button is back after resuming', (await hidden('share-btn')) === false);
  await click('pause-btn'); await click('home'); await sleep(200);
  t.check('menu button returns to the menu', !(await hidden('menu')) && (await hidden('stage')));

  /* ---- abilities (everything unlocked) ---- */
  const ALL = `localStorage.setItem('dp-best','20000')`;
  await fresh(ALL); await startRun('dino'); await noObstacles(); await grounded();
  const hDino = await maxHeight(`__dp.setJump(true); __dp.press()`, 1100);
  t.check('dino: full jump is about 115px', hDino > 100 && hDino < 130, hDino);

  await fresh(ALL + `;localStorage.setItem('dp-stats', JSON.stringify({doubles:49}))`); await startRun('cat'); await noObstacles(); await grounded();
  const hCat = await maxHeight(`__dp.setJump(true); __dp.press(); setTimeout(() => __dp.press(), 330)`, 1500);
  t.check('cat: a second jump in the air goes much higher than a single jump', hCat > hDino * 1.3, [hCat, hDino]);
  t.check('cat: 50th double jump earns "Rebote"', await ev(`!!__dp.ach.double50`));

  await fresh(ALL); await startRun('bunny'); await noObstacles(); await grounded();
  const hBun = await maxHeight(`__dp.setJump(true); __dp.press()`, 1200);
  t.check('bunny jumps higher than the dino', hBun > hDino * 1.1, [hBun, hDino]);

  await fresh(ALL); await startRun('chick'); await noObstacles(); await grounded();
  const airShort = await airTime(`__dp.setJump(true); __dp.press(); setTimeout(() => __dp.setJump(false), 180)`);
  await sleep(400);
  const airGlide = await airTime(`__dp.setJump(true); __dp.press()`);
  t.check('chicken: holding while falling glides (longer in the air)', airGlide > airShort * 1.2, [airGlide, airShort]);

  // penguin: +50% points, always (compare points per second with the dino)
  const pps = async (id) => { await fresh(ALL); await startRun(id); await noObstacles(); await grounded(); const a = await ev('__dp.score'); await sleep(1500); return ((await ev('__dp.score')) - a) / 1.5; };
  const rPeng = await pps('peng'), rDinoPts = await pps('dino');
  t.check('penguin: earns about 50% more points than the dino', rPeng / rDinoPts > 1.35 && rPeng / rDinoPts < 1.65, [rPeng, rDinoPts]);

  await fresh(ALL); await startRun('dog');
  t.check('dog: starts with a shield', (await ev('__dp.P.shield')) === 1);
  await chrome.waitFor(`__dp.P.shield === 0`, 20000);
  t.check('dog: the first hit is survived', (await ev('__dp.state')) === 'running' && (await ev('__dp.stats.shields')) === 1);
  t.check('dog: an obstacle walked through while invulnerable is not a dodge', (await ev('__dp.stats.dodged')) === 0);
  await ev('__dp.P.shield = 1');   // as if a shield had been picked up
  await chrome.waitFor(`__dp.P.shield === 0`, 20000);
  t.check('dog: a picked-up shield does not count for "Escudo de hierro"', (await ev('__dp.stats.shields')) === 1);
  t.check('dog: the second hit ends the run', await chrome.waitFor(`__dp.state === 'over'`, 25000));

  /* ---- the three newer animals ---- */
  // a mid-height bird right on top of the player: kills a normal animal standing up
  const birdOnPlayer = `__dp.o.push({ type: 'bird', x: 52, dy: -58, w: 42, h: 27, f: 0 })`;
  // frog: charges by itself while on the ground (~3/4 s), shown by a yellow bar (#ffd23f) above it
  const yellowAbove = () => ev(`(() => { const c = document.getElementById('game'), k = __dp.K, g = c.getContext('2d');
    const d = g.getImageData(40 * k, (__dp.GROUND - 70) * k, 70 * k, 40 * k).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 255) < 4 && Math.abs(d[i + 1] - 210) < 4 && Math.abs(d[i + 2] - 63) < 4) n++;
    return n; })()`);
  await fresh(ALL); await startRun('frog'); await noObstacles(); await grounded();
  t.check('frog: no indicator right after landing', (await yellowAbove()) === 0);
  const hFrogPlain = await maxHeight(`__dp.setJump(true); __dp.press()`, 1100);       // jumps straight away: normal jump
  await ev('__dp.setJump(false)'); await grounded();
  t.check('frog: a jump right after landing is a normal one', Math.abs(hFrogPlain - hDino) < 15, [hFrogPlain, hDino]);
  await sleep(1100);                                                                     // stay on the ground: charges by itself
  t.check('frog: after a moment on the ground the yellow "ready" bar shows', (await ev('__dp.P.charge')) >= 45 && (await yellowAbove()) > 0);
  const hFrog = await maxHeight(`__dp.setJump(true); __dp.press()`, 1400);
  t.check('frog: that jump is a super jump (one tap, no crouching)', hFrog > hDino * 1.3, [hFrog, hDino]);
  t.check('frog: the charge is spent by the jump', (await ev('__dp.P.charge')) < 45);

  await fresh(ALL); await startRun('dino'); await ev(`window.__clr = setInterval(() => { __dp.o.splice(0, __dp.o.length, ...__dp.o.filter(o => o.injected)); }, 3)`); await grounded();
  await ev(birdOnPlayer.replace("f: 0 }", "f: 0, injected: true }")); await sleep(300);
  t.check('control: the dino dies to a bird on top of it', (await ev('__dp.state')) === 'over');

  // fox: the first bird passes through, then the dodge recharges (~8 s); orange bar (#ff8a2a) above it when ready
  const orangeAbove = () => ev(`(() => { const c = document.getElementById('game'), k = __dp.K, g = c.getContext('2d');
    const d = g.getImageData(40 * k, (__dp.GROUND - 70) * k, 70 * k, 40 * k).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 255) < 4 && Math.abs(d[i + 1] - 138) < 4 && Math.abs(d[i + 2] - 42) < 4) n++;
    return n; })()`);
  await fresh(ALL); await startRun('fox'); await noObstacles(); await grounded();
  t.check('fox: starts with the dodge ready (orange bar)', (await ev('__dp.P.foxCd')) <= 0 && (await orangeAbove()) > 0);
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; ${birdOnPlayer}`); await sleep(400);
  t.check('fox: the first bird passes through, no input needed', (await ev('__dp.state')) === 'running' && (await ev('__dp.P.foxCd')) > 0);
  t.check('fox: while recharging the bar is not orange', (await orangeAbove()) === 0);
  await ev(`__dp.o.length = 0`); await sleep(300);
  await ev(`__dp.P.foxCd = 0`); await sleep(100);                    // skip the 8 s wait: recharged
  await ev(birdOnPlayer); await sleep(400);
  t.check('fox: once recharged, it dodges again', (await ev('__dp.state')) === 'running');
  await ev(`__dp.o.length = 0`); await sleep(400);
  await ev(birdOnPlayer); await sleep(300);
  t.check('fox: a bird during the recharge hits', (await ev('__dp.state')) === 'over');

  await fresh(ALL); await startRun('turtle'); await noObstacles(); await grounded();
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; ${birdOnPlayer}`); await sleep(800);
  t.check('turtle: birds do not hurt it', (await ev('__dp.state')) === 'running');
  t.check('turtle: walking through a bird is not counted as a dodge', (await ev('__dp.stats.birds')) === 0);
  await ev(`window.__clr = setInterval(() => { __dp.o.length = 0; }, 3)`);
  const rt = async () => { const a = await ev('__dp.score'); await sleep(1500); return ((await ev('__dp.score')) - a) / 1.5; };
  const rTurtle = await rt();
  await fresh(ALL); await startRun('dino'); await noObstacles(); await grounded();
  const rDino = await rt();
  t.check('turtle: same speed as everyone else (points per second)', rTurtle / rDino > 0.93 && rTurtle / rDino < 1.07, [rTurtle, rDino]);

  /* ---- no crouching: one action only ---- */
  await fresh(); await startRun(); await noObstacles(); await grounded();
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true }))`); await sleep(200);
  t.check('controls: the down arrow does nothing (no crouching)', (await ev('__dp.P.h')) === 0 && (await ev('__dp.state')) === 'running');
  const r0 = await ev(`(() => { const r = document.getElementById('game').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.9]; })()`);
  await ev(`document.getElementById('game').dispatchEvent(new PointerEvent('pointerdown', { clientX: ${r0[0]}, clientY: ${r0[1]}, bubbles: true }))`); await sleep(150);
  t.check('controls: tapping the lower part of the screen jumps too', (await ev('__dp.P.h')) > 0);
  await ev('__dp.setScore(400)'); await sleep(100);
  const tops = await ev(`(() => { const s = new Set(); for (let i = 0; i < 600; i++) { __dp.o.length = 0; __dp.spawn(); __dp.o.filter(o => o.type === 'bird').forEach(o => s.add(o.dy)); } __dp.o.length = 0; return [...s].sort((a, b) => a - b); })()`);   // the real spawner
  t.check('birds: three heights (high: run under; mid and low: jump), all valid', JSON.stringify(tops) === '[-100,-58,-34]', tops);
  await ev('__dp.o.length = 0');
  // a mid-height bird can be jumped: hold the jump as it arrives and stay alive
  await fresh(); await startRun(); await noObstacles(); await grounded();
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.o.push({ type: 'bird', x: 300, dy: -58, w: 42, h: 27, f: 0 })`);
  await ev(`window.__jb = setInterval(() => { const b = __dp.o[0]; if (b && b.x < 50 + 48 + __dp.speed * 9 && __dp.P.h === 0) { __dp.setJump(true); __dp.press(); } }, 5)`);
  await sleep(1500);
  t.check('birds: a mid-height bird can be jumped over', (await ev('__dp.state')) === 'running');
  await ev('clearInterval(window.__jb)');

  /* ---- vibration button: only where the Vibration API exists (Android), hidden on iPhone ---- */
  t.check('vibration: the button shows when navigator.vibrate exists', (await hidden('vibe')) === false);
  { const sc = (await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: "delete Navigator.prototype.vibrate; Object.defineProperty(HTMLInputElement.prototype, 'switch', { value: false, writable: true })" })).result.identifier;   // like iOS Safari
    await chrome.goto(url, 1400);
    t.check('vibration: no Vibration API (iPhone) -> no Vibración button', (await ev('typeof navigator.vibrate')) === 'undefined' && (await hidden('vibe')) === true);
    await chrome.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sc }); await chrome.goto(url, 1400); }

  /* ---- moving obstacles ---- */
  await fresh(); await startRun();
  await ev(`window.__inv = setInterval(() => { __dp.P.inv = 1e6; }, 5)`);
  const cactusAt = (x) => `__dp.o.push({ type: 'cactus', x: ${x}, dy: -37, w: 30, h: 39, parts: [{ k: 3, dx: 0, kind: 'cactus' }], zone: 'desert' })`;
  // they show up by themselves from 800 points
  await ev('__dp.setScore(850)');
  t.check('movers: they appear by themselves after 800 points', await chrome.waitFor(`__dp.o.some(o => o.type === 'mover')`, 60000));
  const zoneMover = {};
  for (const [sc, zone] of [[900, 'desert'], [1600, 'snow'], [3100, 'city'], [4600, 'jungle'], [6100, 'volcano']]) {
    await ev(`__dp.setScore(${sc})`); await sleep(400);
    zoneMover[zone] = (await ev('(() => { __dp.o.length = 0; return __dp.spawnMover(); })()'))?.kind;   // clear + make in one step (no spawn in between)
  }
  t.check('movers: one per zone (tumbleweed / snowball / car)', zoneMover.desert === 'tumbleweed' && zoneMover.snow === 'snowball' && zoneMover.city === 'car' && zoneMover.jungle === 'coconut' && zoneMover.volcano === 'boulder', zoneMover);
  // they go faster than the ground: compare with a cactus placed at the same time
  await ev('__dp.setScore(900)'); await sleep(400);
  await ev(`window.__keep = setInterval(() => { for (let i = __dp.o.length - 1; i >= 0; i--) if (!__dp.o[i].keep) __dp.o.splice(i, 1); }, 3)`);
  await ev(`{ __dp.o.length = 0; const m = __dp.makeMover(); m.keep = 1; m.x = 800; ${cactusAt(800)}; __dp.o[0].keep = 1; __dp.o.push(m); }`);   // mover made first: nothing in front of it
  const p0 = await ev('__dp.o.map(o => o.x)'); await sleep(350); const p1 = await ev('__dp.o.map(o => o.x)');
  const ratio = (p0[1] - p1[1]) / (p0[0] - p1[0]), ext = await ev('__dp.o[1].extra');
  t.check('movers: they move faster than the ground (by their "extra")', Math.abs(ratio - (1 + ext)) < 0.08, [ratio, ext]);
  const dys = new Set(); for (let i = 0; i < 10; i++) { dys.add(Math.round(await ev('__dp.o[1].dy'))); await sleep(40); }
  t.check('movers: the tumbleweed bounces', dys.size > 3, [...dys]);
  // fairness: a mover never closes in on the obstacle in front more than the safe gap
  await ev(`{ __dp.o.length = 0; ${cactusAt(300)}; __dp.o[0].keep = 1; window.__safe = __dp.speed * 30 + 80; const m = __dp.makeMover(); if (m) { m.keep = 1; __dp.o.push(m); } }`);
  const minGap = await ev(`new Promise((res) => { let g = 1e9; const t = setInterval(() => { const [a, b] = __dp.o; if (!b || a.x <= 50) { clearInterval(t); res(g); return; } g = Math.min(g, b.x - (a.x + a.w)); }, 4); })`);
  t.check('movers: they never get closer than the safe gap to the obstacle in front', minGap >= (await ev('window.__safe')) * 0.9, [minGap, await ev('window.__safe')]);
  await ev(`__dp.o.length = 0; ${cactusAt('__dp.W - 20')}; __dp.o[0].keep = 1`);   // right next to where new obstacles appear
  t.check('movers: with no room (obstacle just ahead) no mover is made', (await ev('__dp.makeMover()')) === null);
  await ev('clearInterval(window.__keep); clearInterval(window.__inv); __dp.P.inv = 0');
  await sleep(100);
  await ev(`{ __dp.o.length = 0; const m = __dp.makeMover(); m.x = 54; __dp.o.push(m); }`); await sleep(300);
  t.check('movers: touching one ends the run', (await ev('__dp.state')) === 'over');

  /* ---- pickups: coins, shield, magnet ---- */
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({coins:99}))`); await startRun(); await noObstacles(); await grounded();
  await ev(`clearInterval(window.__clr); window.__clr = setInterval(() => { __dp.o.length = 0; }, 3)`);
  // obstacles keep spawning (and bring their own random coins): keep only the items this test places (tagged)
  await ev(`window.__onlyTagged = setInterval(() => { for (let i = __dp.items.length - 1; i >= 0; i--) if (!__dp.items[i].tag) __dp.items.splice(i, 1); }, 3)`);
  const coinAt = (x, dy) => ev(`__dp.items.push({ kind: 'coin', x: ${x}, dy: ${dy}, w: 14, h: 14, tag: 1 })`);
  const s0 = await ev('__dp.score');
  await coinAt(56, -30); await sleep(250);
  t.check('coin: running into a low coin collects it', (await ev('__dp.coinsRun')) === 1 && (await ev('__dp.items.length')) === 0);
  t.check('coin: it is worth 10 points', (await ev('__dp.score')) - s0 >= 10);
  t.check('coin: the 100th coin earns "Hucha"', await ev('!!__dp.ach.coins100'));
  await coinAt(56, -140); await sleep(300);
  t.check('coin: a coin high in the air is not collected while running', (await ev('__dp.coinsRun')) === 1);
  await ev('__dp.items.length = 0');
  await ev(`__dp.items.push({ kind: 'shield', x: 56, dy: -30, w: 18, h: 18, tag: 1 })`); await sleep(250);
  t.check('shield pickup: gives a shield to any animal', (await ev('__dp.P.shield')) === 1);
  await ev(`__dp.items.push({ kind: 'shield', x: 56, dy: -30, w: 18, h: 18, tag: 1 })`); await sleep(250);
  t.check('shield pickup: shields stack', (await ev('__dp.P.shield')) === 2);
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.o.push({ type: 'bird', x: 52, dy: -58, w: 42, h: 27, f: 0 })`); await sleep(300);
  t.check('shield pickup: a hit uses only one stacked shield', (await ev('__dp.state')) === 'running' && (await ev('__dp.P.shield')) === 1);
  await ev(`__dp.P.shield = 0`);
  await ev(`window.__clr = setInterval(() => { __dp.o.length = 0; }, 3)`); await sleep(1700);
  await ev(`__dp.items.push({ kind: 'magnet', x: 56, dy: -30, w: 18, h: 18, tag: 1 })`); await sleep(250);
  t.check('magnet pickup: starts a 6 s magnet', (await ev('__dp.magnetT')) > 300);
  const m1 = await ev('__dp.magnetT');
  await ev(`__dp.items.push({ kind: 'magnet', x: 56, dy: -30, w: 18, h: 18, tag: 1 })`); await sleep(250);
  t.check('magnet: a second magnet adds its 6 s to the time left', (await ev('__dp.magnetT')) > m1 + 300, [m1, await ev('__dp.magnetT')]);
  const c1 = await ev('__dp.coinsRun');
  await coinAt(150, -140); await sleep(1200);
  t.check('magnet: pulls in a coin that would be out of reach', (await ev('__dp.coinsRun')) === c1 + 1);
  await ev('clearInterval(window.__onlyTagged)');
  // the menu wallet shows the total of coins ever collected
  await click('pause-btn'); await click('home'); await sleep(200);
  t.check('wallet: the menu shows the total coins (99 seeded + the ones collected)', (await ev(`document.getElementById('coins-total').textContent`)) === String(await ev('__dp.stats.coins')) && (await ev('__dp.stats.coins')) >= 101);
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({coins:12345}))`);
  t.check('wallet: big totals are grouped (12.345)', (await ev(`document.getElementById('coins-total').textContent`)) === '12.345');
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 340, deviceScaleFactor: 2, mobile: true }); await sleep(400);
  const wal = await ev(`(() => { const a = document.getElementById('wallet').getBoundingClientRect(), b = document.querySelector('#menu h1').getBoundingClientRect();
    return { overlap: a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, inside: a.right <= innerWidth && a.top >= 0 }; })()`);
  t.check('wallet: on a landscape phone it does not cover the title and stays on screen', !wal.overlap && wal.inside, wal);
  { const m = await ev(`(() => { const w = document.getElementById('wallet').getBoundingClientRect(), c = document.querySelector('.corner-left').getBoundingClientRect();
      return { right: innerWidth - w.right, left: c.left, top: Math.min(w.top, c.top) }; })()`);
    t.check('corners: wallet and Reto keep clear of rounded screen corners with no safe-area inset (Android)', m.right >= 30 && m.left >= 30 && m.top >= 22, m); }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  await click('play'); await sleep(300);
  t.check('wallet: hidden during the game', (await ev(`document.getElementById('wallet').offsetParent`)) === null);

  /* ---- daily challenge ---- */
  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = ymd(new Date()), yesterday = ymd(new Date(Date.now() - 864e5));
  await fresh();
  const d1 = await ev('JSON.stringify(__dp.daily)');
  t.check('daily: a challenge for today is created', JSON.parse(d1).date === today && ['animal', 'coins', 'birds', 'dodge', 'time'].includes(JSON.parse(d1).type), d1);
  await chrome.goto(base + '/manifest.json', 300); await chrome.goto(url, 1400);
  t.check('daily: it stays the same all day (after a reload)', (await ev('JSON.stringify(__dp.daily)')) === d1);
  const variety = await ev(`(() => { const s = new Set(); for (let i = 0; i < 60; i++) { const d = new Date(2026, 0, 1 + i); s.add(__dp.makeDaily(d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(), ['dino']).type); } return s.size; })()`);
  t.check('daily: the 5 kinds of challenge come up over two months', variety === 5, variety);
  t.check('daily: same date -> same challenge (deterministic)', (await ev(`JSON.stringify(__dp.makeDaily('2026-12-01', ['dino','cat']))`)) === (await ev(`JSON.stringify(__dp.makeDaily('2026-12-01', ['dino','cat']))`)));
  const coinsDaily = (extra) => `localStorage.setItem('dp-daily', JSON.stringify({ date: '${today}', type: 'coins', n: 1, animal: null, reward: 50, done: false, best: 0 })); ${extra || ''}`;
  await fresh(coinsDaily());
  await click('play'); await sleep(300);
  t.check('daily: the start screen shows the challenge', (await ev(`__dp.textBoxes.map(b => b.t).join('|')`)).includes('Reto: Recoge 1 monedas en una partida'));
  await tap(); await sleep(150); await noObstacles(); await grounded();
  await ev(`window.__onlyTagged = setInterval(() => { for (let i = __dp.items.length - 1; i >= 0; i--) if (!__dp.items[i].tag) __dp.items.splice(i, 1); }, 3)`);
  await ev(`__dp.items.push({ kind: 'coin', x: 56, dy: -30, w: 14, h: 14, tag: 1 })`); await sleep(300);
  t.check('daily: completing it pays the prize (50) on top of the coin', (await ev('__dp.daily.done')) && (await ev('__dp.balance()')) === 51 && (await ev('__dp.stats.bonus')) === 50);
  t.check('daily: a banner announces it, streak starts at 1', (await ev('__dp.banner.text')) === 'Reto del día! +50' && (await ev('__dp.stats.dailyStreak')) === 1 && (await ev('__dp.stats.dailyDone')) === 1);
  t.check('daily: prize coins do not count for the coin achievements', (await ev('__dp.stats.coins')) === 1);
  await ev(`__dp.items.push({ kind: 'coin', x: 56, dy: -30, w: 14, h: 14, tag: 1 })`); await sleep(300);
  t.check('daily: it pays only once a day', (await ev('__dp.stats.bonus')) === 50);
  await ev('clearInterval(window.__onlyTagged)');
  await click('pause-btn'); await click('home'); await sleep(150);
  t.check('daily: the menu chip shows it as done', await ev(`document.getElementById('daily-chip').classList.contains('done')`));
  await ev(`document.getElementById('daily-chip').click()`); await sleep(150);
  t.check('daily: the detail screen says it is completed', /Completado/.test(await ev(`document.getElementById('daily-body').textContent`)));
  await esc(); await sleep(100);
  // streak: yesterday's challenge was done, with a 2-day streak -> today is day 3, prize 50 + 2x10
  await fresh(coinsDaily(`localStorage.setItem('dp-stats', JSON.stringify({ dailyLast: '${yesterday}', dailyStreak: 2, dailyDone: 6 }))`));
  await startRun(); await noObstacles(); await grounded();
  await ev(`window.__onlyTagged = setInterval(() => { for (let i = __dp.items.length - 1; i >= 0; i--) if (!__dp.items[i].tag) __dp.items.splice(i, 1); }, 3)`);
  await ev(`__dp.items.push({ kind: 'coin', x: 56, dy: -30, w: 14, h: 14, tag: 1 })`); await sleep(300);
  t.check('daily: a streak adds +10 per day (day 3 -> 70)', (await ev('__dp.stats.dailyStreak')) === 3 && (await ev('__dp.stats.bonus')) === 70, [await ev('__dp.stats.dailyStreak'), await ev('__dp.stats.bonus')]);
  t.check('daily: the 7th completed challenge earns "Constancia"', await ev('!!__dp.ach.daily7'));
  await ev('clearInterval(window.__onlyTagged)');

  /* ---- cloud save: activate, autosave after a run, restore on a clean device, delete ---- */
  const load = async (code) => (await fetch(base + '/api/load', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })).json();
  await fresh(`localStorage.setItem('dp-best', '3333'); localStorage.setItem('dp-stats', JSON.stringify({ coins: 77, runs: 5 })); localStorage.setItem('dp-skin-dino', 'gold'); localStorage.setItem('dp-vol', '0.5')`);
  await ev(`document.getElementById('cloud-chip').click()`); await sleep(150);
  t.check('cloud: off by default, with an "activate" button', !(await hidden('cloud')) && !(await hidden('cloud-off')) && (await hidden('cloud-active')));
  await click('cloud-on'); await chrome.waitFor(`!!__dp.cloudCode`, 5000);
  const ccode = await ev('__dp.cloudCode');
  t.check('cloud: activating shows a recovery code and remembers it', /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(ccode) && (await ev(`document.getElementById('cloud-code').textContent`)) === ccode && (await ev(`localStorage.getItem('dp-cloud')`)) === ccode);
  let saved = await load(ccode);
  t.check('cloud: the server copy has the progress (best, coins, skin)', saved.data.keys['dp-best'] === '3333' && JSON.parse(saved.data.keys['dp-stats']).coins === 77 && saved.data.keys['dp-skin-dino'] === 'gold');
  t.check('cloud: device settings are not uploaded (volume)', !('dp-vol' in saved.data.keys) && !('dp-cloud' in saved.data.keys));
  await esc(); await sleep(100);
  await startRun();
  await chrome.waitFor(`__dp.state === 'over'`, 25000);
  await sleep(3000);                                         // autosave runs 2 s after the run ends
  saved = await load(ccode);
  t.check('cloud: a finished run is saved automatically', JSON.parse(saved.data.keys['dp-stats']).runs === 6, JSON.parse(saved.data.keys['dp-stats']).runs);
  // a "new phone": clean storage, different local progress and its own volume setting
  await fresh(`localStorage.setItem('dp-best', '10'); localStorage.setItem('dp-vol', '0.25')`);
  await ev(`document.getElementById('cloud-chip').click()`); await sleep(150);
  await ev(`document.getElementById('cloud-input').value = '${ccode.toLowerCase()}'`);
  await click('cloud-restore');
  t.check('cloud: restoring asks for confirmation first', await chrome.waitFor(`/Pulsa otra vez/.test(document.getElementById('cloud-restore').textContent)`, 5000));
  await click('cloud-restore'); await sleep(1800);           // replaces local data and reloads the page
  t.check('cloud: after restoring, the progress is back (best, coins, runs, skin)', (await ev('__dp.best')) === 3333 && (await ev('__dp.stats.coins')) === 77 && (await ev('__dp.stats.runs')) === 6 && (await ev(`localStorage.getItem('dp-skin-dino')`)) === 'gold');
  t.check('cloud: the device keeps saving to the same code', (await ev('__dp.cloudCode')) === ccode);
  t.check('cloud: device settings stay as they were on this device', (await ev(`localStorage.getItem('dp-vol')`)) === '0.25');
  t.check('cloud: the wallet shows the restored coins', (await ev(`document.getElementById('coins-total').textContent`)) === '77');
  await ev(`document.getElementById('cloud-chip').click()`); await sleep(150);
  await click('cloud-del'); await click('cloud-del');
  t.check('cloud: delete (two clicks) removes the server copy and forgets the code here', (await chrome.waitFor(`!__dp.cloudCode`, 5000)) && (await load(ccode)).error === 'not_found' && (await ev('__dp.best')) === 3333);
  await esc(); await sleep(100);
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 340, deviceScaleFactor: 2, mobile: true }); await sleep(400);
  const corner = await ev(`(() => { const a = document.querySelector('.corner-left').getBoundingClientRect(), b = document.querySelector('#menu h1').getBoundingClientRect();
    return !(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) && a.left >= 0; })()`);
  t.check('cloud: the Reto/Guardado buttons do not cover the title on a landscape phone', corner);
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });

  /* ---- statistics + shop ---- */
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({coins:1500, runs:42, timeSec:5430, jumps:812}))`);
  await click('ach-btn'); await ev(`document.querySelector('[data-atab=stats]').click()`); await sleep(150);
  const stx = await ev(`document.getElementById('ach-body').textContent`);
  t.check('stats: the statistics tab shows runs, play time and jumps', /Partidas jugadas42/.test(stx) && /1 h 30 min/.test(stx) && /Saltos812/.test(stx), stx.slice(0, 160));
  t.check('stats: it lists a record for each of the 13 animals', (await ev(`document.querySelectorAll('#ach-body .rec').length`)) === 13);
  await esc(); await sleep(100);
  await ev(`document.getElementById('wallet').click()`); await sleep(200);
  t.check('shop: tapping the wallet opens the shop with the balance', !(await hidden('shop')) && (await ev(`document.getElementById('shop-balance').textContent`)) === '1500');
  const buyFor = (name) => ev(`(() => { const row = [...document.querySelectorAll('#shop-body .item')].find(r => r.querySelector('em').textContent === '${name}'); row.querySelector('.buy').click(); })()`);
  await buyFor('Gato'); await sleep(150);
  t.check('shop: buying the cat (100) unlocks it and lowers the balance', (await ev(`document.getElementById('shop-balance').textContent`)) === '1400' && (await ev(`!document.querySelector('[data-id=cat]').classList.contains('locked')`)));
  t.check('shop: spending does not lower the coins collected (achievements keep counting)', (await ev('__dp.stats.coins')) === 1500 && (await ev('__dp.stats.spent')) === 100);
  await buyFor('Tortuga'); await sleep(150);
  t.check('shop: buying the turtle (800) leaves 600', (await ev(`document.getElementById('shop-balance').textContent`)) === '600');
  await buyFor('Zorro'); await sleep(150);
  t.check('shop: not enough coins -> nothing bought, says how many are missing', (await ev(`document.getElementById('shop-balance').textContent`)) === '600' && /Te faltan 100/.test(await ev(`document.getElementById('shop-msg').textContent`)) && (await ev(`document.querySelector('[data-id=fox]').classList.contains('locked')`)));
  await esc(); await sleep(100);
  t.check('shop: the menu wallet shows what is left to spend', (await ev(`document.getElementById('coins-total').textContent`)) === '600');
  await chrome.goto(base + '/manifest.json', 300); await chrome.goto(url, 1400);
  t.check('shop: purchases survive a reload', (await ev(`!document.querySelector('[data-id=turtle]').classList.contains('locked')`)) && (await ev(`document.getElementById('coins-total').textContent`)) === '600');
  // colour skin: the dino's green (#4caf50) disappears from the player once the gold skin is on
  const greenOnPlayer = () => ev(`(() => { const c = document.getElementById('game'), k = __dp.K, g = c.getContext('2d');
    const d = g.getImageData(50 * k, (__dp.GROUND - 50) * k, 50 * k, 50 * k).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 76) < 4 && Math.abs(d[i + 1] - 175) < 4 && Math.abs(d[i + 2] - 80) < 4) n++;
    return n; })()`);
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({coins:400}))`);
  await click('play'); await sleep(400);
  const greenBefore = await greenOnPlayer();
  await click('pause-btn'); await click('home'); await sleep(150);
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=skins]').click()`); await sleep(150);
  await buyFor('Dorado'); await sleep(150);
  t.check('skins: buying "Dorado" (300) equips it on the selected animal', (await ev(`localStorage.getItem('dp-skin-dino')`)) === 'gold' && (await ev(`document.getElementById('shop-balance').textContent`)) === '100');
  await esc(); await click('play'); await sleep(400);
  const greenAfter = await greenOnPlayer();
  t.check('skins: the game draws the dino in gold (its green is gone)', greenBefore > 0 && greenAfter === 0, [greenBefore, greenAfter]);
  await click('pause-btn'); await click('home'); await sleep(150);
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=skins]').click()`); await sleep(150);
  await buyFor('Original'); await sleep(150);
  t.check('skins: switching back to "Original" is free', (await ev(`localStorage.getItem('dp-skin-dino')`)) === 'base' && (await ev(`document.getElementById('shop-balance').textContent`)) === '100');
  await esc(); await sleep(100);
  // hats: the cap's red (#e53935) shows above the player once it is bought
  const capRed = () => ev(`(() => { const c = document.getElementById('game'), k = __dp.K, g = c.getContext('2d');
    const d = g.getImageData(40 * k, (__dp.GROUND - 200) * k, 80 * k, 200 * k).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 229) < 4 && Math.abs(d[i + 1] - 57) < 4 && Math.abs(d[i + 2] - 53) < 4) n++;
    return n; })()`);
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({coins:400}))`);
  await click('play'); await sleep(400);
  const capBefore = await capRed();
  await click('pause-btn'); await click('home'); await sleep(150);
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=hats]').click()`); await sleep(150);
  t.check('hats: the shop has a hats tab with 5 hats plus "Sin sombrero"', (await ev(`document.querySelectorAll('#shop-body .item').length`)) === 6);
  await buyFor('Gorra'); await sleep(150);
  t.check('hats: buying "Gorra" (150) puts it on the selected animal', (await ev(`localStorage.getItem('dp-hat-dino')`)) === 'cap' && (await ev(`document.getElementById('shop-balance').textContent`)) === '250');
  await esc(); await click('play'); await sleep(400);
  const capAfter = await capRed();
  t.check('hats: the game draws the cap on the dino', capBefore === 0 && capAfter > 20, [capBefore, capAfter]);
  await click('pause-btn'); await click('home'); await sleep(150);
  t.check('hats: the menu card is drawn with the hat (taller image fitted in)', await ev(`(() => { const c = document.querySelector('[data-id=dino] canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 229) < 4 && Math.abs(d[i + 1] - 57) < 4 && Math.abs(d[i + 2] - 53) < 4) return true; return false; })()`));
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=hats]').click()`); await sleep(150);
  await buyFor('Sin sombrero'); await sleep(150);
  t.check('hats: taking it off is free and it stays bought', (await ev(`localStorage.getItem('dp-hat-dino')`)) === 'none' && (await ev(`document.getElementById('shop-balance').textContent`)) === '250' && (await ev(`localStorage.getItem('dp-hats')`)) === '["cap"]');
  await esc(); await sleep(100);

  // pickups appear by themselves during a run
  await fresh(); await startRun();
  await ev(`setInterval(() => { __dp.P.inv = 1e6; }, 5); window.__kinds = {}; setInterval(() => __dp.items.forEach(i => { __kinds[i.kind] = 1; }), 30)`);
  await ev('__dp.setScore(600)');
  t.check('pickups: coins (and power-ups) show up during a run', await chrome.waitFor(`!!window.__kinds.coin`, 45000), await ev('window.__kinds'));

  /* ---- achievements: silent on load, banner in game ---- */
  await fresh(`localStorage.setItem('dp-best','600'); localStorage.setItem('dp-stats', JSON.stringify({jumps:199}))`);
  t.check('already-earned achievements are marked silently on load', (await ev(`!!__dp.ach.s500`)) && (await ev('__dp.achShow.t')) === 0 && (await ev('__dp.newAch.length')) === 0);
  await startRun();
  t.check('the 200th jump earns "Saltarín" with an on-screen banner', (await ev(`!!__dp.ach.jumps200`)) && (await ev('__dp.achShow.text')) === 'Saltarín');

  /* ---- music (procedural chiptune; autoplay is allowed by the test browser flags) ---- */
  await fresh();
  t.check('music: on by default, silent in the menu', (await ev('__dp.music.on')) === true && (await ev('__dp.music.playing')) === false);
  await startRun('dino'); await noObstacles(); await grounded();
  t.check('music: starts with the run', (await ev('__dp.music.playing')) === true);
  await ev(`(() => { const a = __dp.music.gain.context; window.__an = a.createAnalyser(); window.__an.fftSize = 2048; __dp.music.gain.connect(window.__an); })()`);
  const rms = () => ev(`(() => { const d = new Float32Array(window.__an.fftSize); window.__an.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length); })()`);
  const peakOf = async (n = 20) => { let p = 0; for (let i = 0; i < n; i++) { p = Math.max(p, await rms()); await sleep(60); } return p; };
  const peak = await peakOf();
  t.check('music: audible output on the music bus while playing', peak > 0.003, peak);
  const n0 = await ev('__dp.music.notes'); await sleep(1000);
  t.check('music: notes keep being scheduled', (await ev('__dp.music.notes')) - n0 > 8);
  const bpmSlow = await ev('__dp.music.bpm');
  await ev('__dp.setScore(40000)'); await sleep(700);
  const bpmFast = await ev('__dp.music.bpm');
  t.check('music: tempo rises with the game speed', bpmFast > bpmSlow * 1.3, [bpmSlow, bpmFast]);
  await click('pause-btn'); await sleep(600);
  t.check('music: stops when the game is paused (and goes silent)', (await ev('__dp.music.playing')) === false && (await peakOf(8)) < 0.001);
  await click('resume'); await sleep(400);
  t.check('music: resumes after the pause', (await ev('__dp.music.playing')) === true);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN', bubbles: true }))`); await sleep(500);
  t.check('music: N turns it off (button label follows)', (await ev('__dp.music.playing')) === false && (await ev(`document.querySelector('#music span').textContent`)) === 'Sin música' && (await ev(`localStorage.getItem('dp-music')`)) === '0');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN', bubbles: true }))`); await sleep(400);
  t.check('music: N turns it back on and it restarts mid-run', (await ev('__dp.music.playing')) === true);
  /* music follows the zone (desert -> snow -> city), switching on the next bar line */
  await fresh(); await startRun('dino'); await ev(`setInterval(() => { __dp.P.inv = 1e6; }, 5)`); await sleep(1200);
  t.check('music: the desert song plays first (square lead)', (await ev('__dp.music.zone')) === 'desert' && (await ev('__dp.music.lastLead')) === 'square', [await ev('__dp.music.zone'), await ev('__dp.music.lastLead')]);
  await ev('__dp.setScore(1495)');
  t.check('music: entering the snow switches to the snow song (bell-like triangle lead)', (await chrome.waitFor(`__dp.music.zone === 'snow'`, 6000)) && (await chrome.waitFor(`__dp.music.lastLead === 'triangle'`, 4000)));
  await ev('__dp.setScore(2995)');
  t.check('music: entering the city switches to the city song (sawtooth lead)', (await chrome.waitFor(`__dp.music.zone === 'city'`, 6000)) && (await chrome.waitFor(`__dp.music.lastLead === 'sawtooth'`, 4000)));
  await ev('__dp.setScore(4495)');
  t.check('music: entering the jungle switches to the jungle song (sine lead)', (await chrome.waitFor(`__dp.music.zone === 'jungle'`, 6000)) && (await chrome.waitFor(`__dp.music.lastLead === 'sine'`, 4000)));
  await ev('__dp.setScore(5995)');
  t.check('music: entering the volcano switches to the volcano song', await chrome.waitFor(`__dp.music.zone === 'volcano'`, 6000));

  await fresh(); await startRun('dino');
  t.check('music: stops on game over', (await chrome.waitFor(`__dp.state === 'over'`, 25000)) && (await ev('__dp.music.playing')) === false);
  await fresh(`localStorage.setItem('dp-music', '0')`); await startRun('dino');
  t.check('music: a saved "off" is respected (no music, button says so)', (await ev('__dp.music.playing')) === false && (await ev(`document.querySelector('#music span').textContent`)) === 'Sin música');

  /* ---- sounds: soft tick every 500 points, own sounds for achievements and new animals ---- */
  await fresh(); await startRun(); await noObstacles(); await grounded();
  await ev(`window.__calls = { mile: 0, ach: 0, unlock: 0 }; for (const k of Object.keys(__calls)) { const f = __dp.sfx[k]; __dp.sfx[k] = (...a) => { __calls[k]++; return f(...a); }; }`);
  for (const sc of [95, 195, 295, 395]) { await ev(`__dp.setScore(${sc})`); await sleep(450); }
  t.check('sound: no tick when crossing 100, 200, 300, 400', (await ev('__calls.mile')) === 0, await ev('__calls'));
  await ev('__dp.setScore(495)'); await sleep(450);
  t.check('sound: one tick when crossing 500', (await ev('__calls.mile')) === 1, await ev('__calls'));
  await ev('__dp.setScore(995)'); await sleep(450);
  t.check('sound: animal unlock (1000) plays the unlock fanfare, once', (await ev('__calls.unlock')) === 1, await ev('__calls'));
  // the score must stay visible after crossing a plain hundred (it only blinks on the 500s)
  await sleep(1500);                                   // let the (legit) blink of crossing 1000 end
  await ev('__dp.setScore(1295)'); await sleep(200);
  let shown = 0;
  for (let i = 0; i < 12; i++) { if (await ev(`__dp.textBoxes.some(b => /^\\d{5}$/.test(b.t) && b.t !== String(__dp.best).padStart(5, '0'))`)) shown++; await sleep(40); }
  t.check('score: no blinking after crossing 1300 (only on multiples of 500)', shown === 12, shown);
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({jumps:1999}))`);
  await ev(`window.__calls = { mile: 0, ach: 0, unlock: 0 }; for (const k of Object.keys(__calls)) { const f = __dp.sfx[k]; __dp.sfx[k] = (...a) => { __calls[k]++; return f(...a); }; }`);
  await startRun();                                           // the first jump is the 2000th -> "Resorte"
  t.check('sound: earning "Resorte" plays the achievement sound once and never the tick', (await ev('__calls.ach')) === 1 && (await ev('__calls.mile')) === 0, await ev('__calls'));

  /* ---- an achievement banner must not overlap the game over screen ---- */
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({jumps:199}))`);
  await startRun();                                           // the first jump is the 200th -> "Saltarín" banner
  t.check('banner: achievement banner is up while running', (await ev('__dp.achShow.t')) > 0);
  await chrome.waitFor(`__dp.state === 'over'`, 25000);
  await sleep(250);
  const bannerStillActive = (await ev('__dp.achShow.t')) > 0;
  // the banner lives at y=68..82 (logical px) in light green; the game over title is yellow, so any such green pixel there is the banner
  const green = await ev(`(() => { const c = document.getElementById('game'), k = __dp.K, g = c.getContext('2d');
    const d = g.getImageData(0, 64 * k, c.width, 22 * k).data; let n = 0;
    // the game over screen dims everything by 25% after the banner is drawn, so look for both shades of the green
    const near = (i, r, gr, b) => Math.abs(d[i] - r) < 4 && Math.abs(d[i + 1] - gr) < 4 && Math.abs(d[i + 2] - b) < 4;
    for (let i = 0; i < d.length; i += 4) if (near(i, 155, 229, 100) || near(i, 116, 172, 75)) n++;
    return n; })()`);
  t.check('banner: it is not drawn on top of the game over screen (the "Logros:" line lists it instead)', bannerStillActive && green === 0, { bannerStillActive, green });
  t.check('game over lists the achievement of the run', (await ev('JSON.stringify(__dp.newAch)')).includes('Saltarín'));

  /* ---- zones: desert -> snow -> city every 1500 points, each with its own obstacles ---- */
  await fresh(); await startRun();
  await ev(`setInterval(() => { __dp.P.inv = 1e6; }, 5); window.__seen = {}; setInterval(() => __dp.o.forEach(o => (o.parts || []).forEach(p => { __seen[o.zone + ':' + p.kind] = 1; })), 30)`);
  t.check('zones: a run starts in the desert', (await ev('__dp.biome')) === 'desert');
  await ev('__dp.setScore(3000)'); await sleep(200);
  { const sp = await ev('__dp.speed'); t.check('speed: gradual ramp, at 3000 points still well under a quarter of the way to the max', sp > 6.9 && sp < 7.7, sp); }
  { const at = await ev(`(() => { const mode0 = runMode, c0 = calmPts, out = [speedAt(9000), speedAt(14000), speedAt(60000)]; runMode = 'hard'; out.push(speedAt(7000)); runMode = mode0;
      const s = score; calmPts = 700; update(0); out.push(speed === speedAt(s - 700), speedAt(-5)); calmPts = c0; update(0); return out; })()`);
    t.check('speed: about half way at 9000 points and close to the max only much later; hard mode gets there twice as soon', at[0] > 9 && at[0] < 9.6 && at[1] < 10.6 && at[2] > 12.8 && Math.abs(at[3] - 12.24) < 0.05, at);
    t.check('speed: points from bonus stages do not speed the run up', at[4] && at[5] === 6, at); }
  await ev('__dp.setScore(1495)'); await sleep(500);
  t.check('zones: snow from 1500, with a "Zona: Nieve" notice', (await ev('__dp.biome')) === 'snow' && (await ev('__dp.banner.text')) === 'Zona: Nieve');
  await sleep(9000);   // ~0.7 obstacles/s, some of them birds or movers
  await ev('__dp.setScore(2995)'); await sleep(500);
  t.check('zones: city from 3000', (await ev('__dp.biome')) === 'city', await ev(`[__dp.state, Math.round(__dp.score), __dp.biome, !!__dp.boss, document.hidden]`));
  await sleep(9000);   // ~0.7 obstacles/s, some of them birds or movers
  await ev('__dp.setScore(4495)'); await sleep(500);
  t.check('zones: jungle from 4500, with a "Zona: Selva" notice', (await ev('__dp.biome')) === 'jungle' && (await ev('__dp.banner.text')) === 'Zona: Selva');
  await sleep(9000);   // ~0.7 obstacles/s, some of them birds or movers
  await ev('__dp.setScore(5995)'); await sleep(500);
  t.check('zones: volcano from 6000', (await ev('__dp.biome')) === 'volcano' && (await ev('__dp.banner.text')) === 'Zona: Volcán');
  await sleep(9000);   // ~0.7 obstacles/s, some of them birds or movers
  await ev('__dp.setScore(7495)'); await sleep(500);
  t.check('zones: another zone at 7500 (the next lap starts, shuffled)', (await ev('__dp.biome')) !== 'volcano' && (await ev('__dp.biome')) === (await ev('__dp.BIOMES[__dp.zoneAt(5)].id')), await ev(`[__dp.state, Math.round(__dp.score), __dp.biome, !!__dp.boss, document.hidden]`));
  const seen = Object.keys(await ev('window.__seen'));
  const allowed = { desert: ['cactus'], snow: ['snowman', 'pine'], city: ['cone', 'hydrant'], jungle: ['bush', 'stump'], volcano: ['rock', 'lava'] };
  t.check('zones: every zone spawned its own obstacles', ['snow', 'city', 'jungle', 'volcano'].every((z) => seen.some((k) => k.startsWith(z + ':'))), seen);
  // obstacles already on screen keep scrolling into the next zone; what matters is the zone they were spawned in
  t.check('zones: every obstacle uses the sprites of the zone it was spawned in', seen.every((k) => { const [z, kind] = k.split(':'); return allowed[z].includes(kind); }), seen);

  {
  /* ---- hedgehog: dropping fast it is a ball that smashes what it lands on ---- */
  await fresh(ALL); await startRun('hedge'); await ev(`window.__up = update; update = () => 0; tipsOn = false; missions = [];
    window.__h = (h, list = [], pts = 100) => { reset(); state = 'running'; score = pts; gap = 1e9; items = []; evt = null; obstacles = list; P.h = h; P.vy = 0; jumpHeld = true; }; window.__go = (n) => { for (let i = 0; i < n && state === 'running'; i++) __up(1); };
    window.__ob = (x, more) => ({ type: 'mover', kind: 'tumbleweed', x, dy: -28, base: -28, w: 30, h: 30, extra: 0, phase: 0, zone: 'desert', ...more }); 1`);
  t.check('hedgehog: it is the tenth animal, at 9000 points', await ev(`ANIMALS[9] === animal && animal.id === 'hedge' && animal.unlock === 9000 && best >= 9000`));
  const ball = await ev(`(() => { __h(110, [__ob(PX + 70)]); const d = stats.dodged, s = score, k = stats.smashed || 0; fastFall(); const b = P.ball > 0; let n = 0; while (obstacles.length && state === 'running' && n++ < 40) __up(1); const up = P.vy > 0; __go(3); return [b, state, obstacles.length, combo, stats.dodged - d, stats.smashed - k, up, score - s > 30 && score - s < 60, popups.some((p) => p.text === 'Aplastado! +30')].join(); })()`);
  t.check('hedgehog: dropping fast it smashes the obstacle (+30, counts as dodged) and bounces', ball === 'true,running,0,1,1,1,true,true,true', ball);
  t.check('hedgehog: falling without the ball, it hits as anyone', await ev(`(() => { __h(60, [__ob(PX + 80)]); __go(40); return state === 'over'; })()`));
  t.check('hedgehog: the other animals do not smash anything', await ev(`(() => { const a = animal; animal = ANIMALS[0]; __h(110, [__ob(PX + 70)]); fastFall(); const b = P.ball; __go(40); const r = state === 'over' && !b; animal = a; return r; })()`));
  t.check('hedgehog: birds and cacti too', await ev(`[{ type: 'bird', x: PX + 60, dy: -34, w: 42, h: 27, f: 0 }, { type: 'cactus', x: PX + 60, dy: -46, w: 34, h: 48, parts: [], zone: 'desert' }].every((o) => { __h(110, [o]); fastFall(); __go(20); return state === 'running' && obstacles.length === 0 && combo === 1; })`));
  t.check('hedgehog: but not a pit or a tremor', await ev(`[{ type: 'pit', x: PX - 20, dy: 0, w: 110, h: 0, zone: 'desert' }, { type: 'shot', kind: 'quake', x: PX + 50, dy: -22, w: 48, h: 24, v: 6, zone: 'jungle' }].every((o) => { __h(50, [o]); fastFall(); __go(20); return state === 'over'; })`));
  t.check('hedgehog: after a smash it can drop on the next one', await ev(`(() => { __h(110, [__ob(PX + 70), __ob(PX + 170)]); fastFall(); let n = 0; while (obstacles.length > 1 && n++ < 40) __up(1); __go(10); fastFall(); __go(14); return state === 'running' && obstacles.length === 0 && combo === 2; })()`));
  t.check('hedgehog: with a combo, the smash is multiplied', await ev(`(() => { __h(110, [__ob(PX + 70)]); combo = 12; const s = score; fastFall(); __go(14); return popups.some((p) => p.text === 'Aplastado! +60') && score - s > 60; })()`));
  t.check('hedgehog: it still rolls for a moment on the ground, and then it is over', await ev(`(() => { const hit = (after) => { __h(20); fastFall(); while (P.h > 0) __up(1); __go(after); obstacles = [__ob(PX + 20)]; __go(2); return state; }; return hit(2) === 'running' && hit(12) === 'over'; })()`));
  const rest = await ev(`(() => { __h(60); fastFall(); __go(20); const tired = P.tired > 50 && P.ball <= 0; P.h = 60; P.vy = 0; fastFall(); const no = !(P.ball > 0) && P.vy <= -10; __go(BALL_REST + 5); P.h = 60; P.vy = 0; fastFall(); return [tired, no, P.ball > 0].join(); })()`);
  t.check('hedgehog: if it smashed nothing it has to rest before the next ball (it still drops fast)', rest === 'true,true,true', rest);
  t.check('hedgehog: a new run starts without ball or rest', await ev(`(() => { __h(60); fastFall(); reset(); return P.ball === 0 && P.tired === 0 && !P.fast; })()`));
  t.check('hedgehog: it is drawn as a ball, with its colour, hat or not', await ev(`(() => { skinSel.hedge = 'gold'; hatSel.hedge = 'cap'; const lk = lookOf(animal), ok = lk.ball.length === 2 && lk.ball[0] !== animal.ball[0]; __h(60); fastFall(); draw(); skinSel.hedge = 'base'; hatSel.hedge = 'none'; return ok; })()`));
  t.check('hedgehog: 50 smashed earn "Bola de pinchos"', await ev(`(() => { stats.smashed = 49; delete ach.smash50; __h(110, [__ob(PX + 70)]); fastFall(); __go(14); return !!ach.smash50; })()`));

  /* ---- kangaroo: each jump right on landing goes higher ---- */
  await fresh(ALL); await startRun('roo'); await ev(`window.__up = update; update = () => 0; tipsOn = false; missions = [];
    window.__as = (id, list = [], pts = 100) => { animal = ANIMALS.find((a) => a.id === id); reset(); state = 'running'; score = pts; gap = 1e9; items = []; evt = null; obstacles = list; jumpHeld = true; }; window.__go = (n) => { for (let i = 0; i < n && state === 'running'; i++) __up(1); };
    window.__top = () => { let m = 0; while (P.h > 0 || P.vy > 0) { __up(1); m = Math.max(m, P.h); } return Math.round(m); };
    window.__ob = (x, more) => ({ type: 'mover', kind: 'tumbleweed', x, dy: -28, base: -28, w: 30, h: 30, extra: 0, phase: 0, zone: 'desert', ...more }); 1`);
  t.check('new animals: kangaroo, rhino and raccoon, at 10000, 11000 and 12000 points', (await ev(`ANIMALS.slice(10).map((a) => a.id + a.unlock).join()`)) === 'roo10000,rhino11000,coon12000');
  const tops = await ev(`(() => { __as('roo'); const n0 = stats.hops || 0, r = []; for (let i = 0; i < 4; i++) { jump(); r.push(__top()); __go(3); } r.push((stats.hops || 0) - n0); __go(20); r.push(P.hops); jump(); r.push(__top()); return r; })()`);
  t.check('kangaroo: jumping right after landing goes higher, up to the third', tops[0] < tops[1] - 15 && tops[1] < tops[2] - 15 && tops[2] === tops[3] && tops[4] === 2, tops);
  t.check('kangaroo: late, it starts again from the bottom', tops[5] === 0 && tops[6] === tops[0], tops);
  t.check('kangaroo: asking for it just before landing counts too', await ev(`(() => { __as('roo'); jump(); while (!(P.vy < 0 && P.h < 50)) __up(1); jump(); let n = 0; while (P.hops === 0 && n++ < 20) __up(1); return P.hops === 1 && P.vy > 0; })()`));
  t.check('kangaroo: at full height each bounce gives 20 points, times the combo', await ev(`(() => { __as('roo'); combo = 12; const at = []; for (let i = 0; i < 3; i++) { const s = score; jump(); at.push(score - s); __top(); } return at.join(); })()`) === '0,0,40');
  t.check('kangaroo: the others always jump the same', await ev(`(() => { __as('dino'); jump(); const a = __top(); jump(); return __top() === a && P.hops === 0; })()`));
  t.check('kangaroo: a new run starts from the bottom', await ev(`(() => { __as('roo'); jump(); __top(); jump(); reset(); return P.hops === 0 && P.land === 0; })()`));

  /* ---- rhino: knocks down the first ground obstacle it runs into ---- */
  const ram = await ev(`(() => { __as('rhino', [__ob(PX + 60)]); combo = 4; const n0 = stats.rams || 0, d = stats.dodged; __go(12); return [state, obstacles.length, combo, stats.dodged - d, (stats.rams || 0) - n0, P.ramCd > RAM_CD - 15, popups.some((p) => p.text === 'Embestida!')].join(); })()`);
  t.check('rhino: it knocks it down, keeping the combo (not a dodge)', ram === 'running,0,4,0,1,true,true', ram);
  t.check('rhino: what it touches right after goes down too', await ev(`(() => { __as('rhino', [__ob(PX + 60), __ob(PX + 90)]); __go(20); return state === 'running' && obstacles.length === 0; })()`));
  t.check('rhino: while it recharges, a hit is a hit; and then it can charge again', await ev(`(() => { __as('rhino'); P.ramCd = 100; obstacles = [__ob(PX + 60)]; __go(12); const a = state; __as('rhino'); P.ramCd = 5; __go(6); obstacles = [__ob(PX + 60)]; __go(12); return a + state; })()`) === 'overrunning');
  t.check('rhino: not birds, pits, tremors nor high shots', await ev(`[{ type: 'bird', x: PX + 60, dy: -34, w: 42, h: 27, f: 0 }, { type: 'pit', x: PX - 20, dy: 0, w: 110, h: 0, zone: 'desert' }, { type: 'shot', kind: 'quake', x: PX + 50, dy: -22, w: 48, h: 24, v: 6, zone: 'jungle' }].every((o) => { __as('rhino', [o]); __go(14); return state === 'over'; }) && (__as('rhino'), !rams({ type: 'shot', kind: 'sign' }) && rams({ type: 'shot', kind: 'car' }))`));
  t.check('rhino: a shield is not spent on what it knocks down', await ev(`(() => { __as('rhino', [__ob(PX + 60)]); P.shield = 1; __go(12); return P.shield === 1 && P.ramCd > 0; })()`));
  t.check('rhino: the others cannot', await ev(`(() => { __as('dino', [__ob(PX + 60)]); __go(12); return state === 'over'; })()`));
  const bar = async () => { await ev(`banner.t = 0; popups = []; draw()`); return orangeAbove(); };
  await ev(`__as('rhino')`); const ready = await bar(); await ev(`P.ramCd = RAM_CD / 2`); const charging = await bar();
  t.check('rhino: the bar above is orange when ready', ready > 0 && charging === 0, [ready, charging]);

  /* ---- raccoon: pulls in coins, one in five counts twice ---- */
  t.check('raccoon: nearby coins come to it, and only to it', await ev(`['coon', 'dino'].map((id) => { __as(id); items = [{ kind: 'coin', x: PX + 100, dy: -110, w: 14, h: 14 }]; __go(30); return coinsRun; }).join()`) === '1,0');
  const loot = await ev(`(() => { __as('coon'); const n0 = stats.loot || 0, r = []; for (let i = 0; i < 10; i++) { const c = coinsRun; collect({ kind: 'coin' }); r.push(coinsRun - c); } r.push((stats.loot || 0) - n0); reset(); r.push(P.loot); return r.join(''); })()`);
  t.check('raccoon: one coin in five counts twice', loot === '111121111220', loot);
  t.check('raccoon: a gold one too, and the others never', await ev(`(() => { __as('coon'); P.loot = 4; collect({ kind: 'coin', v: 2 }); const a = coinsRun; __as('dino'); P.loot = 4; collect({ kind: 'coin' }); return a + ',' + coinsRun; })()`) === '4,1');
  t.check('raccoon: it is not offered the magnet perk (it has it already)', await ev(`(() => { __as('coon'); const a = perkPool().includes('magnet'); __as('dino'); return !a && perkPool().includes('magnet'); })()`));
  t.check('new animals: their achievements', await ev(`(() => { ['hops50', 'rams30', 'loot50'].forEach((k) => delete ach[k]); stats.hops = 49; stats.rams = 29; stats.loot = 49; checkAch(true); const none = !ach.hops50 && !ach.rams30 && !ach.loot50; __as('roo'); for (let i = 0; i < 3; i++) { jump(); __top(); } __as('rhino', [__ob(PX + 60)]); __go(12); __as('coon'); P.loot = 4; collect({ kind: 'coin' }); return none && !!ach.hops50 && !!ach.rams30 && !!ach.loot50; })()`));
  t.check('new animals: drawn with every hat and gear', await ev(`['roo', 'rhino', 'coon'].every((id) => { const a = ANIMALS.find((x) => x.id === id); return HATS.every((h) => GEAR.every((g) => dressedLooks(a, 'gold', h.id, g.id).frames.length === 2)); })`));

  /* ---- the menu on phones: the animals slide sideways ---- */
  for (const [w, h] of [[568, 320], [740, 360], [844, 390]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true }); await fresh(ALL + `;localStorage.setItem('dp-animal', 'hedge')`); await sleep(150);
    const fit = await ev(`(() => { const p = document.getElementById('picker').getBoundingClientRect(), b = [...document.querySelectorAll('.pick')].map((x) => x.getBoundingClientRect()), on = document.querySelector('.pick.on').getBoundingClientRect(), play = document.getElementById('play').getBoundingClientRect(); return [document.documentElement.scrollWidth <= innerWidth, new Set(b.map((r) => Math.round(r.top))).size === 1, on.left >= p.left - 1 && on.right <= p.right + 1, play.bottom < innerHeight].join(); })()`);
    await ev(`document.getElementById('rank-btn').click()`); await sleep(150); await ev(`loadRank('coon')`); await sleep(150);
    const tabs = await ev(`(() => { const p = document.getElementById('rank-tabs').getBoundingClientRect(), b = [...document.querySelectorAll('#rank-tabs .tab')].map((x) => x.getBoundingClientRect()), on = document.querySelector('#rank-tabs .on').getBoundingClientRect(); return [b.length === ANIMALS.length + 1, new Set(b.map((r) => Math.round(r.top))).size === 1, on.left >= p.left - 1 && on.right <= p.right + 1, document.documentElement.scrollWidth <= innerWidth, document.getElementById('rank-body').clientHeight > 60].join(); })()`);
    t.check(`ranking ${w}x${h}: one row of tabs, the chosen one in view, and room for the list`, tabs === 'true,true,true,true,true', tabs); await click('rank-close');
    t.check(`menu ${w}x${h}: one row of animals, the chosen one in view and nothing sticks out`, fit === 'true,true,true,true', fit);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  }

  /* ---- iPhone in landscape with a notch: no canvas text may go under it ---- */
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 3, mobile: true });
  await chrome.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47, top: 0, bottom: 21 } });
  await fresh(ALL);
  const ins = await ev('__dp.insets');
  t.check('notch: the game reads both safe-area insets', ins[0] > 0 && ins[1] > 0, ins);
  const spill = [];
  for (const a of await ev('__dp.ANIMALS.map(a => a.id)')) {
    await ev(`document.querySelector('[data-id=${a}]').click()`); await click('play'); await sleep(250);
    const bad = await ev(`(() => { const [l, r] = __dp.insets; return __dp.textBoxes.filter(b => b.x < l || b.x + b.w > __dp.W - r).map(b => b.t); })()`);
    if (bad.length) spill.push(a + ': ' + bad.join(' | '));
    await click('pause-btn'); await click('home'); await sleep(150);
  }
  t.check('notch: every animal\'s start screen text fits between the notches (long ones wrap)', spill.length === 0, spill);
  await ev(`document.querySelector('[data-id=frog]').click()`); await click('play'); await sleep(250);
  t.check('notch: the frog ability text is wrapped onto two lines', (await ev(`__dp.textBoxes.filter(b => /ESPERA|SUPERSALTO|SALTA|SUELO/i.test(b.t)).length`)) === 2, await ev('__dp.textBoxes.map(b => b.t)'));
  await click('pause-btn'); await click('home'); await sleep(150);
  await chrome.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 0, right: 0, top: 0, bottom: 0 } });
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });

  /* ---- volume + pause menu ---- */
  await fresh();
  const volLabel = () => ev(`document.querySelector('#vol span').textContent`);
  t.check('volume: starts at 100%', (await volLabel()) === 'Volumen 100%');
  await click('vol'); await sleep(150);
  t.check('volume: one click goes to 25% and the master gain follows (squared taper)', (await volLabel()) === 'Volumen 25%' && Math.abs((await ev('__dp.master.gain.value')) - 0.0625) < 0.01, await ev('__dp.master && __dp.master.gain.value'));
  await click('vol'); await sleep(150);
  t.check('volume: 50% -> gain 0.25', (await volLabel()) === 'Volumen 50%' && Math.abs((await ev('__dp.master.gain.value')) - 0.25) < 0.02);
  await click('vol'); await click('vol'); await sleep(150);
  t.check('volume: wraps back to 100% -> gain 1', (await volLabel()) === 'Volumen 100%' && Math.abs((await ev('__dp.master.gain.value')) - 1) < 0.02);
  await click('vol'); await sleep(100);
  await chrome.goto(base + '/manifest.json', 300); await chrome.goto(url, 1400);
  t.check('volume: the level is remembered after a reload', (await volLabel()) === 'Volumen 25%' && (await ev(`localStorage.getItem('dp-vol')`)) === '0.25');
  await click('play'); await sleep(300); await tap(); await sleep(300);
  await click('pause-btn'); await sleep(150);
  t.check('pause menu has its own volume button that stays in sync', (await ev(`document.querySelector('#vol2 span').textContent`)) === 'Volumen 25%');
  await click('vol2'); await sleep(100);
  t.check('changing volume from the pause menu updates the gain', (await ev(`document.querySelector('#vol2 span').textContent`)) === 'Volumen 50%' && Math.abs((await ev('__dp.master.gain.value')) - 0.25) < 0.02);
  await click('ach-btn2'); await sleep(200);
  t.check('pause menu: Logros opens the achievements screen over the pause', !(await hidden('ach')) && !(await hidden('pause')));
  await esc(); await sleep(150);
  t.check('closing Logros returns to the pause menu (game still paused)', (await hidden('ach')) && !(await hidden('pause')));
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 340, deviceScaleFactor: 2, mobile: true });
  await sleep(500);
  const pauseFits = await ev(`(() => { const h = innerHeight, b = [...document.querySelectorAll('#pause button')].filter(x => x.offsetParent); const r = b.map(x => x.getBoundingClientRect()); return { buttons: b.length, top: Math.min(...r.map(x => x.top)), bottom: Math.max(...r.map(x => x.bottom)), h }; })()`);
  t.check('pause menu (all buttons) fits a 844x340 landscape phone', pauseFits.top >= 0 && pauseFits.bottom <= pauseFits.h, pauseFits);
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });

  /* ---- ranking end to end (real API + mock Redis) ---- */
  await fresh(); await startRun();
  t.check('nickname prompt opens after the first real run', await chrome.waitFor(`!document.getElementById('rank').hidden`, 25000));
  await ev(`document.getElementById('nick-input').focus()`);
  await chrome.send('Input.insertText', { text: 'ana lópez' });
  await sleep(150);
  t.check('nickname is forced to capitals while typing', (await ev(`document.getElementById('nick-input').value`)) === 'ANA LÓPEZ');
  await click('nick-save');
  t.check('score is saved with the nickname', await chrome.waitFor(`/Guardado/.test(document.getElementById('rank-msg').textContent)`, 8000));
  await chrome.waitFor(`document.querySelectorAll('#rank-body .lb tr').length > 0`, 8000);
  t.check('ranking opens on "Semana" and lists the player in capitals', (await ev(`document.querySelector('#rank-period .tab.on').dataset.period`)) === 'week' && /ANA LÓPEZ/.test(await ev(`document.getElementById('rank-body').textContent`)));
  t.check('row shows the animal icon and the weekly reset countdown', (await ev(`document.querySelectorAll('#rank-body .lb td.ico canvas').length`)) === 1 && /Se reinicia en/.test(await ev(`document.getElementById('rank-body').textContent`)));
  await ev(`document.querySelector('[data-period=all]').click()`); await sleep(700);
  t.check('"Histórico" lists the player too (no countdown)', /ANA LÓPEZ/.test(await ev(`document.getElementById('rank-body').textContent`)) && !/Se reinicia/.test(await ev(`document.getElementById('rank-body').textContent`)));
  await ev(`document.querySelector('[data-board=dino]').click()`); await sleep(700);
  { // another player's score made with gear: marked with the gear icon, a * and a legend
    const tk = (await (await fetch(`${base}/api/start`)).json()).t;
    await fetch(`${base}/api/score`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pid: 'f'.repeat(32), nick: 'BOTAS', animal: 'dino', gear: 'boots', score: 30, t: tk }) });
    await ev(`document.querySelector('[data-board=all]').click()`); await sleep(700);
    t.check('ranking: a score made with gear shows its icon, a * and the legend', (await ev(`document.querySelectorAll('#rank-body tr.boosted td.ico canvas.gear').length`)) === 1
      && /30 \*/.test(await ev(`document.querySelector('#rank-body tr.boosted').textContent`)) && /Con accesorio potenciador/.test(await ev(`document.getElementById('rank-body').textContent`)));
    await ev(`document.querySelector('[data-board=dino]').click()`); await sleep(700);
    t.check('ranking: the mark shows on the animal board too', (await ev(`document.querySelectorAll('#rank-body tr.boosted').length`)) === 1);
    await fetch(`${base}/api/delete`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pid: 'f'.repeat(32) }) });
  }
  t.check('dino tab lists the player', /ANA LÓPEZ/.test(await ev(`document.getElementById('rank-body').textContent`)));
  await ev(`document.querySelector('[data-board=cat]').click()`); await sleep(700);
  t.check('cat tab is empty', /Aún no hay/.test(await ev(`document.getElementById('rank-body').textContent`)));
  t.check('#1 weekly and top 3 earn "Campeón semanal" and "Podio"', (await ev(`!!__dp.ach.weekwin`)) && (await ev(`!!__dp.ach.podium`)));
  const api = await (await fetch(`${base}/api/ranking?board=all&period=week`)).json();
  t.check('API confirms the weekly entry', api.rows.length === 1 && api.rows[0].n === 'ANA LÓPEZ' && api.rows[0].a === 'dino', api.rows);
  await click('rank-del');
  t.check('delete asks for confirmation first', /Seguro/.test(await ev(`document.querySelector('#rank-del span').textContent`)));
  await click('rank-del');
  t.check('second click deletes the player data', await chrome.waitFor(`/borrado/.test(document.getElementById('rank-msg').textContent)`, 8000));
  await sleep(500);
  t.check('ranking is empty again, local nickname cleared', /Aún no hay|Esta semana aún no hay/.test(await ev(`document.getElementById('rank-body').textContent`)) && (await ev(`localStorage.getItem('dp-nick')`)) === '');
  const gone = await (await fetch(`${base}/api/ranking?board=all&period=week`)).json();
  t.check('API confirms the data is gone', gone.rows.length === 0 && gone.total === 0);

  /* ---- feel: jump buffer, fast fall, near misses, screen shake ---- */
  await fresh(); await startRun('dino'); await noObstacles(); await grounded();
  await ev(`__dp.setJump(false); __dp.press()`);
  await chrome.waitFor(`__dp.P.vy < 0 && __dp.P.h > 0 && __dp.P.h < 30`, 3000, 3);
  await ev(`__dp.press()`);                                  // a moment before landing
  const hBuf = await maxHeight(`void 0`, 700);
  t.check('feel: a jump pressed just before landing still happens (buffer)', hBuf > 50, hBuf);
  await grounded();
  await ev(`__dp.setJump(true); __dp.press()`); await sleep(200);
  const tFall = await ev(`(() => { __dp.fastFall(); return performance.now(); })()`);
  await chrome.waitFor(`__dp.P.h === 0`, 3000, 3); await ev(`__dp.setJump(false)`);
  const fallMs = (await ev(`performance.now()`)) - tFall;
  t.check('feel: fast fall (down / swipe down) drops quickly', fallMs < 350, fallMs);
  await grounded();
  await ev(`clearInterval(window.__clr); __dp.o.length = 0`);
  await ev(`__dp.o.push({ type: 'bird', x: 300, dy: -70, w: 42, h: 27 })`);   // just above the head: no hit, but close
  await chrome.waitFor(`__dp.popups.length > 0`, 4000);
  t.check('feel: passing very close to an obstacle gives a "Cerca! +20" bonus', (await ev(`__dp.state`)) === 'running' && /Cerca! \+20/.test(await ev(`__dp.popups[0].text`)) && (await ev(`__dp.stats.close`)) === 1);
  await ev(`__dp.P.shield = 1; __dp.o.length = 0; __dp.o.push({ type: 'cactus', x: 70, dy: -37, w: 30, h: 39, parts: [{ k: 3, dx: 0, kind: 'cactus' }] })`); await sleep(100);
  t.check('feel: breaking a shield shakes the screen (and the run goes on)', (await ev(`__dp.shakeT`)) > 0 && (await ev(`__dp.state`)) === 'running' && (await ev(`__dp.P.shield`)) === 0, [await ev(`__dp.shakeT`), await ev(`__dp.state`)]);
  await ev(`__dp.o.length = 0`);

  /* ---- rhythm: obstacle patterns, combos, risky coins ---- */
  await fresh(); await startRun('dino'); await noObstacles(); await grounded();
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.setScore(1000); __dp.pattern('sandwich')`);
  const seq = await ev(`(() => { const out = []; for (let i = 0; i < 3; i++) { __dp.o.length = 0; __dp.spawn(); const o = __dp.o[__dp.o.length - 1]; out.push(o.type === 'bird' ? 'bird' + o.dy : o.type); } return out; })()`);
  const breather = await ev(`__dp.gap`), normal = await ev(`__dp.speed * 30 + 120 + 260`);
  t.check('rhythm: a pattern spawns its steps in order (cactus, low bird, cactus)', seq.join() === 'cactus,bird-34,cactus', seq);
  t.check('rhythm: a pattern ends with a long breather', breather > normal, [breather, normal]);
  const pats = await ev(`(() => { let n = 0; for (let i = 0; i < 400; i++) { __dp.o.length = 0; __dp.spawn(); if (__dp.gap > __dp.speed * 30 + 400) n++; } __dp.o.length = 0; return n; })()`);
  t.check('rhythm: patterns show up on their own after 600 points', pats > 5, pats);
  await ev(`__dp.o.length = 0; __dp.P.inv = 0; for (let i = 0; i < 10; i++) __dp.o.push({ type: 'bird', x: 2 - i, dy: -100, w: 42, h: 27 })`);   // ten already behind the player
  await sleep(200);
  t.check('rhythm: 10 dodges in a row give a x2 combo', (await ev(`__dp.combo`)) >= 10 && (await ev(`__dp.comboMult()`)) === 2 && (await ev(`__dp.popups.some(p => p.text === 'Combo x2!')`)));
  await ev(`window.__clr2 = setInterval(() => { __dp.items.length = 0; if (!__dp.o.some(o => o.type === 'cactus' && o.x === 70)) __dp.o.length = 0; }, 3)`);   // nothing else scores meanwhile
  const sc0 = await ev(`__dp.score`); await sleep(1000); const sc1 = await ev(`__dp.score`);
  await ev(`__dp.P.shield = 1; __dp.o.length = 0; __dp.o.push({ type: 'cactus', x: 70, dy: -37, w: 30, h: 39, parts: [{ k: 3, dx: 0, kind: 'cactus' }] })`); await sleep(100);
  t.check('rhythm: a hit breaks the combo', (await ev(`__dp.combo`)) === 0 && (await ev(`__dp.state`)) === 'running');
  await ev(`__dp.o.length = 0`); await sleep(1700);
  const sc2 = await ev(`__dp.score`); await sleep(1000); const sc3 = await ev(`__dp.score`);
  await ev(`clearInterval(window.__clr2)`);
  t.check('rhythm: with x2 the score grows about twice as fast', (sc1 - sc0) / (sc3 - sc2) > 1.6, [sc1 - sc0, sc3 - sc2]);
  const risky = await ev(`(() => { const r = { low: 0, high: 0 }; for (let i = 0; i < 800; i++) { for (const [k, dy] of [['low', -34], ['high', -100]]) { __dp.items.length = 0; __dp.addItems({ type: 'bird', x: 300, dy, w: 42, h: 27 }); if (__dp.items.some(it => it.v === 2 && it.dy < dy)) r[k]++; } } __dp.items.length = 0; return r; })()`);
  t.check('rhythm: gold coins (worth 2) sit right above low birds, never by high ones', risky.low > 60 && risky.high === 0, risky);
  const c0r = await ev(`__dp.coinsRun`);
  await ev(`__dp.items.push({ kind: 'coin', v: 2, x: 60, dy: -30, w: 18, h: 18 })`); await sleep(300);
  t.check('rhythm: a gold coin counts as 2', (await ev(`__dp.coinsRun`)) === c0r + 2);

  /* ---- goals: mini-missions and zone bosses ---- */
  await fresh(); await startRun('dino'); await noObstacles(); await grounded();
  const ms = await ev(`__dp.missions.map(x => x.m.id)`);
  t.check('missions: three different missions per run', ms.length === 3 && new Set(ms).size === 3, ms);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(200);
  t.check('missions: the pause menu lists them with their progress', (await ev(`document.querySelectorAll('#missions li').length`)) === 3 && !(await hidden('missions')) && /\/ /.test(await ev(`document.getElementById('missions').textContent`)));
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(200);
  await ev(`__dp.setMissions(['zone', 'coins', 'birds'])`);
  const bonus0 = await ev(`__dp.stats.bonus`);
  await ev(`__dp.setScore(1260)`); await sleep(400);
  t.check('boss: the last 250 points of a zone bring its boss, announced', (await ev(`__dp.boss && __dp.boss.zone`)) === 'desert' && /Tormenta de arena/.test(await ev(`__dp.banner.text`)));
  const bossSpawn = await ev(`(() => { const out = new Set(); for (let i = 0; i < 20; i++) { __dp.o.length = 0; __dp.spawn(); out.add(__dp.o[0] && __dp.o[0].type); } __dp.o.length = 0; return [...out]; })()`);
  t.check('boss: the wave is made of the zone\'s moving obstacle', bossSpawn.includes('mover') && !bossSpawn.includes('bird'), bossSpawn);
  await ev(`__dp.setScore(1499)`); await sleep(400);
  t.check('boss: reaching the next zone beats it (+100, counted)', !(await ev(`__dp.boss`)) && (await ev(`__dp.stats.bosses`)) === 1 && (await ev(`__dp.popups.some(p => p.text === 'Superado! +100')`)));
  t.check('missions: "reach the second zone" done, its coins paid', (await ev(`__dp.missions[0].done`)) && (await ev(`__dp.stats.bonus`)) === bonus0 + 20 && (await ev(`__dp.stats.missions`)) === 1);
  await ev(`__dp.setScore(1600)`); await sleep(300);
  t.check('boss: only one per zone', !(await ev(`__dp.boss`)));

  /* ---- landscapes: painted on strips that slide ---- */
  await fresh(); await startRun('dino'); await noObstacles(); await grounded();
  t.check('landscape: every zone has its own', (await ev(`BIOMES.every((b) => SCENES[b.id] && SCENES[b.id].back && SCENES[b.id].soil)`)) && (await ev(`!!SCENES.graveyard && !!SCENES.northpole`)));
  await ev(`__dp.setScore(100)`); await sleep(1500);
  const paints = await ev(`(async () => { __dp.setScore(120); const p = stripPaints, x = worldX; await new Promise((r) => setTimeout(r, 1500)); return [stripPaints - p, worldX - x]; })()`);
  t.check('landscape: layers slide instead of being painted again every frame', paints[1] > 200 && paints[0] <= 12, paints);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(150);
  // for each zone: slide the strips, then force a repaint at the same spot: not one pixel may change (no jumps while running)
  const seams = await ev(`(() => { clouds.forEach((c) => { c.y = -200; }); night = 0; biomeT = 1; shakeT = 0; const out = [];
    const shot = () => { drawBackground(); return ctx.getImageData(0, 0, canvas.width, canvas.height).data; };
    BIOMES.forEach((b, i) => { biome = biomePrev = i; worldX = 5000; drawBackground(); worldX = 5230; const a = shot(); Object.values(strips).forEach((s) => { s.key = ''; }); const c = shot();
      let n = 0; for (let k = 0; k < a.length; k += 4) if (a[k] !== c[k] || a[k + 1] !== c[k + 1] || a[k + 2] !== c[k + 2]) n++; out.push(b.id + ':' + n); }); return out; })()`);
  t.check('landscape: repainting a strip changes nothing on screen (no jumps)', seams.length === 5 && seams.every((s) => s.endsWith(':0')), seams);
  const extra = await ev(`BIOMES.map((b, i) => { biome = biomePrev = i; const full = SCENES[b.id];
    const count = (scene) => { SCENES[b.id] = scene; Object.values(strips).forEach((s) => { s.key = ''; }); drawBackground();
      const d = ctx.getImageData(0, (GROUND - 130) * K, canvas.width, 130 * K).data, s = new Set(); for (let k = 0; k < d.length; k += 4) s.add(d[k] << 16 | d[k + 1] << 8 | d[k + 2]); return s.size; };
    const bare = count({ back: [0.06, () => {}], soil() {} }), rich = count(full); return rich - bare; })`);   // tones added by the landscape over plain hills
  t.check('landscape: adds detail behind the action in every zone', extra.length === 5 && extra.every((n) => n >= 4), extra);
  t.check('landscape: city windows light up at night (street lamps aside)', await ev(`(() => { biome = biomePrev = 2; SCENES.city.posts = null; const lit = () => { drawBackground(); const d = ctx.getImageData(0, (GROUND - 90) * K, canvas.width, 80 * K).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] === 255 && d[k + 1] === 216 && d[k + 2] === 106) n++; return n; }; night = 0; const day = lit(); night = 1; return day === 0 && lit() > 200; })()`));

  /* ---- laps: past the last zone everything starts again with weather ---- */
  await fresh(); await startRun('dino'); await noObstacles(); await grounded();
  t.check('laps: the first one is calm', (await ev(`__dp.lap`)) === 0 && (await ev(`__dp.gust()`)) === 0 && (await ev(`__dp.LAP_LEN`)) === 7500);
  t.check('laps: wind, fog, storm, then in pairs, and it repeats', (await ev(`[1, 2, 3, 4, 5, 6].map((l) => __dp.lapTwists(l).join('+')).join()`)) === 'wind,fog,storm,wind+storm,wind+fog,wind');
  t.check('laps: prizes grow up to 150 coins', (await ev(`[1, 2, 5, 9].map(__dp.lapPrize).join()`)) === '50,75,150,150');
  const jumpPeak = async (flap) => { await grounded(); await ev(`__dp.setFlap(${flap})`); return maxHeight(`__dp.setJump(true); __dp.press()`, 1100); };
  await ev(`__dp.setScore(100)`); const calm = await jumpPeak(20); await ev(`__dp.setJump(false)`);
  await ev(`__dp.setMissions([]); window.__b0 = __dp.stats.bonus; __dp.setScore(7499)`); await chrome.waitFor(`__dp.lap === 1`, 4000);
  t.check('laps: lap 2 is announced with its weather and pays 50 coins', (await ev(`__dp.banner.text`)) === 'Vuelta 2: Viento! +50' && (await ev(`__dp.stats.bonus - window.__b0`)) === 50 && (await ev(`__dp.look`)) === 1, await ev(`[__dp.banner.text, __dp.stats.bonus - window.__b0]`));
  t.check('laps: counted, with its achievement', (await ev(`__dp.stats.laps`)) === 1 && (await ev(`__dp.stats.bestLap`)) === 2 && !!(await ev(`__dp.ach.lap`)));
  const windy = await jumpPeak(20); await ev(`__dp.setJump(false)`); const lull = await jumpPeak(230); await ev(`__dp.setJump(false)`);
  t.check('laps: jumps float in a gust (a bit higher), not between gusts', windy > calm * 1.06 && windy < calm * 1.2 && Math.abs(lull - calm) < calm * 0.05, [calm, windy, lull]);
  await ev(`__dp.setScore(8600)`); await sleep(300);
  t.check('laps: from the second one, bosses start 350 points before the end', (await ev(`!!__dp.boss`)) === false);
  await ev(`__dp.setScore(8660)`); await sleep(300);
  const boss2 = await ev(`(() => { const out = new Set(); for (let i = 0; i < 80; i++) { __dp.o.length = 0; __dp.spawn(); out.add(__dp.o[0] && __dp.o[0].type); } __dp.o.length = 0; return [!!__dp.boss, ...out]; })()`);
  t.check('laps: ...and mix birds into the wave', boss2[0] === true && boss2.includes('mover') && boss2.includes('bird'), boss2);
  await ev(`__dp.setScore(8999)`); await sleep(400);
  t.check('laps: beating them gives +200', await ev(`__dp.popups.some(p => p.text === 'Superado! +200')`));
  // fog: a dark obstacle at the far edge is much paler than in a clear lap, and one close to the player is not
  const contrast = () => ev(`(() => { const c = document.getElementById('game'), g = c.getContext('2d'), k = __dp.K, at = (x) => { const d = g.getImageData(Math.round(x * k), Math.round((__dp.GROUND - 4) * k), 1, 1).data; return d[0] + d[1] + d[2]; }; return [at(__dp.W * 0.3), at(__dp.W - 6)]; })()`);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`);   // paused: the same frame, only the lap changes
  const clear = await contrast(); await ev(`__dp.setLap(2)`); await sleep(150); const foggy = await contrast();
  t.check('laps: fog hides the far side only', foggy[1] - clear[1] > 60 && Math.abs(foggy[0] - clear[0]) < 5, [clear, foggy]);
  await ev(`__dp.setLap(3)`); await sleep(150); const stormy = await contrast();
  t.check('laps: the storm darkens the stage', stormy[0] < clear[0] - 40, [clear, stormy]);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(100);
  const moverShare = (l) => ev(`(() => { __dp.setLap(${l}); __dp.setScore(${l} * 7500 + 300); let m = 0; for (let i = 0; i < 1500; i++) { __dp.o.length = 0; __dp.spawn(); if (__dp.o[0] && __dp.o[0].type === 'mover') m++; } __dp.o.length = 0; return m / 1500; })()`);
  const mv1 = await moverShare(1), mv3 = await moverShare(3);
  t.check('laps: the storm brings more moving obstacles', mv3 > mv1 * 1.3, [mv1, mv3]);
  await click('pause-btn'); await click('home'); await click('ach-btn'); await ev(`document.querySelector('[data-atab=stats]').click()`); await sleep(150);
  t.check('laps: the statistics show the highest lap', /Vuelta más alta\s*2/.test(await ev(`document.getElementById('ach-body').textContent`)));
  await click('ach-close'); await startRun();
  t.check('laps: a new run starts calm again', (await ev(`__dp.lap`)) === 0);

  /* ---- laps: shuffled zones, their light, and the new obstacles ---- */
  {
  await fresh(`localStorage.setItem('dp-best', '40000'); localStorage.setItem('dp-pace', '1'); localStorage.setItem('dp-mode', 'zen')`);
  const starts = []; for (let i = 0; i < 11; i++) { starts.push((await ev(`document.querySelector('#zone span').textContent`)).replace('Empezar: ', '')); await click('zone'); }
  t.check('zen: it can also start at any lap already reached', starts.join() === 'Desierto,Nieve,Ciudad,Selva,Volcán,Vuelta 2,Vuelta 3,Vuelta 4,Vuelta 5,Vuelta 6,Desierto', starts);
  for (let i = 0; i < 5; i++) await click('zone');            // -> Vuelta 3
  await startRun('dino'); await noObstacles(); await grounded();
  t.check('zen: lap 3 starts with its fog, light and zone', (await ev(`__dp.lap`)) === 2 && (await ev(`__dp.look`)) === 2 && (await ev(`__dp.score`)) >= 15000 && (await ev(`__dp.biome`)) === (await ev(`__dp.BIOMES[__dp.zoneAt(10)].id`)), await ev(`[__dp.lap, __dp.look, __dp.score, __dp.biome]`));
  await ev(`clearInterval(window.__clr)`); await click('pause-btn'); await click('home'); await click('mode'); await startRun('dino'); await noObstacles(); await grounded();
  const orders = await ev(`(() => { let bad = 0; const seen = new Set(); for (let s = 0; s < 300; s++) { __dp.setSeed(s); if (__dp.zoneOrder(0).join() !== '0,1,2,3,4') bad++;
    for (let l = 1; l < 6; l++) { const o = __dp.zoneOrder(l), p = __dp.zoneOrder(l - 1); if (o.slice().sort().join() !== '0,1,2,3,4' || o[0] === p[4]) bad++; seen.add(o.join()); }
    if (__dp.zoneAt(7) !== __dp.zoneOrder(1)[2]) bad++; } return [bad, seen.size]; })()`);
  t.check('laps: the first one goes in order; later ones have every zone, shuffled, never twice in a row', orders[0] === 0 && orders[1] > 60, orders);
  t.check('laps: the same seed gives the same order (duels)', await ev(`(() => { __dp.setSeed(77); const a = __dp.zoneOrder(3).join(); __dp.setSeed(78); const b = [1, 2, 3].map((l) => __dp.zoneOrder(l)).join(); __dp.setSeed(77); return a === __dp.zoneOrder(3).join() && b !== [1, 2, 3].map((l) => __dp.zoneOrder(l)).join(); })()`));
  t.check('laps: each one has its own light, the first keeps the original colors', await ev(`(() => { const c = [0, 1, 2, 3, 4].map((l) => bpal(1, 'day', 'skyB', l)); return new Set(c).size === 5 && c[0] === '#e8f6fc' && bpal(1, 'day', 'hud', 2) === bpal(1, 'day', 'hud', 0); })()`));
  // which obstacles come up in each lap, and that they replace cacti only
  const mix3 = (l) => ev(`(() => { __dp.setSeed(4242); __dp.setLap(${l}); __dp.setScore(${l} * 7500 + 300); const n = {}; for (let i = 0; i < 1500; i++) { __dp.o.length = 0; __dp.spawn(); const o = __dp.o[0], k = o.swoop ? 'swoop' : o.type; n[k] = (n[k] || 0) + 1; } __dp.o.length = 0; __dp.items.length = 0; return n; })()`);
  await click('pause-btn'); const m0 = await mix3(0), m1 = await mix3(1), m2 = await mix3(2), m3 = await mix3(3);
  t.check('new obstacles: none in the first lap; pits, then swooping birds, then falling rocks', !m0.pit && !m0.swoop && !m0.drop && m1.pit > 60 && !m1.swoop && !m1.drop && m2.pit > 60 && m2.swoop > 60 && !m2.drop && m3.pit > 40 && m3.swoop > 40 && m3.drop > 40, [m0, m1, m2, m3]);
  t.check('new obstacles: cacti are still the most common on the ground', m3.cactus > m3.pit && m3.cactus > m3.drop, m3);
  await ev(`__dp.setLap(0); __dp.setScore(100)`); await click('resume'); await ev(`clearInterval(window.__clr); __dp.o.length = 0`);
  const only = (o) => ev(`(() => { __dp.o.length = 0; __dp.o.push(${o}); window.__only = __dp.o[0]; clearInterval(window.__keep); window.__keep = setInterval(() => { for (let i = __dp.o.length; i--;) if (__dp.o[i] !== window.__only) __dp.o.splice(i, 1); }, 3); })()`);
  // pit: jumping over it is a dodge, running into it is not
  await grounded(); const d0 = await ev(`__dp.stats.dodged`);
  await only(`{ type: 'pit', x: 130, dy: 0, w: 100, h: 0, zone: 'desert' }`); await ev(`__dp.setJump(true); __dp.press()`);
  t.check('pit: it can be jumped, and counts as a dodge', (await chrome.waitFor(`__dp.stats.dodged === ${d0 + 1}`, 4000, 20)) && (await ev(`__dp.state`)) === 'running'); await ev(`__dp.setJump(false)`);
  // swooping bird: high from afar, low by the time it arrives; staying on the ground is a hit
  await grounded(); await only(`{ type: 'bird', x: 700, dy: -100, w: 42, h: 27, f: 0, swoop: true }`); await sleep(60);
  const high = await ev(`window.__only.dy`); await chrome.waitFor(`window.__only.x < 50 + __dp.speed * 21`, 6000, 5); const low = await ev(`[window.__only.dy, window.__only.x]`);
  t.check('red bird: it comes in high and is down in time to be jumped', high === -100 && low[0] === -34 && low[1] > 110, [high, low]);
  await ev(`__dp.press()`); await chrome.waitFor(`window.__only.counted`, 3000, 10);
  t.check('red bird: it can be jumped', (await ev(`__dp.state`)) === 'running' && !(await ev(`!!window.__only.hit`)));
  // falling rock
  await grounded(); await only(`{ type: 'drop', x: 700, dy: -400, w: 30, h: 39, zone: 'desert' }`); await sleep(60);
  const sky = await ev(`window.__only.dy`); await chrome.waitFor(`window.__only.landed`, 6000, 5); const land = await ev(`[window.__only.dy, window.__only.x]`);
  t.check('falling rock: it starts in the sky and lands ahead of you, in time to be jumped', sky < -200 && land[0] === -37 && land[1] > 130, [sky, land]);
  await chrome.waitFor(`window.__only.x < 50 + 38 + __dp.speed * 11`, 3000, 5); await ev(`__dp.press()`); await chrome.waitFor(`window.__only.counted`, 3000, 10);
  t.check('falling rock: it can be jumped', (await ev(`__dp.state`)) === 'running' && !(await ev(`!!window.__only.hit`)));
  await grounded(); await ev(`__dp.P.inv = 0`); await only(`{ type: 'pit', x: 130, dy: 0, w: 100, h: 0, zone: 'desert' }`);
  t.check('pit: running into it ends the run, down the hole', (await chrome.waitFor(`__dp.state === 'over'`, 4000, 20)) && (await ev(`__dp.P.h`)) < 0);
  await ev(`clearInterval(window.__keep)`);
  await sleep(500); await tap(); await sleep(200);
  t.check('pit: the next run starts on the ground again, in the first lap', (await ev(`__dp.state`)) === 'running' && (await ev(`__dp.P.h`)) >= 0 && (await ev(`__dp.look`)) === 0 && (await ev(`__dp.biome`)) === 'desert');
  }

  /* ---- modes: normal, hard, zen (+ starting zone) ---- */
  await fresh(`localStorage.setItem('dp-best', '3200')`);
  t.check('modes: the menu starts in Normal, no zone picker', /Normal/.test(await ev(`document.querySelector('#mode span').textContent`)) && (await hidden('zone')));
  await click('mode');
  t.check('modes: one click -> Difícil (remembered on this device only)', /Difícil/.test(await ev(`document.querySelector('#mode span').textContent`)) && (await ev(`localStorage.getItem('dp-mode')`)) === 'hard' && !('dp-mode' in (await ev(`__dp.snapshot().keys`))));
  await startRun('dino'); await noObstacles(); await grounded();
  t.check('hard: faster from the start', (await ev(`__dp.runMode`)) === 'hard' && (await ev(`__dp.speed`)) > 7.3, await ev(`__dp.speed`));
  const hb = await ev(`(() => { __dp.setScore(1000); let b = 0; for (let i = 0; i < 400; i++) { __dp.o.length = 0; __dp.spawn(); if (__dp.o.some(o => o.type === 'bird')) b++; } __dp.o.length = 0; return b / 400; })()`);
  t.check('hard: more birds', hb > 0.31, hb);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(200); await click('home'); await sleep(300);
  await click('mode');
  t.check('modes: next click -> Zen, with a zone picker', /Zen/.test(await ev(`document.querySelector('#mode span').textContent`)) && !(await hidden('zone')) && /Desierto/.test(await ev(`document.querySelector('#zone span').textContent`)));
  await click('zone'); await click('zone');
  t.check('zen: the picker offers only zones already reached (3200 -> up to the city)', /Ciudad/.test(await ev(`document.querySelector('#zone span').textContent`)));
  await click('zone');
  t.check('zen: and then loops back to the desert', /Desierto/.test(await ev(`document.querySelector('#zone span').textContent`)));
  await click('zone'); await click('zone');
  const stats0 = await ev(`JSON.stringify(__dp.stats)`), hi0 = await ev(`localStorage.getItem('dp-hi-dino')`);
  await startRun('dino'); await grounded();
  t.check('zen: starts in the chosen zone, no missions', (await ev(`__dp.biome`)) === 'city' && (await ev(`__dp.score`)) >= 3000 && (await ev(`__dp.missions.length`)) === 0);
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.P.inv = 0; __dp.o.push({ type: 'cactus', x: 70, dy: -37, w: 30, h: 39, parts: [{ k: 3, dx: 0, kind: 'cactus' }] })`); await sleep(200);
  t.check('zen: a hit does not end the run', (await ev(`__dp.state`)) === 'running' && (await ev(`__dp.popups.some(p => p.text === 'Ay!')`)));
  await ev(`__dp.press()`); await sleep(300);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(200); await click('home'); await sleep(300);
  t.check('zen: nothing it counted is kept (stats, record)', (await ev(`JSON.stringify(__dp.stats)`)) === stats0 && (await ev(`localStorage.getItem('dp-hi-dino')`)) === hi0 && (JSON.parse((await ev(`localStorage.getItem('dp-stats')`)) || '{}').jumps || 0) <= (JSON.parse(stats0).jumps || 0));   // storage may lag behind, never ahead
  await click('mode');
  t.check('modes: and back to Normal', /Normal/.test(await ev(`document.querySelector('#mode span').textContent`)) && (await hidden('zone')));

  /* ---- layout: in-run texts never overlap each other nor leave the screen, even when everything shows at once ---- */
  const textClash = `(() => { const b = __dp.textBoxes.filter(x => x.w > 0), bad = [];
    const r = document.getElementById('pause-btn').getBoundingClientRect(), k = (window.devicePixelRatio || 1) / __dp.K;
    const pb = { x: r.left * k, y: r.top * k, w: r.width * k, h: (r.height + 8) * k };   // the pause button sits on top of the canvas
    b.push({ t: 'pause button', ...pb });
    for (const x of b) if (x.x < 0 || x.y < 0 || x.x + x.w > __dp.W || x.y + x.h > __dp.H) bad.push('off:' + x.t);
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const p = b[i], q = b[j];
      if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) bad.push(p.t + ' / ' + q.t); }
    return bad; })()`;
  for (const [w, h] of [[1000, 560], [640, 360], [568, 320]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await fresh(); await startRun('dino'); await noObstacles(); await grounded();
    await ev(`window.__crowd = setInterval(() => { __dp.P.shield = 3; __dp.setVars({ combo: 30, magnetT: 600, starT: 480, slowT: 240, coinsRun: 123,
      banner: { text: 'Tormenta de arena! Llega a la zona siguiente', t: 99 }, achShow: { text: 'Escudo de hierro', t: 99 },
      popups: [{ text: 'Superado! +100', color: '#fff', t: 40 }, { text: 'Combo x3!', color: '#fff', t: 40 }] }); }, 5)`);
    await ev(`__dp.setJump(true); __dp.press()`); await sleep(300);              // mid-jump: popups near the top
    const clashRun = await ev(textClash);
    t.check(`layout ${w}x${h}: a busy HUD has no overlapping or off-screen text`, clashRun.length === 0, clashRun);
    t.check(`layout ${w}x${h}: every status fits (shield, magnet, star, clock, combo)`, await ev(`(() => { const b = __dp.textBoxes.map((x) => x.t); return b.includes('Escudo x3') && b.includes('Imán 10') && b.includes('8') && b.includes('4') && b.includes('Combo 30 x4'); })()`), await ev(`__dp.textBoxes.map((x) => x.t)`));
    await ev(`clearInterval(window.__crowd); __dp.setJump(false); __dp.P.shield = 0; __dp.setVars({ combo: 0, magnetT: 0, starT: 0, slowT: 0, popups: [], newlyUnlocked: ['Gato', 'Perro'],
      lastRank: { all: { rank: 12 }, animal: { rank: 3 }, week: { all: { rank: 5 } } } }); __dp.newAch.push('Primeros pasos', 'Calentando');
      __dp.o.length = 0; __dp.o.push({ type: 'cactus', x: 70, dy: -37, w: 30, h: 39, parts: [{ k: 3, dx: 0, kind: 'cactus' }] })`);
    await chrome.waitFor(`__dp.state === 'over'`, 4000); await sleep(200);
    const clashOver = await ev(textClash);
    t.check(`layout ${w}x${h}: a full game over screen fits and nothing overlaps`, clashOver.length === 0, clashOver);
  }
  await chrome.send('Emulation.clearDeviceMetricsOverride');
  await fresh();

  /* ---- settings dialog and tutorial tips ---- */
  await fresh();
  t.check('settings: the menu has an Ajustes button and no sound/speed buttons of its own', !(await hidden('set-btn')) && (await ev(`document.querySelector('.actions #pace, .actions #mute, .actions #music, .actions #vol, .actions #lang')`)) === null);
  await click('set-btn');
  t.check('settings: Ajustes opens with speed, sounds, music, volume, language and tips', !(await hidden('settings')) && (await ev(`['pace','mute','music','vol','lang','tips'].every(id => document.querySelector('#settings #' + id))`)));
  await click('mute');
  t.check('settings: its buttons still work (Efectos -> Sin efectos)', /Sin efectos/.test(await ev(`document.querySelector('#mute span').textContent`)));
  await click('mute'); await esc();
  t.check('settings: Escape closes it', await hidden('settings'));
  await startRun('dino');
  t.check('tutorial: the first run shows the jump tip', (await ev(`__dp.tipShow && __dp.tipShow.id`)) === 'jump' && (await ev(`__dp.tipsSeen.includes('jump')`)));
  await noObstacles(); await grounded();
  await ev(`__dp.setScore(400); __dp.pattern('sandwich'); for (let i = 0; i < 3; i++) __dp.spawn(); __dp.o.length = 0`);
  t.check('tutorial: the first bird queues its tip', (await ev(`__dp.tipQ.includes('bird') || __dp.tipsSeen.includes('bird')`)));
  t.check('tutorial: the tip is drawn on screen', (await ev(`__dp.textBoxes.some(b => /saltar/.test(b.t))`)));
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(200); await click('home'); await sleep(300);
  await startRun('dino');
  t.check('tutorial: a tip is shown only once', (await ev(`__dp.tipShow && __dp.tipShow.id`)) !== 'jump');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(200); await click('home'); await sleep(300);
  await click('set-btn'); await click('tips');
  t.check('tutorial: Consejos can be turned off (device setting)', /no/.test(await ev(`document.querySelector('#tips span').textContent`)) && (await ev(`localStorage.getItem('dp-tips')`)) === '0' && !('dp-tips' in (await ev(`__dp.snapshot().keys`))));
  await click('tips');
  t.check('tutorial: turning them back on replays the tutorial', (await ev(`__dp.tipsSeen.length`)) === 0);
  await click('settings-close');

  /* ---- weekly challenges ---- */
  await fresh(`localStorage.removeItem('dp-weekly'); localStorage.setItem('dp-stats', JSON.stringify({ runs: 10, birds: 100, coins: 1000, dodged: 900, bosses: 2, missions: 5 }))`);
  const wk = await ev(`__dp.weekly`);
  t.check('weekly: three different goals for this week, starting from your current stats', wk.week === (await ev(`__dp.weekStr()`)) && wk.goals.length === 3 && new Set(wk.goals.map(g => g.k)).size === 3 && wk.goals.every(g => wk.base[g.k] === { runs: 10, birds: 100, coins: 1000, dodged: 900, bosses: 2, missions: 5 }[g.k]), wk);
  t.check('weekly: same week -> same goals; another week -> others', JSON.stringify((await ev(`__dp.makeWeekly('2026-11-09')`)).goals) === JSON.stringify((await ev(`__dp.makeWeekly('2026-11-09')`)).goals)
    && (await ev(`[...Array(8)].map((_, i) => __dp.makeWeekly('2026-1' + (i % 2) + '-0' + (i + 1)).goals.map(g => g.k).join()).join('|')`)).split('|').length === 8);
  t.check('weekly: weeks start on Monday', (await ev(`__dp.weekStr(new Date('2026-11-15T12:00'))`)) === '2026-11-09' && (await ev(`__dp.weekStr(new Date('2026-11-16T12:00'))`)) === '2026-11-16');
  await ev(`document.getElementById('daily-chip').click()`); await sleep(150);
  const wtx = await ev(`document.getElementById('daily-body').textContent`);
  t.check('weekly: the challenge screen lists them with progress', /Retos de la semana/.test(wtx) && (wtx.match(/: 0 \/ /g) || []).length >= 3 && (await ev(`document.querySelectorAll('#daily-body .week .bar').length`)) === 3, wtx);
  await ev(`document.getElementById('daily-close').click()`);
  await fresh(`localStorage.removeItem('dp-weekly'); localStorage.setItem('dp-stats', JSON.stringify({ runs: 10 }))`);
  await ev(`(() => { const w = __dp.weekly; w.goals = [{ k: 'runs', n: 1, reward: 300, done: false }]; w.base = { runs: 10 }; localStorage.setItem('dp-weekly', JSON.stringify(w)); })()`);
  await startRun('dino'); await noObstacles(); await grounded();
  t.check('weekly: nothing paid before the goal is met', (await ev(`__dp.stats.bonus`)) === 0);
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.o.push({ type: 'bird', x: 40, dy: -50, w: 42, h: 27 })`);
  await chrome.waitFor(`__dp.state === 'over'`, 4000); await sleep(100);
  t.check('weekly: finishing the run completes "play 1 run" and pays 300 once', (await ev(`__dp.stats.bonus`)) === 300 && (await ev(`__dp.weekly.goals[0].done`)) && (await ev(`__dp.stats.weeklyDone`)) === 1 && /Reto semanal! \+300/.test(await ev(`__dp.banner.text`)));
  t.check('weekly: it is saved (and travels in the cloud save)', /"done":true/.test((await ev(`__dp.snapshot().keys['dp-weekly']`)) || ''));

  /* ---- record ghost ---- */
  await fresh(`localStorage.setItem('dp-hi-dino', '300')`);
  await startRun('dino'); await noObstacles(); await grounded();
  await ev(`__dp.setScore(250)`); await sleep(100);
  const gx = await ev(`__dp.ghostX()`);
  t.check('ghost: 50 points before the record it runs ahead of you, on screen', gx > 300 && gx < (await ev(`__dp.W`)), gx);
  t.check('ghost: it is labelled RÉCORD', await ev(`__dp.textBoxes.some(b => b.t === 'RÉCORD')`));
  await ev(`__dp.setScore(290)`); await sleep(30);
  t.check('ghost: no "new record" before passing it', !(await ev(`__dp.recordBeat`)));
  await ev(`__dp.setScore(301)`); await sleep(100);
  t.check('ghost: passing it says "Nuevo récord!"', (await ev(`__dp.recordBeat`)) && (await ev(`__dp.banner.text`)) === 'Nuevo récord!');
  await ev(`clearInterval(window.__clr)`);
  await fresh(); await startRun('dino'); await noObstacles(); await ev(`__dp.setScore(100)`); await sleep(100);
  t.check('ghost: no ghost and no "new record" on your first run', !(await ev(`__dp.recordBeat`)) && !(await ev(`__dp.textBoxes.some(b => b.t === 'RÉCORD')`)));
  await ev(`clearInterval(window.__clr)`);

  {
  /* ---- bonus stage: the maze ---- */
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off', 1400);
  const mazes = await ev(`(() => { let bad = 0; const looks = new Set(); for (let s = 0; s < 2000; s++) { const m = __dp.makeMaze(__dp.courseRand(s, 7)), seen = new Set(['1,5']), q = [[1, 5]]; let dead = 0;
    while (q.length) { const [x, y] = q.pop(); let k = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!m.open[y + b][x + a]) continue; k++; const n = (x + a) + ',' + (y + b); if (!seen.has(n)) { seen.add(n); q.push([x + a, y + b]); } } if (k < 2) dead++; }
    const f = m.food.flat(), count = (k) => f.filter((v) => v === k).length;
    if (dead || seen.size !== m.open.flat().filter(Boolean).length || count('star') !== 2 || count('coin') !== 6 || count('crumb') + 9 !== seen.size) bad++;
    looks.add(JSON.stringify(m.open)); } return [bad, looks.size, JSON.stringify(__dp.makeMaze(__dp.courseRand(5, 7))) === JSON.stringify(__dp.makeMaze(__dp.courseRand(5, 7)))]; })()`);
  t.check('maze: 2000 mazes, all connected, without dead ends, with 2 stars and 6 coins', mazes[0] === 0, mazes);
  t.check('maze: they are varied, and the same seed gives the same one (duels)', mazes[1] > 1900 && mazes[2], mazes);
  const key = (code) => ev(`document.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true, cancelable: true }))`);
  const mazeRun = async (from) => { await startRun('dino'); await noObstacles(); await grounded(); await ev(`fightAt = Infinity; __dp.setScore(${from})`); };   // (fightAt: bosses come as waves here)
  await mazeRun(1495); await chrome.waitFor(`__dp.biome === 'snow'`, 5000, 30); await sleep(200);
  await ev(`stageKind = () => 'maze'`);                  // (it takes turns with the others)
  t.check('maze: the first boss does not open it', (await ev(`__dp.stats.bosses`)) === 1 && !(await ev(`!!portal || !!maze`)));
  await ev(`__dp.setVars({ slowT: 600 }); __dp.setScore(2990)`);
  t.check('maze: the second one does', await chrome.waitFor(`!!__dp.maze`, 5000, 30));
  await sleep(150);
  t.check('maze: it says what to do, and waits meanwhile', (await ev(`__dp.textBoxes.some((b) => b.t === 'Fase especial!')`)) && (await ev(`__dp.textBoxes.some((b) => /flechas|Desliza/.test(b.t))`)) && (await ev(`__dp.maze.t`)) === 2400);
  t.check('maze: slow motion waits for the way back', (await ev(`__dp.simPace()`)) === 1 && (await ev(`__dp.slowT`)) > 0);
  const calm = () => ev(`(() => { const m = __dp.maze; m.intro = 0; m.birds.forEach((b) => { b.wait = 1e6; b.x = 19; b.y = 9; b.dx = b.dy = b.p = 0; }); })()`);   // birds asleep in a corner
  await calm();
  const sc0 = await ev(`__dp.score`), run0 = await ev(`__dp.stats.longestRun`);
  const way = await ev(`(() => { const m = __dp.maze; return m.open[4][1] ? 'ArrowUp' : 'ArrowDown'; })()`), other = way === 'ArrowUp' ? 'ArrowDown' : 'ArrowUp';
  await key('ArrowLeft'); await sleep(200);
  t.check('maze: it does not go through walls', (await ev(`__dp.maze.me.x + ',' + __dp.maze.me.y`)) === '1,5');
  await key(way); await sleep(450);
  const went = await ev(`__dp.maze.me.y`);
  t.check('maze: arrow keys move it, eating crumbs (5 points each)', went !== 5 && (await ev(`__dp.score`)) > sc0 && (await ev(`(() => { const m = __dp.maze; return m.pts === (m.open.flat().filter(Boolean).length - 1 - m.left) * 5 + m.coins * 5; })()`)), [went, await ev(`__dp.maze.pts`)]);
  const lane = await ev(`(() => { const m = __dp.maze, e = m.me; e.x = 1; e.y = ${way === 'ArrowUp' ? 4 : 6}; e.p = 0.2; e.dx = 0; e.dy = ${way === 'ArrowUp' ? -1 : 1}; return e.dy; })()`);
  await key(other); await sleep(60);
  t.check('maze: it can turn back half way', (await ev(`__dp.maze.me.dy`)) === -lane, [lane, await ev(`__dp.maze.me.dy`)]);
  await key('Space'); await sleep(60);
  t.check('maze: there is no jumping', (await ev(`__dp.P.h`)) === 0);
  await click('pause-btn'); const tp = await ev(`__dp.maze.t`); await sleep(300);
  t.check('maze: the pause stops its clock', (await ev(`__dp.maze.t`)) === tp); await click('resume');
  // swipes, without lifting the finger
  const swipe = (type, x, y) => ev(`document.getElementById('game').dispatchEvent(new PointerEvent('${type}', { clientX: ${x}, clientY: ${y}, bubbles: true }))`);
  await ev(`(() => { const e = __dp.maze.me; e.x = 1; e.y = 5; e.dx = e.dy = e.p = 0; __dp.maze.turns = []; })()`);
  await swipe('pointerdown', 300, 300); await swipe('pointermove', 300, 310);
  const small = await ev(`__dp.maze.turns.length`);
  const seenDirs = await ev(`(() => { const c = document.getElementById('game'), at = (x, y) => { c.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true })); return String(__dp.maze.turns.pop()); }; return [at(340, 305), at(335, 350), at(290, 345), at(292, 300)]; })()`);
  await swipe('pointerup', 292, 300);
  t.check('maze: swipes choose the way, one after another', small === 0 && seenDirs.join(' ') === '1,0 0,1 -1,0 0,-1', [small, seenDirs]);
  // turning, step by step (the loop is stopped) in a grid of corridors where every way is open: a cell with odd x and y every 20 frames
  await ev(`window.__up = update; update = () => 0; window.__at = () => [maze.me.x + maze.me.dx * maze.me.p, maze.me.y + maze.me.dy * maze.me.p].map((v) => +v.toFixed(2)).join();
    window.__walk = (x, y, dx, dy, steps, shut = []) => { startMaze(); maze.intro = 0; maze.birds = []; maze.left = 1e9; maze.open = maze.open.map((r, j) => r.map((_, i) => i > 0 && j > 0 && i < MZ_COLS - 1 && j < MZ_ROWS - 1 && (i % 2 === 1 || j % 2 === 1) && !shut.includes(i + ',' + j)));
      Object.assign(maze.me, { x, y, dx, dy, p: 0 }); maze.came = [dx, dy]; const out = []; steps.forEach((s) => { if (typeof s === 'number') for (let i = 0; i < s; i++) updateMaze(1); else mazeDir(...s); }); return __at(); }; 1`);
  const walk = (...a) => ev(`__walk(...${JSON.stringify(a)})`), U = [0, -1], D = [0, 1], R = [1, 0], Lf = [-1, 0];
  t.check('maze: two quick turns are both done, one after the other', (await walk(3, 5, 1, 0, [10, U, 3, R, 47])) === '7,3', await ev(`__at()`));
  t.check('maze: ...and three', (await walk(3, 5, 1, 0, [10, U, 3, R, 3, U, 64])) === '7,1', await ev(`__at()`));
  t.check('maze: ...and also a turn round (up and back)', (await walk(7, 5, 1, 0, [10, U, 3, Lf, 47])) === '7,3', await ev(`__at()`));
  t.check('maze: the first one waits for its way, and the second one for the first', (await walk(3, 5, 1, 0, [10, U, 3, R, 67], ['5,4'])) === '9,3', await ev(`__at()`));
  t.check('maze: a later one replaces the one still waiting (keep straight on)', (await walk(3, 5, 1, 0, [8, U, 45, R, 37], ['5,4', '7,4'])) === '12,5', await ev(`__at()`));
  t.check('maze: up and then down means down', (await walk(3, 5, 1, 0, [8, U, 3, D, 29])) === '5,7', await ev(`__at()`));
  t.check('maze: insisting the way you go cancels nothing nor waits', (await walk(3, 5, 1, 0, [5, R, 3, U, 32])) === '5,3' && (await ev(`maze.turns.length`)) === 0, await ev(`__at()`));
  t.check('maze: a turn asked for just after its way still counts', (await walk(3, 5, 1, 0, [25, U, 25])) === '5,3', await ev(`__at()`));
  t.check('maze: ...but not much later: then it is for the next one', (await walk(3, 5, 1, 0, [28, U, 32])) === '7,3', await ev(`__at()`));
  t.check('maze: ...nor just after turning: it is the second turn', (await walk(3, 5, 1, 0, [18, U, 5, R, 37])) === '7,3', await ev(`__at()`));
  t.check('maze: with no way at the end of a corridor, the next one asked for', (await walk(17, 5, 1, 0, [10, U, 3, Lf, 17], ['19,4'])) === '18,5', await ev(`__at()`));
  t.check('maze: at a wall it stops until told', (await walk(17, 5, 1, 0, [60])) === '19,5' && (await ev(`!maze.me.dx && !maze.me.dy`)) && (await ev(`mazeDir(0, 1); for (let i = 0; i < 20; i++) updateMaze(1); __at()`)) === '19,7', await ev(`__at()`));
  await ev(`update = window.__up; startMaze()`); await calm();
  // a star scares the birds: catching one gives 50 points
  await ev(`(() => { const m = __dp.maze, e = m.me, b = m.birds[0]; m.turns = []; e.x = 1; e.y = 5; e.dx = e.dy = e.p = 0; m.scare = 400; b.wait = 0; b.x = 1; b.y = 5; b.dx = b.dy = b.p = 0; window.__p0 = m.pts; })()`); await sleep(120);
  t.check('maze: a scared bird can be caught (+50) and goes back to its corner', (await ev(`__dp.maze.pts - window.__p0`)) === 50 && (await ev(`__dp.maze.birds[0].wait`)) > 0 && (await ev(`__dp.maze.birds[0].x`)) === 19 && !(await ev(`__dp.maze.end`)));
  // caught: the stage ends, not the run
  await ev(`(() => { const m = __dp.maze, b = m.birds[0]; m.scare = 0; b.wait = 0; b.x = 1; b.y = 5; b.dx = b.dy = b.p = 0; })()`);
  t.check('maze: a bird ends the stage, not the run', (await chrome.waitFor(`__dp.maze && __dp.maze.end === 'caught'`, 3000, 20)) && (await ev(`__dp.state`)) === 'running');
  await sleep(100); t.check('maze: the summary shows the points', await ev(`__dp.textBoxes.some((b) => b.t === 'Te han pillado!')`));
  const kept = await ev(`__dp.score`); await chrome.waitFor(`!__dp.maze`, 5000, 10);
  t.check('maze: the run goes on with what you got, protected and with the road clear', (await ev(`__dp.state`)) === 'running' && (await ev(`__dp.score`)) >= kept && (await ev(`__dp.P.inv`)) > 0 && (await ev(`__dp.o.length`)) === 0);
  t.check('maze: its time does not count as running time', (await ev(`__dp.stats.longestRun`)) - run0 < 1.5, [run0, await ev(`__dp.stats.longestRun`)]);
  // spaced by running time, not by points
  const nextBoss = async (from) => { const n = await ev(`__dp.stats.bosses`); await ev(`__dp.setScore(${from})`); await chrome.waitFor(`__dp.stats.bosses > ${n}`, 5000, 20); await sleep(100); return ev(`!!maze || !!portal && !portal.out`); };
  await ev(`perkAt = Infinity`);                         // (completing a lap must not stop the run to choose a perk)
  t.check('maze: the next bosses do not open another one right away', !(await nextBoss(4490)) && !(await nextBoss(5990)));
  await ev(`mazeAt = runTime - 118`);
  t.check('maze: nor just before 2 minutes of running', !(await nextBoss(7490)));
  await ev(`mazeAt = runTime - 121`);
  t.check('maze: after 2 minutes, the next boss does (whatever the zone)', await nextBoss(8990 + 1500));
  await ev(`leaveMaze()`);
  // clearing it
  await ev(`__dp.startMaze()`); await calm();
  const bonus0 = await ev(`__dp.stats.bonus`), pt0 = await ev(`(() => { const m = __dp.maze; const up = m.open[4][1]; m.food.forEach((r) => r.fill(null)); m.food[up ? 4 : 6][1] = 'crumb'; m.left = 1; return m.pts; })()`);
  await key(way); await ev(`__dp.maze.turns = [__dp.maze.open[4][1] ? [0, -1] : [0, 1]]`);
  t.check('maze: eating everything clears it (+250, 25 coins, "Explorador")', (await chrome.waitFor(`__dp.maze && __dp.maze.end === 'clear'`, 4000, 20)) && (await ev(`__dp.maze.pts`)) === pt0 + 255 && (await ev(`__dp.stats.bonus`)) === bonus0 + 25 && (await ev(`!!__dp.ach.maze`)));
  await ev(`__dp.startMaze()`); await calm(); await ev(`__dp.maze.t = 3`);
  t.check('maze: it also ends when the time is up', await chrome.waitFor(`__dp.maze && __dp.maze.end === 'time'`, 3000, 20));
  for (const [w, h] of [[1000, 560], [640, 360], [568, 320]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    await ev(`__dp.startMaze()`); await sleep(120);
    const clash = await ev(`(() => { const T = __dp.textBoxes, bad = []; T.forEach((p, i) => { if (p.x < 0 || p.x + p.w > __dp.W || p.y + p.h > __dp.H) bad.push(p.t); T.slice(i + 1).forEach((q) => { if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) bad.push(p.t + ' / ' + q.t); }); }); return bad; })()`);
    t.check(`maze ${w}x${h}: the texts fit and do not overlap`, clash.length === 0, clash);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  await click('pause-btn'); await click('home'); await sleep(200); await startRun('dino');
  t.check('maze: leaving to the menu forgets it', !(await ev(`!!__dp.maze`)));
  await ev(`clearInterval(window.__clr)`);
  }

  {
  /* ---- bonus stage: the crossing ---- */
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off', 1400);
  t.check('stages: they take turns, starting with any, the same for the same seed (duels)', await ev(`(() => { const s0 = runSeed, first = {}; let ok = true; for (let s = 0; s < 300; s++) { runSeed = s; const k = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(stageKind); first[k[0]] = (first[k[0]] || 0) + 1; ok = ok && new Set(k.slice(0, 7)).size === 7 && k.slice(0, 7).join() === k.slice(7).join() && k.join() === [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(stageKind).join(); } runSeed = s0; return ok && ['maze', 'cross', 'chicks', 'climb', 'dig', 'eggs', 'memo'].every((k) => first[k] > 22); })()`));
  await startRun('dino'); await noObstacles(); await grounded();
  await ev(`score = 2995; zoneNo = 1; bossZone = 1; boss = { zone: 'snow' }; stageKind = () => 'cross'`);
  t.check('crossing: a boss opens it', (await chrome.waitFor(`!!maze`, 4000, 10)) && (await ev(`maze.kind + maze.lives + ',' + stageN`)) === 'cross3,1');
  await sleep(120);
  t.check('crossing: it says how to play, with the traffic already moving', (await ev(`__dp.textBoxes.some((b) => b.t === 'Fase especial!')`)) && (await ev(`__dp.textBoxes.some((b) => /tramos/.test(b.t))`)) && (await ev(`maze.clock > 0 && maze.t === 2400`)));
  // the lanes: always a gap long enough, three stretches, reachable coins
  const lanes = await ev(`(() => { let min = 1e9, bad = 0, n = 0; const seen = new Set(); for (let s = 0; s < 500; s++) for (const h of [0, 9]) for (const w of [0.85, 1.7]) { const st = makeCross(courseRand(s, 3), h, w); if (st.length !== 3) bad++; seen.add(JSON.stringify(st.map((x) => x.lanes))); st.forEach((x) => { const ls = x.lanes.filter(Boolean); if (ls.length !== 6 || x.lanes[4] || x.blocks.size !== 4) bad++; ls.forEach((l) => { min = Math.min(min, (l.gap - l.w - 0.7) / l.v); if (l.n * l.gap < CR_COLS + 3) bad++; }); Object.keys(x.food).forEach((k) => { const y = (k / CR_COLS) | 0, cx = k % CR_COLS; n++; if (y < 1 || y > 7 || (y === 4 && x.blocks.has(cx))) bad++; }); }); } return [bad, min, seen.size, JSON.stringify(makeCross(courseRand(5, 7), 1, 1)) === JSON.stringify(makeCross(courseRand(5, 7), 1, 1))]; })()`);
  t.check('crossing: three stretches of six lanes, with gaps of over 0.6 s even in the last laps', lanes[0] === 0 && lanes[1] > 36, lanes);
  t.check('crossing: varied, and the same seed gives the same one', lanes[2] === 2000 && lanes[3], lanes);
  t.check('crossing: the traffic wraps out of sight', await ev(`(() => { const l = maze.steps[0].lanes[1]; let p = crMovers(l, 0), ok = true; for (let t = 1; t < 3000; t++) { const q = crMovers(l, t); q.forEach((x, i) => { if (Math.abs(x - p[i]) > 1 && !(Math.max(x, p[i]) > CR_COLS && Math.min(x, p[i]) < -1)) ok = false; }); p = q; } return ok; })()`));
  const key = (code) => ev(`document.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true, cancelable: true }))`);
  const at = () => ev(`maze.me.x + ',' + maze.me.y`), hop = () => sleep(260);
  await key('ArrowUp'); t.check('crossing: a press during the notice does not throw you onto the road', (await ev(`maze.want`)) === null);
  await ev(`window.__lanes = maze.steps.map((s) => s.lanes); maze.steps.forEach((s) => { s.lanes = []; s.food = {}; s.blocks = new Set([9]); }); maze.intro = 0`);   // empty roads
  const s0 = await ev(`score`); await key('ArrowUp'); await hop();
  t.check('crossing: one press, one step, and a new row gives 10 points', (await at()) === '9,7' && Math.round((await ev(`score`)) - s0) === 10, await at());
  await key('Space'); await hop(); t.check('crossing: space goes forward too, without jumping', (await at()) === '9,6' && (await ev(`P.h`)) === 0);
  await key('ArrowDown'); await hop(); await key('KeyW'); await hop();
  t.check('crossing: rows already reached do not pay again', (await at()) === '9,6' && Math.round((await ev(`score`)) - s0) === 20);
  // touch: a tap goes forward, a swipe moves one step that way
  const touch = (...p) => ev(`(() => { const c = document.getElementById('game'); ${JSON.stringify(p)}.forEach(([x, y], i, a) => { c.dispatchEvent(new PointerEvent(i ? 'pointermove' : 'pointerdown', { clientX: x, clientY: y, bubbles: true })); if (i === a.length - 1) c.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, bubbles: true })); }); })()`);
  await touch([300, 300]); await hop(); t.check('crossing: a tap goes forward', (await at()) === '9,5', await at());
  await touch([300, 300]); await hop(); t.check('crossing: things on the middle strip are in the way', (await at()) === '9,5');
  await touch([300, 300], [330, 304], [390, 306], [470, 308]); await hop(); await hop();
  t.check('crossing: a long swipe is a single step', (await at()) === '10,5', await at());
  await touch([300, 300], [300, 340]); await hop(); t.check('crossing: swiping down goes back', (await at()) === '10,6');
  await ev(`maze.me.x = 0`); await key('ArrowLeft'); await hop(); t.check('crossing: it cannot leave the board', (await at()) === '0,6');
  // coins
  await ev(`maze.steps[0].food[6 * CR_COLS + 1] = 1; window.__c = coinsRun`); await key('ArrowRight'); await hop();
  t.check('crossing: it picks up coins', (await ev(`coinsRun - window.__c`)) === 1 && (await ev(`maze.coins`)) === 1);
  // a hit: a heart less and back to the last strip
  await ev(`window.__park = (y, x) => { maze.steps[maze.step].lanes[y] = { dir: 1, v: 0, w: 0.85, gap: 30, n: 1, off: x + 2 }; }; __park(5, 1)`);
  await key('ArrowUp'); await hop();
  t.check('crossing: a hit takes a heart and sends you back to the last strip', (await at()) === '1,8' && (await ev(`maze.lives`)) === 2 && (await ev(`maze.safe`)) > 0 && !(await ev(`maze.end`)), await at());
  await ev(`maze.safe = 0; maze.steps[0].blocks = new Set([1, 2]); __park(3, 1); Object.assign(maze.me, { x: 1, y: 3, dx: 0, dy: 0, p: 0 })`); await sleep(60);
  t.check('crossing: ...the middle one if you had reached it, on a free cell', (await at()) === '0,4' && (await ev(`maze.lives`)) === 1, await at());
  await ev(`maze.safe = 30; __park(3, 0); Object.assign(maze.me, { x: 0, y: 3, dx: 0, dy: 0, p: 0 })`); await sleep(60);
  t.check('crossing: protected for a moment after it', (await ev(`maze.lives`)) === 1);
  t.check('crossing: the third one ends the stage, not the run', (await chrome.waitFor(`maze && maze.end === 'hit'`, 3000, 10)) && (await ev(`state`)) === 'running'); await sleep(80);
  t.check('crossing: with its summary', await ev(`__dp.textBoxes.some((b) => b.t === 'Te han dado!')`));
  await chrome.waitFor(`!maze`, 5000, 10); t.check('crossing: and the run goes on, protected', (await ev(`state === 'running' && P.inv > 0 && obstacles.length === 0 && mazeAt > 0`)));
  // clearing it: from stretch to stretch
  const empty = `startCross(); maze.intro = 0; maze.steps.forEach((s) => { s.lanes = []; s.food = {}; s.blocks = new Set(); })`;
  await ev(`${empty}; maze.me.y = 1; maze.top = 1; window.__b = stats.bonus`); await key('ArrowUp');
  t.check('crossing: reaching the top moves on to the next stretch, where you stand', (await chrome.waitFor(`maze.step === 1`, 3000, 10)) && (await at()) === '9,8' && (await ev(`maze.pts`)) === 60, [await at(), await ev(`maze.pts`)]);
  await ev(`maze.step = 2; maze.me.y = 1; maze.top = 1`); await key('ArrowUp');
  t.check('crossing: the last one clears it (+250, 25 coins, "Peatón")', (await chrome.waitFor(`maze && maze.end === 'clear'`, 3000, 10)) && (await ev(`maze.pts`)) === 370 && (await ev(`stats.bonus - window.__b`)) === 25 && (await ev(`stats.crosses`)) === 1 && !!(await ev(`!!__dp.ach.cross`)));
  await ev(`${empty}; maze.t = 3`); t.check('crossing: it also ends when the time is up', await chrome.waitFor(`maze && maze.end === 'time'`, 3000, 10));
  // it looks right in every zone and fits
  for (const [w, h] of [[1000, 560], [640, 360], [568, 320]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    await ev(`startCross()`); await sleep(120);
    const clash = await ev(`(() => { const T = __dp.textBoxes, bad = []; T.forEach((p, i) => { if (p.x < 0 || p.x + p.w > __dp.W || p.y + p.h > __dp.H) bad.push(p.t); T.slice(i + 1).forEach((q) => { if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) bad.push(p.t + ' / ' + q.t); }); }); return bad; })()`);
    t.check(`crossing ${w}x${h}: the texts fit and do not overlap`, clash.length === 0, clash);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  for (let z = 0; z < 5; z++) { await ev(`biome = biomePrev = ${z}; startCross(); maze.intro = 0`); await sleep(60); }   // (a drawing error would show up at the end: no JavaScript errors)
  await click('pause-btn'); await click('home'); await sleep(200); await startRun('dino');
  t.check('crossing: leaving to the menu forgets it', (await ev(`maze === null && stageN === 0`)));
  await ev(`clearInterval(window.__clr)`);
  }

  {
  /* ---- bonus stage: the line of chicks ---- */
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off&stage=chicks', 1400);
  t.check('stages: ?stage= always gives that one', await ev(`[0, 1, 2, 3].every((n) => stageKind(n) === 'chicks')`));
  await startRun('dino'); await noObstacles(); await grounded();
  await ev(`score = 2995; zoneNo = 1; bossZone = 1; boss = { zone: 'snow' }`);
  t.check('chicks: a boss opens it', (await chrome.waitFor(`!!maze`, 4000, 10)) && (await ev(`maze.kind`)) === 'chicks' && (await ev(`maze.out.length + ',' + maze.food.length + ',' + maze.bird`)) === '2,4,null');
  await sleep(120);
  t.check('chicks: it says how to play', (await ev(`__dp.textBoxes.some((b) => b.t === 'Fase especial!')`)) && (await ev(`__dp.textBoxes.some((b) => /20 pollitos/.test(b.t))`)) && (await ev(`maze.t`)) === 2400);
  // the yard: from every cell there are at least two ways, so you never get stuck
  const yards = await ev(`(() => { let bad = 0, few = 99, many = 0; const keep = maze.blocks, seen = new Set(); for (let s = 0; s < 1500; s++) for (const h of [0, 9]) { const b = maze.blocks = makeYard(courseRand(s, 3), h); seen.add(JSON.stringify(b)); if (h) many = Math.max(many, b.length); else few = Math.min(few, b.length); if (b.some(([x, y]) => x === 2 && y === 4)) bad++; for (let y = 0; y < CK_ROWS; y++) for (let x = 0; x < CK_COLS; x++) if (ckOpen(x, y) && MZ_DIRS.filter(([a, c]) => ckOpen(x + a, y + c)).length < 2) bad++; } maze.blocks = keep; return [bad, few, many, seen.size, JSON.stringify(makeYard(courseRand(5, 7), 1)) === JSON.stringify(makeYard(courseRand(5, 7), 1))]; })()`);
  t.check('chicks: 3000 yards, never a dead end; varied, and the same for the same seed (duels)', yards[0] === 0 && yards[1] >= 4 && yards[2] === 9 && yards[3] > 2900 && yards[4], yards);
  const key = (code) => ev(`document.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true, cancelable: true }))`);
  const at = () => ev(`maze.me.x + ',' + maze.me.y`);
  // steps by hand from here on (the loop is stopped), so nothing depends on the timing
  await ev(`window.__up = update; update = () => 0; window.__cell = (n = 1) => { for (let i = 0; i < n; i++) { const { x, y } = maze.me; let k = 0; do updateMaze(1); while (maze && !maze.outro && maze.me.x === x && maze.me.y === y && ++k < 40); } };
    window.__line = (cells, dir) => { maze.n = cells.length - 1; maze.best = Math.max(maze.best, maze.n); Object.assign(maze.me, { x: cells[0][0], y: cells[0][1], dx: 0, dy: 0, p: 0 }); maze.body = cells.slice(1).map(([x, y]) => ({ x, y })); maze.dir = dir; maze.turns = []; };
    maze.intro = 0; maze.blocks = []; maze.food = []; maze.out = [{ x: 4, y: 4, t: 0 }, { x: 16, y: 8, t: 0 }];`);
  await ev(`updateMaze(5)`); t.check('chicks: it waits until you say where to go', (await at()) === '2,4');
  await key('ArrowRight'); await ev(`__cell(2)`);
  t.check('chicks: one you reach joins the line behind you (20 points), and another one comes', (await at()) === '4,4' && (await ev(`maze.n === 1 && maze.pts === 20 && maze.out.length === 2 && maze.body.length === 1 && maze.body[0].x === 3`)), await ev(`JSON.stringify([maze.n, maze.pts, maze.out, maze.body])`));
  await ev(`__line([[6, 4], [5, 4]], [1, 0])`); await key('ArrowRight'); await ev(`__cell()`); await key('ArrowUp'); await key('ArrowLeft'); await ev(`__cell(3)`);
  t.check('chicks: two turns in a row are remembered (a quick U-turn)', (await at()) === '5,3', await at());
  // turning: running right along row 4 with three chicks behind, 20 % of a cell per step (a cell is 5 steps); then the presses and the steps in between, and where it ends up
  await ev(`window.__turns = (steps, o = {}) => { const n = o.n === undefined ? 3 : o.n; maze.blocks = o.blocks || []; maze.food = []; maze.out = (o.out || [[16, 8], [0, 8]]).map(([x, y]) => ({ x, y, t: 0 })); __line([[5, o.y === undefined ? 4 : o.y], ...[4, 3, 2].slice(0, n).map((x) => [x, o.y === undefined ? 4 : o.y])], [1, 0]); maze.askedAt = -99; maze.best = 20;
      const go = (k) => { for (let i = 0; i < k; i++) updateMaze(0.2 / (CK_SPEED + CK_FASTER * maze.n)); }; mazeDir(1, 0); go(6); for (const s of steps) { if (typeof s === 'number') go(s); else mazeDir(...s); } const e = maze.me; return [e.x, e.y, maze.dir.join('/'), maze.n].join(); }; 1`);   // (it starts at 6 and a bit)
  const turn = (steps, o) => ev(`__turns(${JSON.stringify(steps)}, ${JSON.stringify(o || {})})`), U = [0, -1], D = [0, 1], R = [1, 0], Lf = [-1, 0];
  const same = async (name, got, want) => { const g = await got; t.check('chicks: ' + name, g === want, [g, want]); };
  await same('a turn waits for the next cell', turn([3, U, 6]), '7,3,0/-1,3');
  await same('...but just after passing one, it still counts there', turn([U, 5]), '6,3,0/-1,3');
  await same('in doubt, the cell with a chick that way: the one behind', turn([2, U, 4], { out: [[6, 1], [0, 8]] }), '6,3,0/-1,3');
  await same('...or the next one', turn([U, 9], { out: [[7, 1], [0, 8]] }), '7,3,0/-1,3');
  await same('...or the only one with a free way', turn([2, U, 4], { blocks: [[7, 3]] }), '6,3,0/-1,3');
  await same('with a rock that way, the turn waits for the next cell', turn([3, U, 11], { blocks: [[7, 3]] }), '8,3,0/-1,3');
  await same('turning back with chicks goes round on its own, without stepping on them', turn([3, Lf, 11]), '6,5,-1/0,3');
  await same('...by the side with a chick', turn([3, Lf, 11], { out: [[4, 3], [16, 0]] }), '6,3,-1/0,3');
  await same('...or by the only one there is, next to the fence', turn([3, Lf, 11], { y: 0 }), '6,1,-1/0,3');
  await same('with nobody behind, back at once', turn([2, Lf, 3], { n: 0 }), '6,4,-1/0,0');
  await same('up and then down means down', turn([3, U, D, 6]), '7,5,0/1,3');
  await same('three quick turns are done in order', turn([3, U, R, U, 16]), '8,2,0/-1,3');
  await same('a turn into the fence is forgotten', turn([3, U, 6, D, 6], { y: 0 }), '8,1,0/1,3');
  await same('...and does not hold up the next one', turn([3, U, 3, Lf, 11], { y: 0 }), '8,1,-1/0,3');
  await same('with no room to go round, it waits until there is', turn([3, Lf, 21], { y: 0, blocks: [[7, 1]] }), '8,1,-1/0,3');
  await same('one just after turning is the second turn, not a correction', turn([3, U, 1, R, 10]), '8,3,1/0,3');
  t.check('chicks: a cut corner is drawn sliding, without a jump', await ev(`(() => { const seen = () => { const [x, y] = mzPos(maze.me); return [x + maze.me.ox, y + maze.me.oy]; }; __turns([1]); const a = seen(); maze.out = [{ x: 6, y: 1, t: 0 }]; mazeDir(0, -1); const b = seen(), cut = maze.me.dy === -1; for (let i = 0; i < 20; i++) updateMaze(0.5); return cut && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6 && Math.abs(maze.me.ox) < 0.05 && Math.abs(maze.me.oy) < 0.05; })()`));
  await ev(`maze.blocks = []; maze.food = []; maze.out = [{ x: 4, y: 4, t: 0 }, { x: 16, y: 8, t: 0 }]; maze.best = 1`);
  await ev(`__line([[14, 0], [13, 0]], [1, 0])`); await key('ArrowRight'); await ev(`__cell(4)`);
  t.check('chicks: at the fence it stops, line and all', (await at()) === '16,0' && (await ev(`maze.n === 1 && maze.me.dx === 0 && maze.body[0].x === 15`)));
  await key('ArrowDown'); await ev(`__cell()`); t.check('chicks: and goes on when you turn', (await at()) === '16,1');
  // a straight line follows step by step
  await ev(`maze.out = [{ x: 0, y: 8, t: 0 }, { x: 1, y: 8, t: 0 }]; __line([[5, 5], [4, 5], [3, 5], [2, 5]], [1, 0])`); await key('ArrowDown'); await ev(`__cell()`);
  t.check('chicks: each one goes where the one in front was', (await ev(`maze.body.map((b) => b.x + '' + b.y).join()`)) === '55,45,35');
  // stepping on it: the ones from there on run away, without points when gathered again
  const p0 = await ev(`(() => { maze.best = 8; maze.out = []; __line([[5, 5], [5, 4], [6, 4], [7, 4], [7, 5], [7, 6], [6, 6], [5, 6], [4, 6]], [0, 1]); maze.turns = [[1, 0]]; maze.out = [{ x: 0, y: 8, t: 0 }, { x: 1, y: 8, t: 0 }]; return maze.pts; })()`);
  await ev(`__cell(2)`);
  const broken = await ev(`[maze.n, maze.body.length, maze.out.length, maze.out.filter((o) => o.t > 0).length, maze.end, maze.pts - ${p0}].join()`);
  t.check('chicks: stepping on the line breaks it there: the rest run away', broken === '5,5,5,3,,0', broken);
  t.check('chicks: ...each one to its own free cell', await ev(`(() => { const all = [...maze.body, ...maze.out, maze.me].map((o) => o.x + ',' + o.y); return new Set(all).size === all.length; })()`));
  await ev(`maze.out.forEach((o) => { o.t = 0; }); maze.out[0].x = maze.me.x + 1; maze.out[0].y = maze.me.y; maze.turns = [[1, 0]]; __cell()`);
  t.check('chicks: gathered again, they do not pay twice', (await ev(`maze.n`)) === 6 && (await ev(`maze.pts`)) === p0, [await ev(`maze.n`), await ev(`maze.pts`), p0]);
  t.check('chicks: they never turn up on top of something, nor right in front of you', await ev(`(() => { for (let i = 0; i < 3000; i++) { const p = ckSpot(), e = maze.me; if ([...maze.body, ...maze.out, ...maze.food].some((o) => o.x === p.x && o.y === p.y) || Math.abs(p.x - e.x) + Math.abs(p.y - e.y) <= 3) return false; } return maze.body.length > 4; })()`));
  // the bird of later laps
  await ev(`maze.best = 9; __line([[8, 4], [7, 4], [6, 4], [5, 4], [4, 4]], [1, 0]); maze.bird = { dir: 1, y: 4, x: 1, warn: 30 }; for (let i = 0; i < 25; i++) updateMaze(1)`);
  const warned = await ev(`maze.n === 4 && maze.bird.x === 1`); await ev(`for (let i = 0; i < 50; i++) updateMaze(1)`);
  t.check('chicks: the bird warns first, then breaks the line where it touches it', warned && (await ev(`maze.n`)) < 4 && (await ev(`!maze.end`)), await ev(`maze.n`));
  await ev(`maze.bird = null; lap = 1; startChicks()`); t.check('chicks: it comes from the second lap on', await ev(`!!maze.bird && maze.bird.warn > CK_WARN`)); await ev(`lap = 0`);
  // the whole line
  await ev(`startChicks(); maze.intro = 0; maze.blocks = []; maze.food = [{ x: 8, y: 0 }]; maze.out = [{ x: 9, y: 0, t: 0 }]; window.__b = stats.bonus; window.__c = coinsRun;
    { const cells = []; for (let x = 7; x >= 0; x--) cells.push([x, 0]); for (let x = 0; x < 12; x++) cells.push([x, 1]); __line(cells, [1, 0]); } maze.turns = [[1, 0]]; __cell()`);
  t.check('chicks: coins too, and no more chicks than needed', (await ev(`coinsRun - window.__c`)) === 1 && (await ev(`maze.n === 19 && maze.out.length === 1`)));
  await ev(`__cell()`);
  t.check('chicks: the last one clears it (+250, 25 coins, "Gallinero")', (await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.chicks, !!__dp.ach.chicks].join()`)) === 'clear,280,25,1,true', await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.chicks].join()`));
  await ev(`startChicks(); maze.intro = 0; maze.t = 0.5; updateMaze(1)`); t.check('chicks: it also ends when the time is up', (await ev(`maze.end`)) === 'time');
  await ev(`update = window.__up; maze.outro = 5`); await chrome.waitFor(`!maze`, 3000, 10);
  t.check('chicks: and the run goes on, protected', await ev(`state === 'running' && P.inv > 0 && obstacles.length === 0`));
  // swipes, without lifting the finger
  await ev(`startChicks(); maze.intro = 1e6`);
  const turns = await ev(`(() => { const c = document.getElementById('game'), go = (n, x, y) => c.dispatchEvent(new PointerEvent(n, { clientX: x, clientY: y, bubbles: true })); go('pointerdown', 300, 300); go('pointermove', 330, 302); go('pointermove', 360, 303); go('pointermove', 362, 335); go('pointerup', 362, 335); return maze.turns.join(' '); })()`);
  t.check('chicks: swipes choose the way, one after another', turns === '1,0 0,1', turns);
  for (const [w, h] of [[1000, 560], [640, 360], [568, 320]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    await ev(`startChicks(); maze.n = 0`); await sleep(120);
    const clash = await ev(`(() => { const T = __dp.textBoxes, bad = []; T.forEach((p, i) => { if (p.x < 0 || p.x + p.w > __dp.W || p.y + p.h > __dp.H) bad.push(p.t); T.slice(i + 1).forEach((q) => { if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) bad.push(p.t + ' / ' + q.t); }); }); return bad; })()`);
    t.check(`chicks ${w}x${h}: the texts fit and do not overlap`, clash.length === 0, clash);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  for (let z = 0; z < 5; z++) { await ev(`lap = 1; biome = biomePrev = ${z}; startChicks(); maze.intro = 0; maze.bird.warn = ${z % 2 ? 40 : 1}`); await key('ArrowRight'); await sleep(80); }   // (a drawing error would show up at the end: no JavaScript errors)
  await click('pause-btn'); await click('home'); await sleep(200); await startRun('dino');
  t.check('chicks: leaving to the menu forgets it', (await ev(`maze`)) === null);
  await ev(`clearInterval(window.__clr)`);
  }

  {
  /* ---- bonus stage: the climb ---- */
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off&stage=climb', 1400);
  await startRun('dino'); await noObstacles(); await grounded();
  await ev(`score = 2995; zoneNo = 1; bossZone = 1; boss = { zone: 'snow' }`);
  t.check('climb: a boss opens it', (await chrome.waitFor(`!!maze`, 4000, 10)) && (await ev(`maze.kind + maze.lives`)) === 'climb3');
  await sleep(120);
  t.check('climb: it says how to play, and nothing moves meanwhile', (await ev(`__dp.textBoxes.some((b) => b.t === 'Fase especial!')`)) && (await ev(`__dp.textBoxes.some((b) => /salta solo/.test(b.t))`)) && (await ev(`maze.t === 2400 && maze.clock === 0 && maze.me.y === 0`)));
  // the shaft: every platform of the way within a bounce of the one below, inside the walls, and room for mistakes
  const shafts = await ev(`(() => { let bad = 0; const seen = new Set(); for (let s = 0; s < 1000; s++) for (const h of [0, 9]) { const m = makeClimb(courseRand(s, 3), h), way = m.plats.filter((p) => p.main); seen.add(JSON.stringify(m));
    way.forEach((p, i) => { const q = way[i - 1]; if (p.x - p.w / 2 - p.amp < -1e-9 || p.x + p.w / 2 + p.amp > CL_COLS + 1e-9) bad++; if (!q) return; const dy = p.y - q.y, top = CL_V * CL_V / 2 / CL_G, air = CL_V / CL_G + Math.sqrt(2 * (top - dy) / CL_G);
      if (!(dy > 0.8 && dy < 2.5) || p.kind !== 'goal' && Math.abs(p.x - q.x) > CL_SPEED * air + p.w / 2 || p.kind === 'weak' && q.kind === 'weak' || p.y < 6 && p.kind !== 'solid') bad++; });
    if (way[way.length - 1].kind !== 'goal' || way[way.length - 1].y !== 70 || m.coins0.length < 1) bad++; } return [bad, seen.size, JSON.stringify(makeClimb(courseRand(5, 7), 1)) === JSON.stringify(makeClimb(courseRand(5, 7), 1))]; })()`);
  t.check('climb: 2000 shafts, always a way up; varied, and the same for the same seed (duels)', shafts[0] === 0 && shafts[1] === 2000 && shafts[2], shafts);
  t.check('climb: the shaft comes from the seed of the run', await ev(`(() => { const s0 = runSeed, at = (s) => { runSeed = s; startClimb(); return JSON.stringify(maze.plats); }; const ok = at(8) === at(8) && at(8) !== at(9); runSeed = s0; return ok; })()`));
  const key = (code, up) => ev(`document.dispatchEvent(new KeyboardEvent('key${up ? 'up' : 'down'}', { code: '${code}', bubbles: true, cancelable: true }))`);
  // step by step from here on (the loop is stopped). __set: these platforms only, above the ground
  await ev(`muted = true; window.__up = update; update = () => 0; window.__go = (n) => { for (let i = 0; i < n && maze && !maze.outro; i++) updateMaze(1); };
    window.__set = (...plats) => { startClimb(); maze.intro = 0; maze.coins0 = []; maze.plats = [maze.plats[0], ...plats.map((p) => ({ kind: 'solid', x: 7.5, w: 3, amp: 0, ...p }))]; };
    window.__peak = (n) => { let m = 0; for (let i = 0; i < n && !maze.outro; i++) { updateMaze(1); m = Math.max(m, maze.me.y); } return m; }`);
  const peak = await ev(`__set(); __peak(120)`);
  t.check('climb: it bounces on its own, 3 cells high, and pays 6 points per new cell', peak > 2.9 && peak < 3.1 && (await ev(`maze.pts`)) === Math.floor(peak) * 6 && (await ev(`maze.lives`)) === 3, peak);
  await ev(`__set({ y: 2 }); __go(20)`); const through = await ev(`maze.me.y`); await ev(`__go(16)`);
  t.check('climb: platforms are passed through from below and stood on from above', through > 2 && (await ev(`maze.base`)) === 2 && (await ev(`maze.me.y >= 2`)), through);
  await ev(`__set({ y: 2, x: 2 }, { y: 3.5 }); __go(60)`); t.check('climb: beside a platform, or under it, there is nothing to stand on', (await ev(`maze.base`)) === 0);
  // moving: while the key is down, or behind the finger
  await ev(`__set()`); await key('ArrowRight'); await ev(`__go(10)`); const x1 = await ev(`maze.me.x`); await key('ArrowRight', true); await ev(`__go(10)`);
  t.check('climb: it moves while the key is down', Math.abs(x1 - 8.8) < 0.01 && (await ev(`maze.me.x`)) === x1, x1);
  await key('KeyA'); await ev(`__go(200)`); t.check('climb: the walls stop it', (await ev(`maze.me.x`)) === 0.5); await key('KeyA', true);
  await key('ArrowRight'); await ev(`setPaused(true); setPaused(false)`); t.check('climb: a pause lets go of the key', (await ev(`maze.dir`)) === 0);
  await ev(`__set()`); const drag = (...p) => ev(`(() => { const c = document.getElementById('game'); ${JSON.stringify(p)}.forEach(([x, y], i) => c.dispatchEvent(new PointerEvent(i ? 'pointermove' : 'pointerdown', { clientX: x, clientY: y, buttons: 1, bubbles: true }))); })()`);
  await drag([300, 300], [330, 310], [360, 340]); await ev(`__go(1)`); const x2 = await ev(`maze.me.x`); await ev(`__go(30)`); const want = await ev(`7.5 + 60 * 1.4 * W / innerWidth / clCell()`);
  t.check('climb: it follows the finger sideways, not in one jump', x2 > 7.5 && x2 < 7.8 && Math.abs((await ev(`maze.me.x`)) - want) < 0.01, [x2, want]);
  await ev(`document.getElementById('game').dispatchEvent(new PointerEvent('pointermove', { clientX: 600, clientY: 300, buttons: 0, bubbles: true })); __go(20)`);
  t.check('climb: without touching, it stays', Math.abs((await ev(`maze.me.x`)) - want) < 0.01);
  // kinds of platforms
  await ev(`__set({ y: 2, kind: 'weak' }); __go(36)`); const broke = await ev(`maze.plats[1].gone > 100 && maze.me.vy > 0`); 
  t.check('climb: a brown one holds you once', broke && (await ev(`(() => { let low = 9; for (let i = 0; i < 70; i++) { updateMaze(1); low = Math.min(low, maze.me.y); } return low < 0.5 && maze.lives === 3 && maze.plats[1].gone > 0; })()`)));
  t.check('climb: ...and grows back', await ev(`(() => { const p = maze.plats[1]; let n = 0; const go = () => { maze.lava = -9; updateMaze(1); }; while (p.gone > 0 && n++ < 200) go(); const back = n; while (!(p.gone > 0) && n++ < 400) go(); return back > 20 && back < 150 && p.gone > 100; })()`));
  const spring = await ev(`__set({ y: 2, kind: 'spring' }); __peak(90)`); t.check('climb: a spring throws you nearly twice as high', spring > 7.2 && spring < 7.8, spring);
  t.check('climb: blue ones move, within the shaft', await ev(`(() => { const p = { kind: 'move', x: 5, amp: 1.5, v: 0.03, ph: 0 }, xs = []; for (let i = 0; i < 300; i++) { maze.clock = i; xs.push(clX(p)); } return Math.min(...xs) < 3.6 && Math.min(...xs) >= 3.5 && Math.max(...xs) > 6.4 && Math.max(...xs) <= 6.5; })()`));
  // the view and the lava
  await ev(`__set({ y: 2 }, { y: 4 }, { y: 6 }, { y: 8 }); __go(230)`); const cam = await ev(`maze.cam`); await ev(`maze.plats = []; maze.me.vy = CL_SPRING; let c0 = maze.cam; window.__down = false; for (let i = 0; i < 60; i++) { updateMaze(1); if (maze.cam < c0) window.__down = true; c0 = maze.cam; }`);
  t.check('climb: the view goes up with you and never down, and the lava with it', cam > 4 && !(await ev(`window.__down`)) && (await ev(`maze.lava >= maze.cam - 0.31`)), cam);
  await ev(`__set(); maze.plats = []; for (let i = 0; i < 90 && maze.lives > 2; i++) updateMaze(1)`);
  t.check('climb: the lava costs a heart and throws you up', (await ev(`maze.lives`)) === 2 && (await ev(`maze.me.vy > 0.3 && !maze.end`)));
  await ev(`__go(400)`); t.check('climb: without hearts it ends, not the run', (await ev(`maze.end + maze.lives`)) === 'hit0' && (await ev(`state`)) === 'running');
  const lava = await ev(`[0, 4].map((l) => { lap = l; __set(); const a = maze.lava; __go(100); lap = 0; return maze.lava - a; })`);
  t.check('climb: it rises by itself, faster every lap', lava[0] > 1.9 && lava[0] < 2.1 && lava[1] > 3, lava);
  // coins, the top, the clock
  await ev(`__set(); window.__c = coinsRun; maze.coins0 = [{ x: 7.5, y: 2 }, { x: 1, y: 2 }]; __go(30)`);
  t.check('climb: coins are taken on the way', (await ev(`[coinsRun - window.__c, maze.coins, maze.coins0.length].join()`)) === '1,1,1');
  await ev(`delete ach.climb; stats.climbs = 0; __set({ y: 70, kind: 'goal', w: 15 }); window.__b = stats.bonus; Object.assign(maze.me, { y: 69 }); maze.top = 69; maze.cam = 65; maze.lava = 60; __go(60)`);
  t.check('climb: the top clears it (+250, 25 coins, "Escalador")', (await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.climbs, !!__dp.ach.climb, maze.me.y].join()`)) === 'clear,256,25,1,true,70', await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.climbs, maze.me.y].join()`));
  await ev(`__set(); maze.t = 0.5; updateMaze(1)`); t.check('climb: it also ends when the time is up', (await ev(`maze.end`)) === 'time');
  // whole climbs, with a player that goes for the next platform within reach
  const bots = await ev(`(() => { const out = []; for (let s = 0; s < 40; s++) { runSeed = s; lap = s % 5; startClimb(); maze.intro = 0; const e = maze.me; let to = null, n = 0; while (!maze.outro && n++ < 2500) { if (e.sq > 7 || !to) { const h = e.vy * e.vy / 2 / CL_G; to = maze.plats.filter((p) => p.main && p.y > e.y + 0.3 && p.y < e.y + h - 0.05 && !(p.gone > 40) && Math.abs(clX(p) - e.x) < CL_SPEED * (e.vy / CL_G + Math.sqrt(2 * (h - p.y + e.y) / CL_G)) + p.w / 2).pop() || maze.plats.filter((p) => p.main && p.y <= e.y + 0.1).pop(); } const d = clX(to) - e.x; maze.dir = Math.abs(d) < 0.15 ? 0 : Math.sign(d); updateMaze(1); } if (maze.end !== 'clear' || maze.lives < 3 || maze.pts > 1000) out.push([s, maze.end, maze.top, maze.pts]); } lap = 0; return out; })()`);
  t.check('climb: 40 of them, on laps 1 to 5, can be climbed without a burn', bots.length === 0, bots);
  await ev(`startClimb(); maze.intro = 0; endMaze('time'); update = window.__up; maze.outro = 5`); await chrome.waitFor(`!maze`, 3000, 10);
  t.check('climb: and the run goes on, protected', await ev(`state === 'running' && P.inv > 0 && obstacles.length === 0`));
  for (const [w, h] of [[1000, 560], [640, 360], [568, 320]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    await ev(`startClimb()`); await sleep(120);
    const clash = await ev(`(() => { const T = __dp.textBoxes, bad = []; T.forEach((p, i) => { if (p.x < 0 || p.x + p.w > __dp.W || p.y + p.h > __dp.H) bad.push(p.t); T.slice(i + 1).forEach((q) => { if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) bad.push(p.t + ' / ' + q.t); }); }); return bad; })()`);
    t.check(`climb ${w}x${h}: the texts fit and do not overlap`, clash.length === 0, clash);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  for (let z = 0; z < 5; z++) { await ev(`biome = biomePrev = ${z}; startClimb(); maze.intro = 0; maze.base = maze.me.y = ${z * 16}; maze.plats.forEach((p, i) => { if (i % 3 === 0) p.gone = 130; if (p.kind === 'spring') p.sprung = 14; })`); await sleep(80); }   // (a drawing error would show up at the end: no JavaScript errors)
  await click('pause-btn'); await click('home'); await sleep(200); await startRun('dino');
  t.check('climb: leaving to the menu forgets it', (await ev(`maze`)) === null);
  await ev(`clearInterval(window.__clr)`);
  }

  {
  /* ---- bonus stage: the dig ---- */
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off&stage=dig', 1400);
  await startRun('dino'); await noObstacles(); await grounded();
  await ev(`score = 2995; zoneNo = 1; bossZone = 1; boss = { zone: 'snow' }`);
  t.check('dig: a boss opens it', (await chrome.waitFor(`!!maze`, 4000, 10)) && (await ev(`maze.kind + maze.lives + maze.mole`)) === 'dig3null');
  await sleep(120);
  t.check('dig: it says how to play', (await ev(`__dp.textBoxes.some((b) => b.t === 'Fase especial!')`)) && (await ev(`__dp.textBoxes.some((b) => /14 fósiles/.test(b.t))`)) && (await ev(`maze.t`)) === 2400);
  // the ground: rocks apart from each other (so there is a way to every cell), 14 fossils and 6 coins in the earth
  const grounds = await ev(`(() => { let bad = 0, few = 99, many = 0; const seen = new Set(); for (let s = 0; s < 1000; s++) for (const h of [0, 9]) { const m = makeDig(courseRand(s, 3), h), f = Object.entries(m.food); seen.add(JSON.stringify(m)); if (h) many = Math.max(many, m.rocks.length); else few = Math.min(few, m.rocks.length);
    if (f.filter((x) => x[1] === 'bone').length !== 14 || f.filter((x) => x[1] === 'coin').length !== 6) bad++; if (f.some(([k]) => m.rocks.some((o) => o.y * DG_COLS + o.x === +k) || k < DG_COLS || k >= DG_COLS * DG_ROWS)) bad++; if (!m.open[0].every(Boolean) || m.open.slice(1).flat().some(Boolean)) bad++;
    m.rocks.forEach((a, i) => m.rocks.slice(i + 1).forEach((b) => { if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) < 2) bad++; })); if (m.rocks.some((o) => o.y < 1 || o.y > DG_ROWS - 2)) bad++; } return [bad, few, many, seen.size]; })()`);
  t.check('dig: 2000 grounds, never a rock against another; varied, and with more rocks in later laps', grounds[0] === 0 && grounds[1] >= 8 && grounds[2] === 13 && grounds[3] === 2000, grounds);
  t.check('dig: the ground comes from the seed of the run (duels)', await ev(`(() => { const s0 = runSeed, at = (s) => { runSeed = s; startDig(); return JSON.stringify([maze.food, maze.rocks]); }; const ok = at(8) === at(8) && at(8) !== at(9); runSeed = s0; return ok; })()`));
  const key = (code, up) => ev(`document.dispatchEvent(new KeyboardEvent('key${up ? 'up' : 'down'}', { code: '${code}', bubbles: true, cancelable: true }))`);
  const at = () => ev(`maze.me.x + ',' + maze.me.y`);
  // step by step from here on (the loop is stopped). __dig: a ground with these rocks and things only
  await ev(`muted = true; window.__up = update; update = () => 0; window.__go = (n) => { for (let i = 0; i < n && maze && !maze.outro; i++) updateMaze(1); };
    window.__dig = (rocks = [], food = {}, x = 8, y = 0) => { startDig(); maze.intro = 0; maze.food = food; maze.mole = null; maze.rocks = rocks.map(([x, y]) => ({ x, y, shake: 0, fall: false, gone: 0 })); maze.me.x = x; maze.me.y = y; maze.open[y][x] = true; }`);
  await ev(`__dig(); __go(20)`); t.check('dig: it waits until you say where to go', (await at()) === '8,0');
  await key('ArrowRight'); await ev(`__go(1)`); await key('ArrowRight', true); await ev(`__go(60)`);
  t.check('dig: a short press is one cell', (await at()) === '9,0', await at());
  await key('ArrowDown'); await ev(`__go(40)`); const deep = await ev(`maze.me.y + maze.me.p`); await key('ArrowDown', true); await ev(`__go(60)`);
  t.check('dig: held down it goes on digging, and stops on a cell when let go', Math.abs(deep - 2.2) < 0.01 && (await at()) === '9,3' && (await ev(`maze.open[1][9] && maze.open[3][9] && !maze.open[4][9]`)), [deep, await at()]);
  await key('ArrowUp'); await ev(`__go(25)`); await key('ArrowUp', true); t.check('dig: a tunnel is quicker than earth', (await at()) === '9,0', await at());
  await ev(`__go(20)`); await key('KeyS'); await ev(`__go(5)`); await key('KeyW'); await ev(`__go(9)`); await key('KeyW', true); await key('KeyS', true);
  t.check('dig: half way into a cell you can turn back', (await at()) === '9,0' && (await ev(`!maze.me.dy`)), await at());
  await ev(`__dig([[9, 1]], {}, 8, 1)`); await key('ArrowRight'); await ev(`__go(40)`); t.check('dig: a rock is in the way', (await at()) === '8,1'); await key('ArrowLeft'); await ev(`__go(300)`); t.check('dig: and so is the edge', (await at()) === '0,1');
  await ev(`setPaused(true); setPaused(false)`); t.check('dig: a pause lets go of the key', (await ev(`maze.dir`)) === null);
  // touch: swipe and hold
  const point = (n, x, y) => ev(`document.getElementById('game').dispatchEvent(new PointerEvent('${n}', { clientX: ${x}, clientY: ${y}, buttons: 1, bubbles: true }))`);
  await ev(`__dig()`); await point('pointerdown', 300, 300); await point('pointermove', 304, 330); await ev(`__go(40)`); const held = await ev(`maze.me.y`); await point('pointermove', 340, 332); await ev(`__go(40)`); const turned = await at(); await point('pointerup', 340, 332); await ev(`__go(40)`);
  t.check('dig: swipe and hold to go on, turn without lifting, let go to stop', held === 2 && turned.split(',')[1] === '3' && Number(turned.split(',')[0]) >= 9 && (await ev(`maze.dir`)) === null && (await ev(`!maze.me.dx && !maze.me.dy`)), [held, turned, await at()]);
  await ev(`__dig()`); await point('pointerdown', 300, 300); await point('pointermove', 330, 300); await point('pointerup', 330, 300); await ev(`__go(60)`); t.check('dig: a quick swipe is one cell', (await at()) === '9,0');
  // rocks
  await ev(`__dig([[5, 2]], {}, 8, 3); __go(100)`); t.check('dig: with earth below, a rock stays', (await ev(`maze.rocks.length === 1 && !maze.rocks[0].shake`)));
  const fell = await ev(`(() => { maze.open[3][5] = maze.open[4][5] = maze.open[5][5] = true; __go(20); const o = maze.rocks[0], a = o.shake > 0 && !o.fall && o.y === 2; __go(30); const b = o.fall && o.y > 2; __go(40); return [a, b, maze.open[2][5], o.y, maze.rocks.length, maze.lives].join(); })()`);
  t.check('dig: without it, it shakes, falls to the end of the tunnel and breaks', fell === 'true,true,true,5,0,3', fell);
  const crush = await ev(`(() => { __dig([[8, 2]], {}, 8, 3); __go(38); const a = maze.lives; __go(20); const b = [a, maze.lives, maze.safe > 0, maze.rocks.length < 1 || maze.rocks[0].gone > 0, maze.end]; return b.join(); })()`);
  t.check('dig: staying under it costs a heart, after a warning', crush === '3,2,true,true,', crush);
  t.check('dig: moving aside in time saves you', await ev(`(() => { __dig([[8, 2]], {}, 8, 3); __go(15); maze.next = [1, 0]; __go(80); return maze.lives === 3 && maze.rocks.length === 0; })()`));
  t.check('dig: after a hit, a moment of protection', await ev(`(() => { __dig([[8, 2]], {}, 8, 3); maze.safe = 200; __go(80); return maze.lives === 3; })()`));
  await ev(`__dig([[8, 2]], {}, 8, 3); maze.lives = 1; __go(80)`); t.check('dig: without hearts it ends, not the run', (await ev(`maze.end + maze.lives`)) === 'hit0' && (await ev(`state`)) === 'running');
  // the mole
  t.check('dig: a mole comes from the second lap on, along a row without rocks', await ev(`(() => { const s0 = runSeed, rows = new Set(); let ok = true; lap = 1; for (let s = 0; s < 500; s++) { runSeed = s; startDig(); rows.add(maze.mole.y); ok = ok && maze.mole.warn > DG_WARN && !maze.rocks.some((o) => o.y === maze.mole.y); } lap = 0; runSeed = s0; return ok && rows.size > 5; })()`));
  const mole = await ev(`(() => { __dig([[3, 3]], { [4 * DG_COLS + 5]: 'bone' }, 8, 0); maze.mole = { dir: 1, y: 4, x: -1, warn: 20 }; __go(15); const a = maze.mole.x; __go(120); return [a, maze.open[4][2], maze.open[4][5], !!maze.food[4 * DG_COLS + 5], maze.rocks.length ? maze.rocks[0].shake > 0 : 'fell', maze.lives].join(); })()`);
  t.check('dig: it warns, digs its way round the fossils and leaves rocks without support', mole === '-1,true,false,true,true,3' || mole === '-1,true,false,true,fell,3', mole);
  t.check('dig: touching it costs a heart', await ev(`(() => { __dig([], {}, 8, 4); maze.mole = { dir: 1, y: 4, x: 5, warn: 0 }; __go(60); return maze.lives === 2; })()`));
  const squash = await ev(`(() => { __dig([[8, 1]], {}, 2, 0); maze.open[2][8] = maze.open[3][8] = maze.open[4][8] = true; Object.assign(maze.rocks[0], { fall: true, y0: 1, y: 2.5 }); const m = maze.mole = { dir: 1, y: 4, x: 7.6, warn: 0 }; const p = maze.pts; __go(20); return [maze.pts - p, maze.mole !== m, maze.lives].join(); })()`);
  t.check('dig: a rock on it gives 50 points', squash === '50,true,3', squash);
  // things, the end, the clock
  await ev(`__dig([], { [DG_COLS + 8]: 'coin', [2 * DG_COLS + 8]: 'bone', [3 * DG_COLS + 8]: 'bone' }); window.__c = coinsRun; maze.dir = [0, 1]; __go(42)`);
  t.check('dig: coins (10 points) and fossils (25) are taken on the way', (await ev(`[maze.pts, maze.n, coinsRun - window.__c, maze.coins, Object.keys(maze.food).length].join()`)) === '35,1,1,1,1', await ev(`[maze.pts, maze.n, maze.coins].join()`));
  await ev(`delete ach.dig; stats.digs = 0; __dig([], { [DG_COLS + 8]: 'bone' }); maze.n = 13; window.__b = stats.bonus; maze.dir = [0, 1]; __go(40)`);
  t.check('dig: the last fossil clears it (+250, 25 coins, "Paleontólogo")', (await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.digs, !!__dp.ach.dig].join()`)) === 'clear,275,25,1,true', await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.digs].join()`));
  await ev(`__dig(); maze.t = 0.5; updateMaze(1)`); t.check('dig: it also ends when the time is up', (await ev(`maze.end`)) === 'time');
  // whole digs, with a player that goes for the nearest fossil and keeps clear of rocks and moles
  const bots = await ev(`(() => { const out = [], s0 = runSeed, K = (x, y) => y * DG_COLS + x;
    const danger = (x, y) => maze.rocks.some((o) => { if (o.gone || !(o.shake || o.fall) || o.x !== x || y < Math.floor(o.y)) return false; for (let q = Math.floor(o.y) + 1; q < y; q++) if (!maze.open[q][x]) return false; return true; }) || (maze.mole && maze.mole.warn < 30 && maze.mole.y === y && (maze.mole.warn > 0 ? (maze.mole.dir > 0 ? x < 4 : x > DG_COLS - 5) : Math.abs(maze.mole.x + maze.mole.dir - x) < 3));
    for (let s = 0; s < 40; s++) { runSeed = s; lap = s % 5; startDig(); maze.intro = 0; const e = maze.me; let n = 0, last = '';
      while (!maze.outro && n++ < 2500) { const x0 = e.x + e.dx, y0 = e.y + e.dy, still = !e.dx && !e.dy, id = x0 + ',' + y0;
        if (still || e.p > 0.6 && last !== id) { last = id; const flee = danger(x0, y0), D = { [K(x0, y0)]: 0 }, F = {}, Q = [[0, x0, y0]]; let g = null;
          while (Q.length) { Q.sort((a, b) => a[0] - b[0]); const [d, x, y] = Q.shift(); if (d > D[K(x, y)]) continue; if (flee ? !danger(x, y) : maze.food[K(x, y)] === 'bone' && (x !== x0 || y !== y0)) { g = [x, y]; break; }
            for (const [a, b] of MZ_DIRS) { const X = x + a, Y = y + b; if (!dgIn(X, Y) || dgRock(X, Y) || !flee && danger(X, Y)) continue; const c = d + (maze.open[Y][X] ? 1 / DG_WALK : 1 / DG_DIG); if (D[K(X, Y)] === undefined || c < D[K(X, Y)] - 1e-9) { D[K(X, Y)] = c; F[K(X, Y)] = [x, y]; Q.push([c, X, Y]); } } }
          maze.next = maze.dir = null; if (g) { while (F[K(...g)][0] !== x0 || F[K(...g)][1] !== y0) g = F[K(...g)]; maze.dir = [g[0] - x0, g[1] - y0]; } }
        updateMaze(1); }
      if (maze.end !== 'clear' || maze.lives < 3 || maze.pts > 1000) out.push([s, maze.end, maze.lives, maze.n, maze.pts]); } lap = 0; runSeed = s0; return out; })()`);
  t.check('dig: 40 of them, on laps 1 to 5, can be cleared without a hit', bots.length === 0, bots);
  await ev(`startDig(); maze.intro = 0; endMaze('time'); update = window.__up; maze.outro = 5`); await chrome.waitFor(`!maze`, 3000, 10);
  t.check('dig: and the run goes on, protected', await ev(`state === 'running' && P.inv > 0 && obstacles.length === 0`));
  for (const [w, h] of [[1000, 560], [640, 360], [568, 320]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    await ev(`startDig()`); await sleep(120);
    const clash = await ev(`(() => { const T = __dp.textBoxes, bad = []; T.forEach((p, i) => { if (p.x < 0 || p.x + p.w > __dp.W || p.y + p.h > __dp.H) bad.push(p.t); T.slice(i + 1).forEach((q) => { if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) bad.push(p.t + ' / ' + q.t); }); }); return bad; })()`);
    t.check(`dig ${w}x${h}: the texts fit and do not overlap`, clash.length === 0, clash);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  for (let z = 0; z < 5; z++) { await ev(`lap = 1; biome = biomePrev = ${z}; startDig(); maze.intro = 0; maze.mole.warn = ${z % 2 ? 40 : 1}; maze.rocks[0].gone = 2; maze.rocks[1].shake = 1; maze.dir = [0, 1]; lap = 0`); await sleep(80); }   // (a drawing error would show up at the end: no JavaScript errors)
  await click('pause-btn'); await click('home'); await sleep(200); await startRun('dino');
  t.check('dig: leaving to the menu forgets it', (await ev(`maze`)) === null);
  await ev(`clearInterval(window.__clr)`);
  }

  {
  /* ---- bonus stage: the rain of eggs ---- */
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off&stage=eggs', 1400);
  await startRun('dino'); await noObstacles(); await grounded();
  await ev(`score = 2995; zoneNo = 1; bossZone = 1; boss = { zone: 'snow' }`);
  t.check('eggs: a boss opens it', (await chrome.waitFor(`!!maze`, 4000, 10)) && (await ev(`maze.kind + maze.lives`)) === 'eggs3');
  await sleep(120);
  t.check('eggs: it says how to play, and nothing falls meanwhile', (await ev(`__dp.textBoxes.some((b) => b.t === 'Fase especial!')`)) && (await ev(`__dp.textBoxes.some((b) => /nidos/.test(b.t))`)) && (await ev(`maze.t === 2400 && maze.clock === 0 && maze.air.length === 0`)));
  // what falls: plenty of eggs, each one within reach of the last, rocks from the start on and more of them in later laps
  const rains = await ev(`(() => { let bad = 0, few = 99, r0 = 0, r9 = 0; const seen = new Set(); for (let s = 0; s < 1000; s++) for (const h of [0, 9]) { const l = makeEggs(courseRand(s, 3), h), e = l.filter((o) => o.hen !== undefined), rocks = l.filter((o) => o.kind === 'rock'); seen.add(JSON.stringify(l)); few = Math.min(few, e.length); if (h) r9 += rocks.length; else r0 += rocks.length;
    if (l.some((o, i) => i && o.at < l[i - 1].at || o.at < 40 || o.at > 2340 || o.x < 2 || o.x > EG_COLS - 2) || !l.some((o) => o.kind === 'coin')) bad++;
    e.forEach((o, i) => { if (o.x !== EG_HENS[o.hen]) bad++; if (i && (o.hen === e[i - 1].hen || Math.abs(o.x - e[i - 1].x) - 1.8 > EG_SPEED * (o.at - e[i - 1].at))) bad++; }); } return [bad, few, r0 / 1000, r9 / 1000, seen.size]; })()`);
  t.check('eggs: 2000 rains, with eggs to spare and never one out of reach of the last; more rocks in later laps', rains[0] === 0 && rains[1] >= 38 && rains[2] > 12 && rains[3] > rains[2] * 1.3 && rains[4] === 2000, rains);
  t.check('eggs: the rain comes from the seed of the run (duels)', await ev(`(() => { const s0 = runSeed, at = (s) => { runSeed = s; startEggs(); return JSON.stringify(maze.list); }; const ok = at(8) === at(8) && at(8) !== at(9); runSeed = s0; return ok; })()`));
  const key = (code, up) => ev(`document.dispatchEvent(new KeyboardEvent('key${up ? 'up' : 'down'}', { code: '${code}', bubbles: true, cancelable: true }))`);
  // step by step from here on (the loop is stopped). __rain: only these things fall
  await ev(`muted = true; window.__up = update; update = () => 0; window.__go = (n) => { for (let i = 0; i < n && maze && !maze.outro; i++) updateMaze(1); };
    window.__rain = (...air) => { startEggs(); maze.intro = 0; maze.list = []; maze.air = air.map(([kind, x, y]) => ({ kind, x, y, v: 0.1, up: true })); }`);
  await ev(`__rain()`); await key('ArrowRight'); await ev(`__go(10)`); const x1 = await ev(`maze.me.x`); await key('ArrowRight', true); await ev(`__go(10)`);
  t.check('eggs: it moves while the key is down', Math.abs(x1 - 10) < 0.01 && (await ev(`maze.me.x`)) === x1, x1);
  await key('KeyA'); await ev(`__go(200)`); t.check('eggs: the edges stop it', (await ev(`maze.me.x`)) === 0.5); await ev(`setPaused(true); setPaused(false)`); t.check('eggs: a pause lets go of the key', (await ev(`maze.dir`)) === 0);
  await ev(`__rain(); (() => { const c = document.getElementById('game'); [[300, 300], [270, 310], [240, 330]].forEach(([x, y], i) => c.dispatchEvent(new PointerEvent(i ? 'pointermove' : 'pointerdown', { clientX: x, clientY: y, buttons: 1, bubbles: true }))); })()`);
  await ev(`__go(1)`); const x2 = await ev(`maze.me.x`); await ev(`__go(40)`); const want = await ev(`8.5 - 60 * 1.4 * W / innerWidth / egCell()`);
  t.check('eggs: it follows the finger sideways, not in one jump', x2 < 8.5 && x2 > 8.1 && Math.abs((await ev(`maze.me.x`)) - want) < 0.01, [x2, want]);
  // catching
  await ev(`__rain(['egg', 8.5, 3], ['egg', 9.4, 3.5], ['egg', 10, 3], ['gold', 8, 4]); __go(60)`);
  t.check('eggs: those over the basket are caught (a golden one is three), the others break; none counts yet', (await ev(`[maze.held, maze.n, maze.pts, maze.air.length, maze.lives].join()`)) === '5,0,0,0,3' && (await ev(`maze.splats.length`)) === 1, await ev(`[maze.held, maze.n, maze.pts, maze.air.length, maze.lives].join()`));
  await ev(`maze.dir = 1; __go(60)`);
  t.check('eggs: in the nest they count, 15 points each', (await ev(`[maze.held, maze.n, maze.right, maze.pts].join()`)) === '0,5,5,75');
  await ev(`__rain(...Array.from({ length: 10 }, (_, i) => ['egg', 8.5, 3 + i])); __go(140)`);
  t.check('eggs: the basket holds 8', (await ev(`maze.held`)) === 8 && (await ev(`maze.splats.length`)) === 2);
  await ev(`window.__c = coinsRun; __rain(['coin', 8.5, 3], ['coin', 12, 3]); __go(40)`);
  t.check('eggs: coins are caught too', (await ev(`[coinsRun - window.__c, maze.coins, maze.pts, maze.held, maze.splats.length].join()`)) === '1,1,10,0,0');
  // rocks
  await ev(`__rain(['rock', 8.5, 4], ['rock', 8.5, 5]); maze.held = 6; __go(60)`);
  t.check('eggs: a rock costs a heart and the basket, and then a moment of protection', (await ev(`[maze.lives, maze.held, maze.n, maze.end].join()`)) === '2,0,0,' && (await ev(`maze.splats.length`)) === 6, await ev(`[maze.lives, maze.held].join()`));
  await ev(`__rain(['rock', 9.4, 4]); maze.held = 6; __go(60)`); t.check('eggs: beside you it does nothing', (await ev(`[maze.lives, maze.held, maze.air.length].join()`)) === '3,6,0');
  await ev(`__rain(['rock', 8.5, 4]); maze.lives = 1; __go(60)`); t.check('eggs: without hearts it ends, not the run', (await ev(`maze.end + maze.lives`)) === 'hit0' && (await ev(`state`)) === 'running');
  await ev(`__rain(); maze.list = [{ kind: 'rock', at: 3, x: 3, v: 0.08 }, { kind: 'egg', at: 5, hen: 1, x: EG_HENS[1], v: 0.06 }, { kind: 'egg', at: 500, hen: 1, x: 5, v: 0.06 }]; __go(6)`);
  t.check('eggs: each thing falls at its time, rocks from above the picture', await ev(`maze.air.length === 2 && maze.list.length === 1 && maze.air[0].y > EG_TOP + 1 && maze.air[1].y < EG_TOP && maze.air[1].y > EG_TOP - 0.3`));
  // the end, the clock
  await ev(`delete ach.eggs; stats.eggs = 0; __rain(); maze.n = 20; maze.held = 4; maze.me.x = 2; maze.dir = -1; window.__b = stats.bonus; __go(20)`);
  t.check('eggs: 24 in the nests clear it (+250, 25 coins, "Granjero")', (await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.eggs, !!__dp.ach.eggs, maze.right].join()`)) === 'clear,310,25,1,true,0', await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.eggs, maze.right].join()`));
  await ev(`__rain(); maze.t = 0.5; updateMaze(1)`); t.check('eggs: it also ends when the time is up', (await ev(`maze.end`)) === 'time');
  // whole rains, with a player that goes for the next egg, steps aside from rocks and empties the basket at 6
  const bots = await ev(`(() => { const out = [], s0 = runSeed; for (let s = 0; s < 40; s++) { runSeed = s; lap = s % 5; startEggs(); maze.intro = 0; const e = maze.me; let to = 8.5, n = 0;
    while (!maze.outro && n++ < 2500) { const egg = maze.air.filter((a) => a.kind !== 'rock' && a.y > EG_LINE).map((a) => ({ x: a.x, T: (a.y - EG_LINE) / a.v })).filter((a) => Math.abs(a.x - e.x) - 0.9 < EG_SPEED * a.T).sort((a, b) => a.T - b.T)[0], nest = e.x < 8.5 ? 0.9 : 16.1;
      if (maze.held >= Math.min(6, EG_GOAL - maze.n)) to = nest; else if (egg) to = egg.x; else if (maze.held > 2) to = nest;
      maze.air.filter((a) => a.kind === 'rock' && a.y > 0).forEach((o) => { const T = (o.y - EG_LINE - 0.3) / o.v; if (T < 40 && Math.abs(o.x - to) < 1.1 && T < Math.abs(to - e.x) / EG_SPEED + 12) to = o.x + (e.x < o.x ? -1.2 : 1.2); else if (T < 14 && (o.x - e.x) * (o.x - to) < 0) to = e.x + (Math.abs(o.x - e.x) < 1 ? Math.sign(e.x - o.x) : 0); });
      maze.dir = Math.abs(to - e.x) < 0.12 ? 0 : Math.sign(to - e.x); updateMaze(1); }
    if (maze.end !== 'clear' || maze.lives < 3 || maze.pts > 1000) out.push([s, maze.end, maze.lives, maze.n, maze.pts]); } lap = 0; runSeed = s0; return out; })()`);
  t.check('eggs: 40 of them, on laps 1 to 5, can be cleared without a hit', bots.length === 0, bots);
  t.check('stages: what they give is left out of the speed; a new run starts again from zero', await ev(`(() => { const a = calmPts, s = score; mzScore(100); const ok = calmPts === a + 100 && score === s + 100 && a > 0; reset(); const zero = calmPts === 0 && speed === START_SPEED; state = 'running'; return ok && zero; })()`));
  await ev(`startEggs(); maze.intro = 0; endMaze('time'); update = window.__up; maze.outro = 5`); await chrome.waitFor(`!maze`, 3000, 10);
  t.check('eggs: and the run goes on, protected', await ev(`state === 'running' && P.inv > 0 && obstacles.length === 0`));
  for (const [w, h] of [[1000, 560], [640, 360], [568, 320]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    await ev(`startEggs()`); await sleep(120);
    const clash = await ev(`(() => { const T = __dp.textBoxes, bad = []; T.forEach((p, i) => { if (p.x < 0 || p.x + p.w > __dp.W || p.y + p.h > __dp.H) bad.push(p.t); T.slice(i + 1).forEach((q) => { if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) bad.push(p.t + ' / ' + q.t); }); }); return bad; })()`);
    t.check(`eggs ${w}x${h}: the texts fit and do not overlap`, clash.length === 0, clash);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  for (let z = 0; z < 5; z++) { await ev(`biome = biomePrev = ${z}; startEggs(); maze.intro = 0; maze.clock = 380; maze.held = 8; maze.n = 20; maze.right = 9; maze.splats = [{ x: 4, t: 30 }]; maze.air = ['egg', 'gold', 'rock', 'coin'].map((kind, i) => ({ kind, x: 3 + i * 3, y: 5, v: 0.05, up: true }))`); await sleep(80); }   // (a drawing error would show up at the end: no JavaScript errors)
  await click('pause-btn'); await click('home'); await sleep(200); await startRun('dino');
  t.check('eggs: leaving to the menu forgets it', (await ev(`maze`)) === null);
  await ev(`clearInterval(window.__clr)`);
  }

  {
  /* ---- bonus stage: the pairs ---- */
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off&stage=memo', 1400);
  await startRun('dino'); await noObstacles(); await grounded();
  await ev(`score = 2995; zoneNo = 1; bossZone = 1; boss = { zone: 'snow' }`);
  t.check('pairs: a boss opens it', (await chrome.waitFor(`!!maze`, 4000, 10)) && (await ev(`[maze.kind, maze.cards.length, maze.pairs, maze.found].join()`)) === 'memo,16,8,0');
  await sleep(120);
  t.check('pairs: it says how to play, with the cards face down', (await ev(`['Fase especial!', 'Parejas', 'Encuentra las 8 parejas'].every((x) => __dp.textBoxes.some((b) => b.t === x))`)) && (await ev(`maze.t === 2400 && maze.cards.every((c) => c.k === 0)`)));
  const decks = await ev(`(() => { let bad = 0, halves = 0; const seen = new Set(); for (let s = 0; s < 3000; s++) for (const n of [8, 9]) { const d = makeDeck(courseRand(s, 3), n), by = {}; d.forEach((c) => { (by[c.f] = by[c.f] || []).push(c.c); }); seen.add(d.map((c) => c.f).join()); if (d.length !== 2 * n || Object.keys(by).length !== n || Object.values(by).some((v) => v.length !== 2 || v[0] !== v[1]) || new Set(d.map((c) => c.c)).size !== n || d.some((c) => !ANIMALS[c.f] || !MM_COLORS[c.c])) bad++; if (new Set(d.slice(0, n).map((c) => c.f)).size === n) halves++; } return [bad, seen.size, halves]; })()`);
  t.check('pairs: 6000 decks with every animal exactly twice, each with its own colour; varied and shuffled', decks[0] === 0 && decks[1] === 6000 && decks[2] < 300, decks);
  t.check('pairs: the cards come from the seed of the run (duels), and so do the swaps', await ev(`(() => { const s0 = runSeed, at = (s) => { runSeed = s; lap = 2; startMemo(); maze.intro = 0; maze.peek = 0; mmFlip(0); mmFlip(maze.cards.findIndex((c) => c.f !== maze.cards[0].f)); for (let i = 0; i < 60; i++) updateMemo(1); lap = 0; return maze.cards.map((c) => c.f).join(); }; const ok = at(8) === at(8) && new Set([1, 2, 3, 4, 5].map(at)).size === 5; runSeed = s0; return ok; })()`));
  const key = (code) => ev(`document.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true, cancelable: true }))`);
  // step by step from here on (the loop is stopped). __two: the places of a pair still to find; __miss: turns over two different ones
  await ev(`muted = true; window.__up = update; update = () => 0; window.__go = (n) => { for (let i = 0; i < n; i++) updateMaze(1); };
    window.__new = (l = 0, peek = 0) => { lap = l; startMemo(); lap = l; maze.intro = 0; if (!peek) maze.peek = 0; }; window.__two = () => { const a = maze.cards.findIndex((c) => !c.done); return [a, maze.cards.findIndex((c, i) => i !== a && c.f === maze.cards[a].f)]; };
    window.__other = (a) => maze.cards.findIndex((c) => !c.done && c.f !== maze.cards[a].f); window.__miss = () => { const [a] = __two(), b = __other(a); mmFlip(a); mmFlip(b); return [a, b]; }; window.__faces = () => maze.cards.map((c) => c.f).join(); 1`);
  const peek = await ev(`(() => { __new(0, 1); __go(20); const up = maze.cards.every((c) => c.k === 1), t0 = maze.t; mmFlip(0); const no = maze.open.length === 0; __go(MM_PEEK - 19); __go(MM_TURN); return [up, no, maze.cards.every((c) => c.k === 0), t0 === 2400 && maze.t >= 2400 - MM_TURN - 2].join(); })()`);
  t.check('pairs: first you see them all for a moment, without the clock or taps', peek === 'true,true,true,true', peek);
  const pair = await ev(`(() => { __new(); const [a, b] = __two(), c0 = coinsRun; mmFlip(a); __go(10); const one = maze.cards[a].k === 1 && maze.cards[b].k === 0; mmFlip(a); const same = maze.open.length === 1; mmFlip(b); __go(200); return [one, same, maze.found, maze.pts, maze.coins, coinsRun - c0, maze.miss, maze.cards[a].k + maze.cards[b].k, maze.cards.filter((c) => c.k > 0).length].join(); })()`);
  t.check('pairs: two alike stay up (50 points and a coin); the same card twice does not count', pair === 'true,true,1,50,1,1,0,2,2', pair);
  const miss = await ev(`(() => { __new(); const f = __faces(), [a, b] = __miss(); __go(20); const up = maze.cards[a].k === 1 && maze.cards[b].k === 1; __go(MM_LOOK); return [up, maze.cards.every((c) => c.k === 0), maze.open.length, maze.miss, maze.pts, maze.end, __faces() === f].join(); })()`);
  t.check('pairs: two different ones go back after a moment, and nothing else happens in the first lap', miss === 'true,true,0,1,0,,true', miss);
  t.check('pairs: no need to wait: turning over another one sends them back', await ev(`(() => { __new(); const [a, b] = __miss(); __go(5); const c = maze.cards.findIndex((_, i) => i !== a && i !== b); mmFlip(c); return maze.open.join() === String(c) && maze.miss === 1 && maze.wait === 0; })()`));
  t.check('pairs: ...even one of those two', await ev(`(() => { __new(); const [a] = __miss(); mmFlip(a); return maze.open.join() === String(a) && maze.miss === 1; })()`));
  // later laps: one more pair, a shorter first look, and swaps after a miss
  t.check('pairs: from the second lap there are 9, in three rows, and a shorter first look', (await ev(`[0, 1, 3].map((l) => { __new(l, 1); return [maze.pairs, maze.rows, mmCols(), maze.peek].join('/'); }).join()`)) === '8/2/8/130,9/3/6/115,9/3/6/85');
  const swap = await ev(`(() => { let ok = true; const when = [1, 2].map((l) => { let out = ''; for (let s = 0; s < 30; s++) { runSeed = s; __new(l); out = ''; for (let k = 0; k < 4; k++) { const f = maze.cards.slice(), [a, b] = __miss(); __go(MM_LOOK); const w = maze.swap, moved = maze.cards.map((c, i) => (c !== f[i] ? i : -1)).filter((i) => i >= 0); out += w ? 1 : 0;
    ok = ok && (w ? moved.length === 2 && moved.includes(w.a) && moved.includes(w.b) && f[w.a].f !== f[w.b].f : moved.length === 0); if (w) { const t0 = maze.t; mmFlip(0); ok = ok && maze.open.length === 0; __go(MM_SWAP + 1); ok = ok && !maze.swap && t0 - maze.t <= 1; } } } return out; }); lap = 0; return [ok, ...when].join(); })()`);
  t.check('pairs: two cards swap places every other miss in the second lap, and after every miss from the third', swap === 'true,0101,1111', swap);
  t.check('pairs: ...but not the ones already found, nor with a single pair left', await ev(`(() => { let ok = true; for (let s = 0; s < 60; s++) { runSeed = s; __new(2); const two = __two(); two.forEach(mmFlip); __miss(); __go(MM_LOOK); ok = ok && !two.includes(maze.swap.a) && !two.includes(maze.swap.b); } __new(2); while (maze.found < 8) __two().forEach(mmFlip); mmBack(); lap = 0; return ok && !maze.swap; })()`));
  // touch: each card, and nothing around them
  const tapAt = (i, x = 0.5, y = 0.5) => ev(`(() => { const b = mmBox(); document.getElementById('game').dispatchEvent(new PointerEvent('pointerdown', { clientX: (b.x + (${i} % b.n + ${x}) * b.cw) * innerWidth / W, clientY: (b.y + (((${i} / b.n) | 0) + ${y}) * b.ch) * innerHeight / H, bubbles: true })); return maze.open.join(); })()`);
  await ev(`__new()`); const out = [await tapAt(0, -0.3), await tapAt(3, 0.5, -0.3), await tapAt(7, 1.2)].join('');
  t.check('pairs: tapping a card turns it over, but not outside them', out === '' && (await tapAt(3)) === '3' && (await ev(`__new(), 1`)) && (await tapAt(13, 0.1, 0.9)) === '13', out);
  // keys: the frame moves round the edges; space or Enter turns it over
  await ev(`__new()`); await key('ArrowLeft'); const k1 = await ev(`maze.cur`); await key('ArrowDown'); const k2 = await ev(`maze.cur`); await key('KeyD'); const k3 = await ev(`maze.cur`); await key('Space'); const k4 = await ev(`maze.open.join()`); await key('ArrowRight'); await key('Enter');
  t.check('pairs: arrow keys (or WASD) choose a card, and space or Enter turns it over', [k1, k2, k3, k4].join() === '7,15,8,8' && (await ev(`maze.cards[9].done || maze.open.includes(9)`)) && (await ev(`P.h === 0 && !paused`)), [k1, k2, k3, k4]);
  t.check('pairs: holding the key down does not turn anything over again', await ev(`(() => { __new(); const [, b] = __miss(); maze.cur = b; document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true, bubbles: true, cancelable: true })); return maze.open.length === 2 && maze.miss === 0; })()`));
  // the end
  await ev(`delete ach.memo; stats.memos = 0; __new(); window.__b = stats.bonus; for (let i = 0; i < 8; i++) __two().forEach(mmFlip)`);
  t.check('pairs: all of them clear it (+250, 25 coins, "Buena memoria")', (await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.memos, !!__dp.ach.memo, maze.coins].join()`)) === 'clear,650,25,1,true,8', await ev(`[maze.end, maze.pts, stats.bonus - window.__b, stats.memos, maze.coins].join()`));
  await ev(`__new(); maze.t = 0.5; updateMaze(1)`); t.check('pairs: only the clock ends it, not the run', (await ev(`maze.end + state`)) === 'timerunning' && (await ev(`(() => { __new(); for (let i = 0; i < 20; i++) { __miss(); __go(MM_LOOK); } return maze.end === '' && maze.miss === 20; })()`)));
  await ev(`startMemo(); maze.intro = 0; endMaze('time'); update = window.__up; maze.outro = 5`); await chrome.waitFor(`!maze`, 3000, 10);
  t.check('pairs: and the run goes on, protected', await ev(`state === 'running' && P.inv > 0 && obstacles.length === 0`));
  for (const [w, h] of [[1000, 560], [640, 360], [568, 320]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    const clashes = `(() => { const T = __dp.textBoxes, bad = []; T.forEach((p, i) => { if (p.x < 0 || p.x + p.w > __dp.W || p.y + p.h > __dp.H) bad.push(p.t); T.slice(i + 1).forEach((q) => { if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) bad.push(p.t + ' / ' + q.t); }); }); return bad; })()`, clash = [];
    for (const l of [0, 1]) {
      await ev(`lap = ${l}; startMemo(); lap = 0`); await sleep(120); clash.push(...(await ev(clashes)));
      await ev(`maze.intro = 0; maze.found = 8`); await sleep(120); clash.push(...(await ev(clashes)), ...(await ev(`(() => { const b = mmBox(); return b.x >= insetL + 54 && b.x + b.cw * b.n <= W && b.y >= 50 && b.y + b.ch * maze.rows <= H && b.cw >= 58 && b.ch >= 58 ? [] : [JSON.stringify(b)]; })()`)));
    }
    t.check(`pairs ${w}x${h}: the texts fit and do not overlap, and the cards are big enough to tap`, clash.length === 0, clash);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  for (let z = 0; z < 5; z++) { await ev(`lap = 2; biome = biomePrev = ${z}; startMemo(); maze.intro = 0; ${['', 'maze.peek = 0; maze.wait = 40; maze.open = [0, 1]', 'maze.peek = 0; maze.miss = 1; mmBack()', 'maze.peek = 0; __two().forEach(mmFlip)', "endMaze('clear')"][z]}; lap = 0`); await sleep(120); }   // (a drawing error would show up at the end: no JavaScript errors)
  await click('pause-btn'); await click('home'); await sleep(200); await startRun('dino');
  t.check('pairs: leaving to the menu forgets it', (await ev(`maze`)) === null);
  await ev(`clearInterval(window.__clr)`);
  }

  {
  /* ---- to a bonus stage and back: the portal ---- */
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off', 1400);
  await startRun('dino'); await grounded();
  // step by step, with the loop stopped: a boss about to be beaten, which opens a stage (fightAt: as a wave)
  await ev(`window.__up = update; update = () => 0; stageKind = () => 'dig'; window.__go = (n) => { for (let i = 0; i < n; i++) __up(1); };
    window.__boss = () => { reset(); state = 'running'; fightAt = Infinity; perkAt = Infinity; evAt = Infinity; score = 2995; zoneNo = 1; biome = zoneAt(1); bossZone = 1; boss = { zone: 'snow' }; obstacles = [{ type: 'bird', x: 420, dy: -34, w: 42, h: 30, f: 0 }]; items = [{ kind: 'coin', x: PX + 150, dy: -30, w: 14, h: 14 }]; let n = 0; while (!portal && !maze && n++ < 60) __up(1); };
    window.__in = (each) => { let n = 0; while (!maze && state === 'running' && n++ < 400) { if (each) each(n); __up(1); } return n; };
    window.__out = () => { maze.intro = 0; endMaze('time'); let n = 0; while (maze && n++ < 400) __up(1); return n; }; 1`);
  await ev(`__boss(); __go(10); draw()`);
  t.check('portal: a beaten boss opens it on the road ahead, not the stage at once', await ev(`!maze && !portal.out && portal.x > PX + 100 && portal.x < W`));
  t.check('portal: the road clears, and it says where it leads', (await ev(`obstacles.length`)) === 0 && (await ev(`__dp.textBoxes.some((b) => b.t === 'Fase especial: Excavación')`)), await ev(`__dp.textBoxes.map((b) => b.t)`));
  const trip = await ev(`(() => { __boss(); const n0 = spawnN; let busy = 0; const n = __in(() => { busy += obstacles.length + (evt ? 1 : 0); }); return [n > 50 && n < 110, busy, spawnN - n0, state, maze && maze.kind, stageN].join(); })()`);
  t.check('portal: you go in within two seconds, with nothing on the way (nor used up from the course)', trip === 'true,0,0,running,dig,1', trip);
  t.check('portal: jumping or on the rocket, you go in just the same', await ev(`['jump', 'fly'].every((how) => { __boss(); if (how === 'fly') { P.fly = 400; P.flyTo = 110; P.h = 110; } __in(() => { if (how === 'jump' && P.h === 0) { jumpHeld = true; jump(); } }); jumpHeld = false; return !!maze && P.h === 0 && P.fly === 0; })`));
  t.check('portal: the coins on this side can still be taken', await ev(`(() => { __boss(); const c = coinsRun, there = items.length === 1; __in(); return there && coinsRun === c + 1; })()`));
  // the picture closes and opens
  const shut = await ev(`(() => { __boss(); let n = 0; while (!portal.shut && n++ < 200) __up(1); const a = irisShut(), s = score, w = worldX; __go(12); const b = irisShut(), still = score === s && worldX === w; __in(); const c = irisShut(); __go(12); const d = irisShut(); __go(12); return [portal === null, a < 0.01, b > 0.4 && b < 0.6, still, c === 1, d > 0.4 && d < 0.6, irisShut() <= 0].join(); })()`);
  t.check('portal: the picture closes with the run still, and opens on the stage', shut === Array(7).fill('true').join(), shut);
  const dark = () => ev(`(() => { draw(); const p = (x, y) => [...ctx.getImageData(Math.round(x * canvas.width / W), Math.round(y * canvas.height / H), 1, 1).data].slice(0, 3).join(); return [p(W - 6, H - 6), p(PX + 24, GROUND - 24)]; })()`);
  await ev(`__boss(); { let n = 0; while (!portal.shut && n++ < 200) __up(1); } portal.shut = 0.7`);
  const half = await dark(); await ev(`portal.shut = 1`); const full = await dark();
  t.check('portal: it closes around the animal, from the edges', half[0] === '11,8,24' && half[1] !== '11,8,24' && full.every((c) => c === '11,8,24'), [half, full]);
  await ev(`__in(); __go(1)`); const first = await dark(); t.check('portal: ...and the stage starts in the dark too', first.every((c) => c === '11,8,24'), first);
  await ev(`__boss(); { let n = 0; while (!portal.shut && n++ < 200) __up(1); }`);
  await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await ev(`portal.shut = 0.5`); const soft = await dark(); await chrome.send('Emulation.setEmulatedMedia', { features: [] });
  t.check('portal: with reduced motion it is a plain fade', soft[0] !== '11,8,24' && soft[1] !== '11,8,24', soft);
  // the way back
  const back = await ev(`(() => { __boss(); const b = banner.text, bt = banner.t; __in(); maze.intro = 0; endMaze('time'); __go(MZ_OUTRO - 12); const closing = irisShut(); while (maze) __up(1); const s = score, r = [closing > 0.4 && closing < 0.6, portal.out, irisShut() === 1, banner.text === b && banner.t === bt]; __go(PT_OUT - 2); r.push(score === s, obstacles.length === 0); let n = 0; while (portal && n++ < 200) __up(1); r.push(n < 40, score > s, P.inv > 40, irisShut() === 0); return r.join(); })()`);
  t.check('portal: you come out of it, protected; it stays behind and the zone notice was waiting', back === Array(10).fill('true').join(), back);
  t.check('portal: a perk due is offered once you are out', await ev(`(() => { __boss(); perkDue = true; __in(); const a = !perk && perkDue; __out(); const b = !perk; __go(5); const c = !perk; let n = 0; while (!perk && n++ < 100) __up(1); const d = !!perk && !portal; perk = null; showPerk(); return a && b && c && d; })()`));
  t.check('portal: a new run forgets it', await ev(`(() => { __boss(); const a = !!portal; reset(); return a && portal === null; })()`));
  t.check('portal: every stage has a name', await ev(`STAGE_IDS.every((k) => STAGE_NAMES[k])`));
  await startRun('dino'); await ev(`update = window.__up; mazeAt = -Infinity; openPortal(); portal.x = W - 60`); await sleep(100); await click('pause-btn');
  const pt = await ev(`portal.t`); await sleep(250); t.check('portal: the pause stops it', pt > 0 && (await ev(`portal.t`)) === pt);
  await click('resume'); t.check('portal: ...and then it goes on into the stage', await chrome.waitFor(`!!maze`, 5000, 20));
  await click('pause-btn'); await click('home');
  }

  /* ---- surprise events ---- */
  {
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off', 1400);
  await startRun('dino'); await noObstacles(); await grounded();
  const calmRoad = `__dp.o.length = 0; __dp.P.inv = 0;`;
  // when: never in the first lap, nor in the first zone of a lap, nor right after another one, nor next to a boss
  const due = (sc, extra = '') => ev(`(() => { evt = null; boss = null; evZone = -1; evAt = mazeAt = -Infinity; runTime = 500; score = ${sc}; zoneNo = Math.floor(score / 1500); lap = Math.floor(zoneNo / 5); P.fly = 0; ${extra}; maybeEvent(); const k = evt && evt.kind; evt = null; P.fly = 0; evZone = -1; lap = 0; score = 100; zoneNo = 0; biome = 0; return k; })()`);
  t.check('events: none in the first lap or in the first zone of a lap', (await due(3300)) === null && (await due(7900)) === null);
  t.check('events: one can come up in the other zones from lap 2', ['coins', 'moon', 'flock', 'dark'].includes(await due(9400)));
  t.check('events: not at the edges of a zone (boss, zone change)', (await due(9050)) === null && (await due(10000)) === null);
  t.check('events: at least 45 s of running between two, and 10 s after a maze', (await due(9400, 'evAt = 456')) === null && (await due(9400, 'evAt = 454')) !== null && (await due(9400, 'mazeAt = 495')) === null && (await due(9400, 'mazeAt = 489')) !== null);
  t.check('events: not twice in the same zone, nor with a boss or on the rocket', (await due(9400, 'evZone = 6')) === null && (await due(9400, 'boss = { zone: "snow" }')) === null && (await due(9400, 'P.fly = 50')) === null);
  t.check('events: never the same twice in a row, and all of them come up', await ev(`(() => { const seen = new Set(); let bad = 0; P.fly = 0; for (let s = 0; s < 200; s++) { evt = null; evZone = -1; evAt = -Infinity; runTime = 500; runSeed = s; const l = evLast; score = 9400; zoneNo = 6; lap = 1; maybeEvent(); if (!evt || evt.kind === l) bad++; seen.add(evt && evt.kind); } evt = null; evZone = -1; lap = 0; score = 100; zoneNo = 0; banner.t = 0; return !bad && seen.size === 4; })()`));
  const begin = (k) => ev(`${calmRoad} score = 100; zoneNo = 0; items.length = 0; startEvent('${k}')`);
  const skipWarn = () => ev(`evt.warn = 0.5`);
  // announced over a clear road
  await ev(`clearInterval(window.__clr)`); await grounded(); await begin('dark');
  t.check('events: announced', (await ev(`__dp.banner.text`)) === 'Apagón!'); await sleep(800);
  t.check('events: nothing spawns during the announcement', (await ev(`__dp.evt.warn`)) > 0 && (await ev(`__dp.o.length`)) === 0);
  // blackout: the far side goes dark, what is near does not
  await ev(`window.__clr = setInterval(() => { __dp.o.length = 0; }, 3)`);
  await skipWarn(); await sleep(150); await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await ev(`speed = 12`); await sleep(100);   // (paused: at the speed of a high lap)
  const lum = () => ev(`(() => { const at = (x) => { const d = ctx.getImageData(Math.round(x * K), Math.round((GROUND + 14) * K), 1, 1).data; return d[0] + d[1] + d[2]; }; let far = PX; while (far < W - 8 && at(far) > 60) far += 4; return [at(PX + 90), at(W - 20), darkness(), (far - PX - 38) / speed]; })()`);
  const night1 = await lum(); await ev(`window.__e = evt; evt = null`); await sleep(100); const day1 = await lum(); await ev(`evt = window.__e`);
  t.check('blackout: you only see what is near', night1[2] === 1 && Math.abs(night1[0] - day1[0]) < 30 && night1[1] < day1[1] * 0.3, [night1, day1]);
  t.check('blackout: about half a second of road stays visible', night1[3] > 28, night1);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))`); await sleep(50);
  const pts0 = await ev(`(() => { evt.t = 2; return score; })()`); await chrome.waitFor(`!__dp.evt`, 3000, 10);
  t.check('events: getting through one gives +100', (await ev(`__dp.score`)) - pts0 >= 100 && (await ev(`__dp.popups.some((p) => p.text === 'Evento superado! +100')`)) && (await ev(`__dp.darkness()`)) === 0);
  // low gravity: higher, longer jumps that stay on screen, and more room between obstacles
  const normal = await (async () => { await grounded(); const h = await maxHeight(`__dp.setJump(true); __dp.press()`, 1200); await ev(`__dp.setJump(false)`); return h; })();
  await begin('moon'); await skipWarn(); await sleep(60); await grounded();
  const moonH = await maxHeight(`__dp.setJump(true); __dp.press()`, 1500); await ev(`__dp.setJump(false)`);
  t.check('low gravity: jumps go much higher', moonH > normal * 1.4 && moonH <= (await ev(`__dp.GROUND`)) - 75, [normal, moonH]);
  await ev(`P.h = GROUND - 20; P.vy = 9`); await sleep(40);
  t.check('low gravity: it never leaves the top of the screen', (await ev(`__dp.P.h`)) <= (await ev(`__dp.GROUND`)) - 75); await grounded();
  const gaps = await ev(`(() => { const k = (e) => { const keep = evt; if (!e) evt = null; let min = 1e9; for (let i = 0; i < 300; i++) { __dp.o.length = 0; items.length = 0; score = 400; spawnN = i; patternQ = []; spawn(); min = Math.min(min, gap / speed); } evt = keep; __dp.o.length = 0; items.length = 0; return min; }; return [k(false), k(true)]; })()`);
  t.check('low gravity: obstacles leave room for the long jumps (over 62 frames)', gaps[1] > 62 && gaps[1] > gaps[0] * 1.3, gaps);
  await ev(`evt.t = 1`); await chrome.waitFor(`!__dp.evt`, 3000, 10);
  // flock: only birds, at the three heights
  await begin('flock'); await skipWarn(); await sleep(60);
  const birds = await ev(`(() => { const s = new Set(); for (let i = 0; i < 200; i++) { __dp.o.length = 0; items.length = 0; spawn(); s.add(__dp.o[0].type + __dp.o[0].dy); } __dp.o.length = 0; items.length = 0; return [...s].sort().join(); })()`);
  t.check('flock: only birds, high, middle and low', birds === 'bird-100,bird-34,bird-58', birds);
  await ev(`evt.t = 1`); await chrome.waitFor(`!__dp.evt`, 3000, 10);
  // coin rain: no obstacles, coins fall and most can be taken just by running
  await ev(`clearInterval(window.__clr); __dp.o.length = 0`); await grounded(); const co0 = await ev(`__dp.coinsRun`);
  await begin('coins'); await skipWarn(); await sleep(700);
  t.check('coin rain: coins fall from the sky', await ev(`__dp.items.some((i) => i.rest && i.dy < i.rest)`));
  await ev(`window.__noObs = true; window.__w = setInterval(() => { if (evt && __dp.o.length) window.__noObs = false; }, 3)`);
  await chrome.waitFor(`!__dp.evt`, 15000, 30); await ev(`clearInterval(window.__w); window.__clr = setInterval(() => { __dp.o.length = 0; }, 3)`);
  t.check('coin rain: no obstacles meanwhile', await ev(`window.__noObs`));
  t.check('coin rain: just running already collects a good part', (await ev(`__dp.coinsRun`)) - co0 >= 12, (await ev(`__dp.coinsRun`)) - co0);
  t.check('events: the four of them earn "Todoterreno"', await ev(`!!__dp.ach.events && __dp.stats.events === 15`));
  // a boss waits for the event to end
  await ev(`startEvent('flock'); evt.warn = 0; score = 1300; zoneNo = 0; bossZone = -1`); await sleep(120);
  const waits = await ev(`!boss`); await ev(`evt = null`); await sleep(120);
  t.check('events: no boss until they end', waits && (await ev(`!!boss`)));
  await ev(`startEvent('dark')`); await click('pause-btn'); await click('home'); await sleep(150); await startRun('dino');
  t.check('events: a new run starts without one', (await ev(`__dp.evt`)) === null && (await ev(`__dp.darkness()`)) === 0);
  await ev(`clearInterval(window.__clr)`);
  }

  /* ---- zone bosses in person ---- */
  {
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(base + '/index.html?test=1&season=off', 1400);
  await startRun('dino'); await grounded();
  // each check runs whole fights in one go, step by step (update), so nothing depends on the clock
  await ev(`muted = true; window.__begin = (zn, seed = 5) => { reset(); state = 'running'; runMode = 'normal'; hi = 1e6; best = 1e6; runSeed = seed; missions = []; zoneNo = zn; lap = look = lookPrev = lapOf(zn); biome = biomePrev = zoneAt(zn); bossZone = zn - 1; mazeAt = runTime; score = (zn + 1) * 1500 - bossLen() + 0.1; update(1); return fightOn(); };
    window.__safe = (each) => { let n = 0; while (fightOn() && n++ < 3000) { P.inv = 9; update(1); if (each) each(); } P.inv = 0; return n; };
    // a player that jumps the low ones in time and stays down for the high ones; returns what hit it
    window.__play = (bomb) => { const by = []; let n = 0; const mid = PX + 24; while (fightOn() && n++ < 3000) { const low = [...obstacles.filter((o) => !(SHOTS[o.kind] && SHOTS[o.kind].lane === 'high')), ...(bomb ? items.filter((i) => i.kind === 'ammo') : [])].map((o) => (o.x + o.w / 2 - mid) / (o.v || speed)).filter((u) => u > 0 && u <= 18); jumpHeld = true; if (low.length && P.h === 0) jump(); P.shield = 1; const s = P.shield; update(1); if (P.shield < s) { const o = obstacles.find((x) => x.hit && !by.includes(x)); by.push(o); } } jumpHeld = false; P.shield = 0; return by.map((o) => o ? o.kind || o.look || o.type : '?'); }`);
  // when
  t.check('boss fight: the first boss comes in person, announced by its name', await ev(`(() => { const f = __begin(0); return !!f && f.zone === 'desert' && banner.text === 'Jefe: Rey cactus!' && f.shots.length > 0; })()`));
  t.check('boss fight: at most one every 40 s of running; the usual wave otherwise', (await ev(`(() => { const at = (s) => { __begin(1); boss = null; bossZone = 0; runTime = 100; fightAt = 100 - s; score = 3000 - bossLen() + 1; update(1); return !!boss && !!boss.fight; }; return [at(38), at(41)].join() + ',' + (() => { fightAt = runTime; boss = null; bossZone = 0; score = 2760; update(1); return banner.text; })(); })()`)) === 'false,true,Avalancha!');
  t.check('boss fight: every zone has its boss, with attacks that exist', await ev(`BIOMES.every((b) => BOSSES[b.id]) && Object.keys(ZONE_MOVER).every((z) => BOSSES[z] && BOSSES[z].atks.length === 3 && BOSSES[z].atks.flat().every((k) => SHOTS[k] && (SHOTS[k].drop ? OBST[SHOTS[k].drop] : SHOTS[k].pit || SHOTS[k].imgs.length)))`));
  const plan = await ev(`(() => { const p = (zn, s) => { const f = __begin(zn, s); return f.shots.map((x) => x.kind + Math.round(x.at)).join(); }; const seen = new Set(); for (let s = 0; s < 40; s++) seen.add(p(0, s)); return [p(0, 7) === p(0, 7), seen.size > 20, __begin(0).n, __begin(5).n, __begin(10).shots.length > __begin(5).shots.length].join(); })()`);
  t.check('boss fight: the same plan for the same seed (duels), one more attack from lap 2 and longer ones from lap 3', plan === 'true,true,3,4,true', plan);
  // each shot is announced and reaches you when it was planned to, on any lap
  const late = await ev(`(() => { const bad = []; for (let zn = 0; zn < 15; zn++) { const f = __begin(zn, zn), got = new Map(), born = new Map(); let last = -1;
    __safe(() => { obstacles.forEach((o) => { if (!born.has(o)) born.set(o, f.t); if (o.x + o.w / 2 <= PX + 24 && !got.has(o)) got.set(o, f.t); }); });
    const at = [...got.values()].sort((a, b) => a - b), want = f.shots.map((s) => s.at); if (at.length !== want.length || at.some((v, i) => Math.abs(v - want[i]) > 4)) bad.push([zn, f.zone, at.map(Math.round), want.map(Math.round)]);
    if (f.shots.some((s) => s.go - s.warn < 25 || s.at - s.go < 39) || want.some((v, i) => i && v - want[i - 1] < 46)) bad.push([zn, 'tight']); } return bad; })()`);
  t.check('boss fight: every shot reaches you when planned, with time to see it and to land between two', late.length === 0, late);
  // fair: a good player gets through all of them, and standing still or always jumping does not
  const fair = await ev(`(() => { const bad = []; for (let zn = 0; zn < 20; zn++) for (let s = 0; s < 6; s++) for (const bomb of [false, true]) { __begin(zn, s); const by = __play(bomb); if (by.length) bad.push([zn, s, bomb, by]); } return bad; })()`);
  t.check('boss fight: all of them can be beaten without a hit, going for the bomb or not', fair.length === 0, fair);
  t.check('boss fight: standing still gets you hit', await ev(`[0, 1, 2, 3, 4].every((zn) => { __begin(zn); let n = 0; while (state === 'running' && n++ < 1500) update(1); return state === 'over'; })`));
  t.check('boss fight: jumping under a high shot gets you hit', await ev(`['spineHi', 'cocoHi', 'sign', 'bat', 'caneHi'].every((kind) => { const f = __begin(0); obstacles = []; f.shots = [{ kind, atk: 0, at: f.t + 60, go: f.t + 14, warn: f.t, on: false }]; f.ammo = 0; f.end = f.t + 90; let n = 0; while (state === 'running' && n++ < 80) { if (n === 52) { jumpHeld = true; jump(); } update(1); } jumpHeld = false; return state === 'over'; })`));
  // the score has its own pace: exactly to the end of the zone, never backwards; the zone does not change before
  const pace = await ev(`(() => { __begin(0); combo = 30; let min = 9, max = 0, last = score, zones = new Set(), stuck = 0; const n = __safe(() => { if (!fightOn()) return; combo = 30; min = Math.min(min, score - last); max = Math.max(max, score - last); last = score; zones.add(zoneNo); }); return [min >= 0, max < 2, zones.size, zoneNo, Math.floor(score) - 1500 >= 300 && score < 1510 + 300, popups.some((p) => p.text === 'Jefe superado! +300'), stats.bossKinds & 1, n > 300 && n < 900].join(); })()`);
  t.check('boss fight: the score walks to the end of the zone, and the prize is multiplied by the combo', pace === 'true,true,1,1,true,true,1,true', pace);
  t.check('boss fight: coins taken meanwhile do not end it early', await ev(`(() => { const f = __begin(0); for (let i = 0; i < 40; i++) { items.push({ kind: 'coin', v: 2, x: PX + 10, dy: -30, w: 14, h: 14 }); P.inv = 9; update(1); if (score >= 1500) return false; } return fightOn() === f && zoneNo === 0; })()`));
  t.check('boss fight: nothing else spawns meanwhile', await ev(`(() => { __begin(5); let ok = true; const n0 = spawnN; __safe(() => { if (fightOn() && spawnN !== n0) ok = false; }); return ok; })()`));
  // the bomb
  const bomb = await ev(`(() => { const run = (take) => { const f = __begin(0), n0 = f.shots.length, e0 = f.end; let seen = 0; __safe(() => { const b = items.find((i) => i.kind === 'ammo'); if (b) { seen = 1; if (take) { items = items.filter((i) => i !== b); collect(b); } } }); return [seen, f.hits, f.shots.length < n0, f.end < e0 - 60, items.filter((i) => i.kind === 'coin').length].join(); }; const pw = stats.powers; return [run(false), run(true), stats.powers === pw].join('/'); })()`);
  t.check('boss fight: a bomb gets loose; caught, it costs the boss an attack and twice the coins', bomb === '1,0,false,false,6/1,1,true,true,12/true', bomb);
  t.check('boss fight: the bomb is taken with a jump, not by running', await ev(`(() => { const go = (up) => { const f = __begin(0); f.shots = [0, 1].map((atk) => ({ kind: 'tumble', atk, at: 400 + atk * 100, go: 350 + atk * 100, warn: 320 + atk * 100, on: false })); f.end = 520; f.ammo = f.t + 60; let n = 0; while (n++ < 90) { const b = items.find((i) => i.kind === 'ammo'); if (up && b && P.h === 0 && (b.x - PX - 12) / b.v < 16) { jumpHeld = true; jump(); } P.inv = 9; update(1); } jumpHeld = false; return f.hits; }; return go(true) === 1 && go(false) === 0; })()`));
  // the ending: with a bonus stage, the coins go straight to your pocket; a second life or a new run leaves nothing behind
  t.check('boss fight: it opens a bonus stage too, and its coins are not lost', await ev(`(() => { __begin(1); mazeAt = -Infinity; const c = coinsRun; __safe(); const r = !!portal && coinsRun - c === FIGHT_COINS && !fightOn(); portal = null; return r; })()`));
  t.check('boss fight: a hit with a second life leaves the fight going', await ev(`(() => { const f = __begin(0); perks.add('second'); let n = 0; while (perks.has('second') && n++ < 900) update(1); return state === 'running' && fightOn() === f && f.t < f.end; })()`));
  t.check('boss fight: a new run starts without it', await ev(`(() => { __begin(0); reset(); return !fightOn() && !bossOut && fightAt === -Infinity; })()`));
  t.check('boss fights: five different ones earn "Cazajefes"', await ev(`(() => { delete ach.bosses; stats.bossKinds = 0b1111; checkAch(); const a = !!ach.bosses; stats.bossKinds = 0b11111; checkAch(); return !a && !!ach.bosses; })()`));
  // drawing: the strip shows where it will come, and the boss fits on a small phone next to you
  const strip = await ev(`(() => { const red = (y) => { const [r, g, b] = ctx.getImageData(Math.round(W * 0.6) * K, Math.round(y) * K, 1, 1).data; return r - (g + b) / 2; }; const see = (kind) => { const f = __begin(0); obstacles = []; items = []; bossOut = null; popups = []; banner.t = 0; tipShow = null; f.shots = [{ kind, atk: 0, at: f.t + 100, go: f.t + 50, warn: f.t + 1, on: false }]; night = 0; shakeT = 0; draw(); const a = [red(GROUND - 20), red(GROUND - 90)]; f.t += 45; draw(); const b = [red(GROUND - 20), red(GROUND - 90)]; return [b[0] - a[0] > 20, b[1] - a[1] > 20].join(); }; return see('tumble') + '/' + see('spineHi'); })()`);
  t.check('boss fight: a red strip marks the low or the high way before the shot', strip === 'true,false/false,true', strip);
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 2, mobile: true }); await sleep(300);
  t.check('boss fight: on a small phone the boss fits and every fight can still be beaten', await ev(`(() => { if (bossX() < W / 2 || bossX() + BOSS_W > W || GROUND - BOSS_H - 16 < 60) return false; for (let zn = 0; zn < 15; zn++) { __begin(zn, zn); if (__play(false).length) return false; } return true; })()`));
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false }); await sleep(200);
  // seasonal ones, and none with the extras off
  for (const [season, zone] of [['halloween', 'graveyard'], ['christmas', 'northpole']]) {
    const helpers = await ev(`[__begin, __safe, __play].map(String)`); await chrome.goto(base + '/index.html?test=1&season=' + season, 1400); await startRun('dino');
    await ev(`muted = true; [window.__begin, window.__safe, window.__play] = [${helpers.join(',')}]`);
    t.check('boss fight: ' + zone + ' has its own, and it can be beaten', await ev(`[1, 2, 3].every((s) => { const f = __begin(5, s); return f.zone === '${zone}' && __play(true).length === 0 && stats.bossKinds; })`));
  }
  await chrome.goto(url, 1400); await startRun('dino');
  t.check('boss fight: only waves with extras=off', await ev(`(() => { score = 1260; bossZone = -1; update(1); return !!boss && !boss.fight; })()`));
  await click('pause-btn'); await click('home'); await sleep(150);
  }

  /* ---- perks: one of three after each lap ---- */
  {
  const withExtras = base + '/index.html?test=1&season=off';
  await fresh(`localStorage.setItem('dp-pace', '1')`); await chrome.goto(withExtras, 1400);
  await startRun('dino'); await noObstacles(); await grounded();
  const key = (code) => ev(`document.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true, cancelable: true }))`);
  const pick = (i) => ev(`perkList.children[${i}].click()`), guard = () => sleep(800);
  // the offer: seeded, three different ones, without what you own or what would do nothing
  const offers = await ev(`(() => { const s0 = runSeed, seen = new Set(), by = {}; let bad = 0; for (let s = 0; s < 400; s++) { runSeed = s; lap = 1 + s % 5; const a = perkOptions(), b = perkOptions(); if (a.length !== 3 || new Set(a).size !== 3 || a.join() !== b.join()) bad++; seen.add(a.join()); a.forEach((k) => { by[k] = (by[k] || 0) + 1; }); } runSeed = s0; lap = 0; return [bad, seen.size, Object.keys(by).length, Math.min(...Object.values(by))]; })()`);
  t.check('perks: three different ones, the same for the same seed (duels), and all of them come up', offers[0] === 0 && offers[1] > 100 && offers[2] === 9 && offers[3] > 60, offers);
  const never = (setup, k) => ev(`(() => { const s0 = runSeed, a0 = animal, m0 = runMode; ${setup}; let n = 0; for (let s = 0; s < 300; s++) { runSeed = s; if (${JSON.stringify(k)}.some((x) => perkOptions().includes(x))) n++; } runSeed = s0; animal = a0; runMode = m0; perks.clear(); return n; })()`);
  t.check('perks: not the ones you have, nor a double jump for the cat, nor lives in zen', (await never(`perks.add('coins')`, ['coins'])) === 0 && (await never(`animal = ANIMALS.find((a) => a.id === 'cat')`, ['jump'])) === 0 && (await never(`runMode = 'zen'`, ['shield', 'second'])) === 0 && (await never(``, ['jump'])) > 50);
  t.check('perks: two left are offered as two', (await ev(`(() => { PERK_IDS.slice(2).forEach((k) => perks.add(k)); const n = perkOptions().length; perks.clear(); return n; })()`)) === 2);
  // a lap brings the choice, and everything waits
  await ev(`bossZone = 4; score = 7495; zoneNo = 4; mazeAt = runTime; fightAt = Infinity`);
  t.check('perks: completing a lap offers three', (await chrome.waitFor(`!!perk`, 4000, 10)) && !(await hidden('perk')) && (await ev(`perkList.children.length`)) === 3 && (await ev(`__dp.lap`)) === 1);
  await pick(0); await key('Digit1');
  t.check('perks: a tap meant for a jump chooses nothing', (await ev(`!!perk && perks.size === 0`)));
  const still = await ev(`[score, runTime, worldX].join()`); await tap(); await key('Space'); await guard();
  t.check('perks: the run stands still meanwhile, and there is no jumping', (await ev(`[score, runTime, worldX].join()`)) === still && (await ev(`!!perk && !jumpHeld`)));
  await key('KeyP'); t.check('perks: the pause menu covers it', (await hidden('perk')) && !(await hidden('pause')));
  await key('Digit1'); await click('resume'); await pick(0);
  t.check('perks: coming back shows it again, guarded again', !(await hidden('perk')) && (await ev(`perks.size`)) === 0); await guard();
  const want = await ev(`perk[1]`); await key('ArrowRight'); await key('ArrowRight');
  t.check('perks: the arrow keys move along the cards', (await ev(`document.activeElement.dataset.perk`)) === want);
  await ev(`clearInterval(window.__clr); obstacles.push({ type: 'bird', x: 200, dy: -34, w: 42, h: 30, f: 0 })`); await key('Enter');
  t.check('perks: Enter chooses it: the road is clear and you are protected', (await ev(`[...perks].join()`)) === want && (await hidden('perk')) && (await ev(`obstacles.length === 0 && P.inv > 30 && perk === null`)), want);
  const go = await ev(`score`); await sleep(200); t.check('perks: and the run goes on', (await ev(`score`)) > go); await noObstacles();
  t.check('perks: counted for the achievement', (await ev(`stats.perks === 1 << PERK_IDS.indexOf('${want}')`)));
  await key('KeyP'); t.check('perks: the pause menu lists them', (await ev(`document.getElementById('missions').textContent.includes('Ventajas: ' + PERKS['${want}'].name)`))); await key('KeyP');
  const lapNow = async (since) => { await ev(`perk = null; perkDue = false; perkAt = runTime - ${since}; mazeAt = runTime; evt = null; fightAt = Infinity; boss = null; bossZone = 9; lap = 1; zoneNo = 9; score = 14995`); await chrome.waitFor(`lap === 2`, 4000, 10); await sleep(80); const r = await ev(`!!perk`); await ev(`perk = null; showPerk()`); return r; };
  t.check('perks: at most one choice per minute of running', !(await lapNow(57)) && (await lapNow(61)));
  // the maze goes first
  await ev(`perk = null; perkAt = -Infinity; evt = null; boss = { zone: 'desert' }; mazeAt = -Infinity; bossZone = 14; lap = 2; zoneNo = 14; score = 22499`);
  t.check('perks: if the lap ends in a maze, the maze goes first', (await chrome.waitFor(`!!maze`, 4000, 10)) && (await ev(`!perk && perkDue`)));
  await ev(`leaveMaze()`); t.check('perks: ...and the choice comes after it', await chrome.waitFor(`!!perk`, 3000, 10));
  await click('pause-btn'); await click('home'); await sleep(150);
  t.check('perks: leaving to the menu forgets them', await hidden('perk'));
  // what each one does (score low: no events, laps or bosses)
  await startRun('dino'); await grounded();
  t.check('perks: a new run starts without any', (await ev(`perks.size`)) === 0 && (await ev(`!perk && !perkDue`)));
  await ev(`window.__only = (...k) => { perks.clear(); k.forEach((x) => perks.add(x)); }`);
  const pair = (k, expr) => ev(`(() => { const f = () => (${expr}); __only(); const a = f(); __only('${k}'); const b = f(); __only(); return [a, b]; })()`);
  const same = (got, a, b) => JSON.stringify(got) === JSON.stringify([a, b]);
  t.check('perk: fast combo, x2 at 6 and x3 at 15', same(await pair('combo', `[5, 6, 14, 15].map((c) => { const c0 = combo; combo = c; const m = comboMult(); combo = c0; return m; }).join()`), '1,1,2,2', '1,2,2,3'));
  t.check('perk: coins count twice, gold ones too', same(await pair('coins', `[{}, { v: 2 }].map((o) => { const a = coinsRun, b = stats.coins, s = score; combo = 0; starT = 0; collect({ kind: 'coin', x: 0, dy: 0, w: 1, h: 1, ...o }); return [coinsRun - a, stats.coins - b, Math.round(score - s)].join('/'); }).join()`), '1/1/10,2/2/20', '2/2/20,4/4/40'));
  t.check('perk: missed coins count twice too', same(await pair('coins', `(() => { const m = coinsMissed; items = [{ kind: 'coin', x: -40, dy: -400, w: 14, h: 14 }]; update(0.01); return coinsMissed - m; })()`), 1, 2));
  t.check('perk: the built-in magnet pulls in nearby coins only', same(await pair('magnet', `[80, 160].map((d) => { items = [{ kind: 'coin', x: PX + 24 + d, dy: -150, w: 14, h: 14 }]; update(0.01); update(0.01); const y = items[0].dy; items = []; return y > -150; }).join()`), 'false,false', 'true,false'));
  t.check('perk: and a real magnet still reaches further', await ev(`(() => { __only('magnet'); magnetT = 100; const r = MAGNET_REACH(); magnetT = 0; __only(); return r === 170; })()`));
  const freq = await pair('powers', `(() => { const s0 = score; score = 450; let n = 0; for (let i = 0; i < 4000; i++) { rand = courseRand(9, i); items = []; addItems({ type: 'cactus', x: 900, w: 20, h: 40 }); if (items.some((x) => x.kind !== 'coin')) n++; } items = []; score = s0; tipQ = []; return n; })()`);
  t.check('perk: twice as many power-ups', Math.abs(freq[1] / freq[0] - 2) < 0.2, freq);
  t.check('perk: power-ups last 50% longer', same(await pair('long', `['star', 'clock', 'magnet', 'rocket'].map((kind) => { starT = slowT = magnetT = 0; items = []; collect({ kind, x: 0, dy: 0, w: 1, h: 1 }); const r = { star: starT, clock: slowT, magnet: magnetT, rocket: P.fly }[kind] + (kind === 'rocket' ? ':' + items.length : ''); starT = slowT = magnetT = P.fly = 0; items = []; return r; }).join()`), '480,240,360,240:12', '720,360,540,360:20'));
  t.check('perk: a second jump in mid-air, only one, that does not count for the cat', same(await pair('jump', `(() => { const d = stats.doubles; P.h = 60; P.vy = -2; P.doubled = false; bufT = 0; jump(); const up = P.vy > 0; P.vy = -2; jump(); const again = P.vy > 0; P.h = 0; P.vy = 0; P.doubled = false; bufT = 0; return [up, again, stats.doubles - d].join(); })()`), 'false,false,0', 'true,false,0'));
  t.check('perk: close calls give 40', same(await pair('near', `nearPoints()`), 20, 40));
  await ev(`clearInterval(window.__clr)`);
  const near40 = await ev(`(() => { __only('near'); popups = []; combo = 0; obstacles = [{ type: 'cactus', x: PX - 30, dy: -40, w: 20, h: 40, close: true }]; update(1); obstacles = []; __only(); return popups.map((p) => p.text).join(); })()`);
  t.check('perk: and say so', near40.includes('Cerca! +40'), near40);
  // shields: one now, one every 40 s, up to three
  const sh = await ev(`(() => { P.shield = 0; perk = ['shield']; perkShown = -1e9; choosePerk(0); const a = [P.shield]; for (const s of [39, 41, 82, 123, 164]) { const t0 = runTime; runTime = shieldAt + (s % 41 ? 39 : 41); updatePerks(); a.push(P.shield); } __only(); P.shield = 0; return a.join(); })()`);
  t.check('perk: a shield now and another every 40 s, up to 3', sh === '1,1,2,3,3,3', sh);
  // second life: only a hit that would end the run uses it up
  const hit = `obstacles = [{ type: 'cactus', x: PX, dy: -40, w: 40, h: 40, parts: [] }]; P.inv = 0; P.h = 0; P.vy = 0; update(0.01)`;
  t.check('perk: a shield goes before the second life', await ev(`(() => { __only('second'); P.shield = 1; ${hit}; return state === 'running' && perks.has('second') && P.shield === 0; })()`));
  const life = await ev(`(() => { combo = 8; ${hit}; return [state, perks.has('second'), obstacles.length, P.inv > 100, combo, banner.text].join(); })()`);
  t.check('perk: the second life saves you once, with the road clear', life === 'running,false,0,true,0,Segunda vida!', life);
  await ev(`(() => { ${hit}; })()`); t.check('perk: the next hit ends the run', (await ev(`state`)) === 'over');
  t.check('perks: five different ones earn "Estratega"', await ev(`(() => { stats.perks = 0b1111; checkAch(); const a = !!ach.perks; stats.perks = 0b11111; checkAch(); return !a && !!ach.perks; })()`));
  await click('pause-btn'); await click('home'); await sleep(150);
  // zen from a later lap: one at the start; it counts for nothing
  await fresh(`localStorage.setItem('dp-best', '9000'); localStorage.setItem('dp-mode', 'zen'); localStorage.setItem('dp-pace', '1')`); await chrome.goto(withExtras, 1400);
  await ev(`zenZone = 5; showMode()`); await startRun('dino');
  t.check('perks: zen from lap 2 starts with a choice', (await chrome.waitFor(`!!perk`, 3000, 20)) && !(await hidden('perk')));
  // it fits on a small phone in landscape
  for (const [w, h] of [[568, 320], [844, 340]]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await sleep(300);
    const fit = await ev(`(() => { perk = null; perkOptions = () => ['shield', 'long', 'near']; offerPerk(); const bs = [...perkList.children], r = [document.querySelector('#perk h2'), ...bs].map((e) => e.getBoundingClientRect()); return r.every((b) => b.top >= 0 && b.left >= 4 && b.right <= innerWidth - 4 && b.bottom <= innerHeight - 8) && r[0].bottom < r[1].top && bs.every((b) => b.scrollWidth <= b.clientWidth); })()`);
    t.check('perks: the three cards fit on a ' + w + 'x' + h + ' phone', fit);
  }
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false }); await guard();
  await pick(1); await sleep(100); t.check('perks: a tap on a card chooses it', (await ev(`[...perks].join()`)) === 'long');
  await click('pause-btn'); await click('home'); await sleep(150);
  t.check('perks: zen counts nothing', !(await ev(`stats.perks`)));
  // with the extras off (and in the first lap) there is none
  await chrome.goto(url, 1400); await ev(`zenZone = 5; showMode()`); await startRun('dino'); await sleep(200);
  t.check('perks: none with extras=off', !(await ev(`perk || perkDue`)));
  }

  /* ---- the rocket is steered ---- */
  {
  await fresh(`localStorage.setItem('dp-pace', '1')`); await startRun('dino'); await noObstacles(); await grounded();
  const key = (type, code) => ev(`document.dispatchEvent(new KeyboardEvent('${type}', { code: '${code}', bubbles: true, cancelable: true }))`);
  const fly = () => ev(`items = []; P.fly = 0; collect({ kind: 'rocket', x: 0, dy: 0, w: 1, h: 1 }); P.fly = 1e5; P.h = P.flyTo`), h = () => ev(`P.h`);
  await fly(); const h0 = await h();
  t.check('rocket: it says how to steer it', /flechas|dedo/.test(await ev(`__dp.banner.text`)), await ev(`__dp.banner.text`));
  const row = await ev(`items.filter((i) => i.kind === 'coin').map((i) => -i.dy - 31)`);
  t.check('rocket: the row of coins starts at its height, waves, and is always within reach', row.length === 12 && Math.abs(row[0] - h0) < 12 && Math.max(...row) - Math.min(...row) > 90 && row.every((v) => v >= 16 && v <= h0 + 15), row);
  t.check('rocket: the same row for the same seed (duels), another one for another', await ev(`(() => { const s0 = runSeed, get = (s) => { runSeed = s; items = []; collect({ kind: 'rocket', x: 0, dy: 0, w: 1, h: 1 }); return items.map((i) => i.dy).join(); }, r = get(5) === get(5) && get(5) !== get(6); runSeed = s0; items = []; P.fly = 1e5; return r; })()`));
  await key('keydown', 'ArrowDown'); await sleep(250); const h1 = await h(); await sleep(1200); const low = await h(); await key('keyup', 'ArrowDown');
  t.check('rocket: the down key takes it down, never to the ground', h1 < h0 - 15 && low >= 15 && low < 25, [h0, h1, low]);
  await key('keydown', 'ArrowUp'); await sleep(300); await key('keyup', 'ArrowUp'); await sleep(300); const h2 = await h(); await sleep(250);
  t.check('rocket: the up key takes it up, and it stays where you leave it', h2 > low + 30 && Math.abs((await h()) - h2) < 3, [low, h2, await h()]);
  await key('keydown', 'KeyW'); await sleep(1500); await key('keyup', 'KeyW');
  t.check('rocket: it stays on screen', (await h()) <= h0 + 16 && (await h()) > h0 + 10, [h0, await h()]);
  // the finger: relative, also when it was already down, and it turns round at once at the limits
  const move = (type, y, buttons = 1) => ev(`document.getElementById('game').dispatchEvent(new PointerEvent('${type}', { clientX: 300, clientY: ${y}, buttons: ${buttons}, bubbles: true }))`);
  await move('pointerdown', 200); await move('pointermove', 200); const f0 = await ev(`P.flyTo`); await move('pointermove', 230); const f1 = await ev(`P.flyTo`);
  t.check('rocket: it follows the finger down', Math.abs(f0 - f1 - 48) < 1, [f0, f1]);
  await move('pointermove', 900); const f2 = await ev(`P.flyTo`); await move('pointermove', 880); const f3 = await ev(`P.flyTo`);
  t.check('rocket: and up again at once, however far it went', f2 === 16 && Math.abs(f3 - f2 - 32) < 1, [f2, f3]);
  await move('pointerup', 880, 0); await move('pointermove', 500, 0); await move('pointerdown', 300); await move('pointermove', 300);
  t.check('rocket: lifting the finger, or a mouse without a button, does not move it', (await ev(`P.flyTo`)) === f3, await ev(`P.flyTo`)); await move('pointerup', 300, 0);
  // a pause does not leave a key stuck
  await key('keydown', 'ArrowUp'); await key('keydown', 'KeyP'); await key('keydown', 'KeyP');
  t.check('rocket: a pause lets go of the keys', (await ev(`flyDir`)) === 0); await key('keyup', 'ArrowUp');
  // low flight: coins on the ground, and what it touches is knocked away
  await ev(`clearInterval(window.__clr); obstacles = []; items = []; P.flyTo = 16; combo = 4`); await sleep(500);
  const smash = await ev(`(() => { const c = coinsRun, d = stats.dodged; obstacles = [{ type: 'bird', x: PX, dy: -34, w: 42, h: 30, f: 0 }, { type: 'pit', x: PX - 20, dy: 0, w: 80, h: 10 }]; items = [{ kind: 'coin', x: PX + 10, dy: -36, w: 14, h: 14 }]; dust = []; update(0.01); return [state, obstacles.length, obstacles[0] && obstacles[0].type, dust.length > 5, coinsRun - c, combo, stats.dodged - d].join(); })()`);
  t.check('rocket: low, it takes the coins on the ground and knocks obstacles away unharmed', smash === 'running,1,pit,true,1,4,0', smash);
  await ev(`obstacles = []; P.fly = 0.5`); await sleep(60);
  t.check('rocket: landing from low down is protected too', (await ev(`P.fly`)) === 0 && (await ev(`P.inv`)) > 30);
  await ev(`P.h = 0; P.vy = 0; flyMove(50)`); await key('keydown', 'ArrowDown'); await sleep(60); await key('keyup', 'ArrowDown');
  t.check('rocket: on foot, none of this lifts you', (await h()) === 0);
  await click('pause-btn'); await click('home'); await sleep(150);
  }

  /* ---- power-ups: star, clock, rocket ---- */
  await fresh(`localStorage.setItem('dp-best', '1000')`); await startRun('cat'); await noObstacles(); await grounded();   // the cat: pressing in flight must not waste its double jump
  const share = await ev(`(() => { const n = {}; for (let i = 0; i < 10000; i++) { const k = __dp.pickPower((i + 0.5) / 10000); n[k] = (n[k] || 0) + 1; } return n; })()`);
  t.check('power-ups: the five kinds come up with their share', Math.abs(await ev(`Object.values(__dp.POWERS).reduce((a, b) => a + b)`) - 1) < 1e-9 && [['shield', 2800], ['magnet', 2400], ['star', 1800], ['clock', 1800], ['rocket', 1200]].every(([k, v]) => Math.abs(share[k] - v) <= 2), share);
  await ev(`window.__one = setInterval(() => { for (let i = __dp.items.length; i--;) if (!__dp.items[i].tag && __dp.P.fly <= 0) __dp.items.splice(i, 1); }, 3)`);
  const give = (kind) => ev(`__dp.items.push({ kind: '${kind}', x: 56, dy: -30, w: 18, h: 18, tag: 1 })`);
  await give('star'); await chrome.waitFor(`__dp.starT > 0`, 3000, 30);
  t.check('star: 8 s of one more in the multiplier (x1 -> x2, x3 -> x4)', (await ev(`__dp.starT`)) > 420 && (await ev(`__dp.comboMult()`)) === 2 && (await ev(`(() => { __dp.setVars({ combo: 30 }); const m = __dp.comboMult(); __dp.setVars({ combo: 0 }); return m; })()`)) === 4);
  t.check('star: the notice says what you score now', (await ev(`__dp.banner.text`)) === 'Estrella! Puntos x2 8 s', await ev(`__dp.banner.text`));
  await ev(`__dp.setVars({ starT: 5 })`); await sleep(400);
  t.check('star: back to normal when it runs out', (await ev(`__dp.comboMult()`)) === 1);
  const pace0 = await ev(`__dp.simPace()`);
  await give('clock'); await chrome.waitFor(`__dp.slowT > 0`, 3000, 30);
  t.check('clock: the whole game runs 35% slower', Math.abs((await ev(`__dp.simPace()`)) / pace0 - 0.65) < 0.001 && (await ev(`__dp.banner.text`)) === 'Cámara lenta!');
  await ev(`__dp.setVars({ slowT: 15 })`); const mid = (await ev(`__dp.simPace()`)) / pace0; await sleep(900);
  t.check('clock: it eases back to full speed', mid > 0.65 && mid <= 1 && (await ev(`__dp.simPace()`)) === pace0, mid);
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.setVars({ combo: 7 })`);
  const c0 = await ev(`__dp.coinsRun`), dodged0 = await ev(`__dp.stats.dodged`);
  await give('rocket'); await chrome.waitFor(`__dp.P.fly > 0`, 3000, 30);
  await ev(`window.__wall = setInterval(() => { if (__dp.P.fly > 0 && !__dp.o.some((o) => o.x < 400)) __dp.o.push({ type: 'bird', x: 300, dy: -160, w: 42, h: 160, f: 0 }); if (__dp.P.fly <= 0) { __dp.o.length = 0; clearInterval(window.__wall); window.__clr = setInterval(() => { __dp.o.length = 0; }, 3); } }, 3)`);   // walls as tall as the flight
  await sleep(900); const h1 = await ev(`__dp.P.h`); await ev(`__dp.press()`); await ev(`__dp.fastFall()`); await sleep(150); const h2 = await ev(`__dp.P.h`);
  t.check('rocket: it flies high and steady, whatever you press', h1 > 100 && Math.abs(h2 - h1) < 8 && (await ev(`__dp.P.fly`)) > 0 && !(await ev(`__dp.P.doubled`)), [h1, h2]);
  t.check('rocket: nothing hits it, and what it flies over is not a dodge', (await chrome.waitFor(`__dp.P.fly <= 0`, 12000, 20)) && (await ev(`__dp.state`)) === 'running' && (await ev(`__dp.combo`)) === 7 && (await ev(`__dp.stats.dodged`)) === dodged0, [await ev(`__dp.combo`), await ev(`__dp.state`)]);
  t.check('rocket: hands off, part of its wavy row of coins goes by', (await ev(`__dp.coinsRun`)) - c0 < 10, (await ev(`__dp.coinsRun`)) - c0);
  t.check('rocket: the landing is protected', (await ev(`__dp.P.inv`)) > 0 && (await chrome.waitFor(`__dp.P.h === 0`, 4000, 10)) && (await ev(`__dp.P.inv`)) > 0, await ev(`__dp.P.inv`));
  await grounded(); await ev(`__dp.press()`); await sleep(100);
  t.check('rocket: you can jump again afterwards', (await ev(`__dp.P.h`)) > 0);
  await grounded(); t.check('"Arsenal" needs all five', !(await ev(`!!__dp.ach.powers`)));
  await give('shield'); await sleep(300); await give('magnet');
  t.check('"Arsenal" is earned with the fifth', await chrome.waitFor(`!!__dp.ach.powers`, 3000, 30));
  await ev(`clearInterval(window.__clr); clearInterval(window.__one)`);

  {
  /* ---- link duels ---- */
  // the course: obstacle n depends only on the seed and n
  const course = (seed, scores) => ev(`(() => { __dp.setSeed(${seed}); return JSON.stringify(${JSON.stringify(scores)}.map((v) => { __dp.setScore(v); __dp.o.length = 0; __dp.items.length = 0; __dp.spawn();
    const o = __dp.o[0]; return [o.type, o.w, o.h, o.dy, Math.round(__dp.gap - __dp.speed * 30)]; })); })()`);
  await fresh(); await startRun('dino'); await noObstacles(); await ev(`clearInterval(window.__clr)`); await click('pause-btn');
  const flat = Array(30).fill(400), c1 = await course(12345, flat), c2 = await course(12345, flat), c3 = await course(999, flat);
  t.check('duel: the same seed gives the same course', c1 === c2, [c1, c2]);
  t.check('duel: another seed gives another course', c1 !== c3);
  t.check('duel: the course has variety', new Set(JSON.parse(c1).map(String)).size > 10, c1);
  const drift = JSON.parse(await course(12345, flat.map((v, i) => (i < 10 ? 100 : v))));   // a different score for a while...
  t.check('duel: after the scores drift apart the course lines up again', JSON.stringify(drift.slice(10)) === JSON.stringify(JSON.parse(c1).slice(10)));
  await click('home'); await startRun('dino'); const s1 = await ev(`__dp.runSeed`);
  await click('pause-btn'); await click('home'); await startRun('dino');
  t.check('duel: every normal run gets its own seed', (await ev(`__dp.runSeed`)) !== s1);
  // the link: what is sent is what is read, and odd links are ignored
  const back = await ev(`(() => { const u = new URL(__dp.duelLink(4000000000, 4230.7, __dp.ANIMALS[1], true, 'ÑU 1.A')); const d = __dp.parseDuel(u.search); return [d.seed, d.score, d.animal.id, d.mode, d.name]; })()`);
  t.check('duel: the link carries seed, score, animal, mode and nickname', JSON.stringify(back) === JSON.stringify([4000000000, 4230, 'cat', 'hard', 'ÑU 1.A']), back);
  t.check('duel: broken links are ignored', await ev(`['', '?duel=', '?duel=abc', '?duel=abc.50.unicorn.n', '?duel=abc.5.dino.n', '?duel=abc.99999999.dino.n', '?duel=abc.50.dino.z', '?duel=.50.dino.n'].every((q) => __dp.parseDuel(q) === null)`));
  t.check('duel: a name that is not a nickname is replaced', await ev(`['<b>X</b>', 'DEMASIADOLARGO', '../X', ''].every((n) => __dp.parseDuel('?duel=abc.50.dino.n.' + encodeURIComponent(n)).name === 'TU RIVAL')`));
  // playing one
  const duelUrl = (q) => base + '/index.html?test=1&season=off&duel=' + q;
  await fresh(`localStorage.setItem('dp-nick', 'ANA'); localStorage.setItem('dp-mode', 'zen'); localStorage.setItem('dp-hi-dino', '260')`);
  await chrome.goto(duelUrl('3039.300.cat.h.RAUL'), 1400);
  t.check('duel: the menu shows the challenge instead of the tag line', !(await hidden('duel')) && (await hidden('tag')) && /RAUL te reta! 300 puntos con Gato en difícil/.test(await ev(`document.getElementById('duel-text').textContent`)) && (await ev(`document.querySelector('#play span').textContent`)) === 'JUGAR DUELO', await ev(`document.getElementById('duel-text').textContent`));
  t.check('duel: the mode buttons are hidden (the duel sets the mode)', (await hidden('mode')) && (await hidden('zone')));
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 340, deviceScaleFactor: 2, mobile: true }); await sleep(400);
  const duelOver = await ev(`document.documentElement.scrollHeight - innerHeight`);
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  t.check('duel: the menu still fits a landscape phone', duelOver <= 0, duelOver);
  await ev(`window.__sent = []; const f0 = window.fetch; window.fetch = (u, o) => { __sent.push(String(u)); return f0(u, o); }`);
  await click('play'); await sleep(300);
  t.check('duel: the start screen names the rival and the score', await ev(`__dp.textBoxes.some(b => /RAUL/.test(b.t))`));
  await tap(); await sleep(150); await noObstacles(); await grounded();
  t.check('duel: it runs on the seed and in the mode of the link', (await ev(`__dp.runSeed`)) === parseInt('3039', 36) && (await ev(`__dp.runMode`)) === 'hard');
  await ev(`__dp.setScore(262)`); await sleep(100);
  t.check('duel: the rival runs ahead, with their name, in place of the record ghost', (await ev(`__dp.ghostX()`)) > 300 && (await ev(`__dp.textBoxes.some(b => b.t === 'RAUL')`)) && !(await ev(`__dp.textBoxes.some(b => b.t === 'RÉCORD')`)));
  const crash = async () => { await ev(`clearInterval(window.__clr); window.__k = setInterval(() => { if (__dp.state !== 'running') return clearInterval(window.__k); __dp.P.shield = 0; __dp.P.inv = 0; if (!__dp.o.length) __dp.spawn(); __dp.o[0].x = 60; __dp.o[0].dy = -50; __dp.o[0].h = 50; }, 5)`); return chrome.waitFor(`__dp.state === 'over'`, 10000, 50); };
  await crash(); await sleep(200);
  t.check('duel: lost, the game over says how many points were missing', (await ev(`__dp.textBoxes.some(b => /RAUL: \\d+/.test(b.t))`)) && (await ev(`__dp.duelBeat`)) === false && !(await ev(`!!__dp.ach.duel`)), await ev(`__dp.textBoxes.map(b => b.t)`));
  await click('pause-btn'); await click('home'); await sleep(200);
  t.check('duel: back in the menu it is still on, with your best try', !(await hidden('duel')) && /Tu mejor intento: 2\d\d/.test(await ev(`document.getElementById('duel-text').textContent`)), await ev(`document.getElementById('duel-text').textContent`));
  await click('play'); await sleep(300); await tap(); await sleep(150); await noObstacles(); await grounded();
  await ev(`__dp.setScore(299.5)`); await chrome.waitFor(`__dp.duelBeat`, 5000, 30); await sleep(50);
  t.check('duel: passing the rival wins it: notice and "Duelista"', (await ev(`__dp.duelBeat`)) && (await ev(`__dp.banner.text`)) === 'Has superado a RAUL!' && (await ev(`!!__dp.ach.duel`)) && (await ev(`__dp.stats.duels`)) === 1, await ev(`__dp.banner.text`));
  await crash(); await sleep(500);
  t.check('duel: won, the game over says so', await ev(`__dp.textBoxes.some(b => /Duelo ganado a RAUL/.test(b.t))`));
  t.check('duel: duels are not sent to the ranking', !(await ev(`__sent.some((u) => /api\\/score/.test(u))`)) && (await ev(`__sent.some((u) => /api\\/start/.test(u))`)));
  await ev(`window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }`);
  await click('share-btn'); await sleep(200);
  const rematch = await ev(`window.__shared`);
  t.check('duel: a won duel is sent back on the same course, with your name and score', /Duelo ganado/.test(rematch?.text || '') && /\?duel=3039\.3\d\d\.dino\.h\.ANA$/.test(rematch?.url || ''), rematch);
  await click('pause-btn'); await click('home'); await sleep(200);
  t.check('duel: once won, the menu goes back to normal (and a reload does not bring it back)', (await hidden('duel')) && !(await hidden('tag')) && !(await hidden('mode')) && !(await hidden('zone')) && !/duel/.test(await ev(`location.search`)) && /test=1/.test(await ev(`location.search`)) && (await ev(`document.querySelector('#play span').textContent`)) === 'JUGAR');
  await chrome.goto(duelUrl('3039.300.cat.n'), 1400); await click('duel-quit');
  t.check('duel: it can be dismissed from the menu', (await hidden('duel')) && (await ev(`__dp.duel`)) === null && !/duel/.test(await ev(`location.search`)));
  // zen runs are shared without a duel
  await startRun('dino'); await ev(`__dp.setScore(500)`);
  t.check('duel: a zen run has no duel to share', (await ev(`__dp.runMode`)) === 'zen' && (await ev(`refreshShare(); document.querySelector('#share-btn span').textContent`)) === 'Compartir');
  }

  /* ---- coins counter: collected / came by ---- */
  await fresh(); await startRun('dino'); await noObstacles(); await grounded();
  await ev(`__dp.items.push({ kind: 'coin', x: 60, dy: -30, w: 14, h: 14 }, { kind: 'coin', v: 2, x: 60, dy: -260, w: 18, h: 18 })`);
  await chrome.waitFor(`__dp.coinsMissed > 0`, 4000);
  t.check('coins: the ones you miss are counted (a gold one counts 2)', (await ev(`__dp.coinsRun`)) === 1 && (await ev(`__dp.coinsMissed`)) === 2);
  t.check('coins: the HUD shows collected / total', await ev(`__dp.textBoxes.some(b => b.t === '1/3')`), await ev(`__dp.textBoxes.map(b => b.t)`));
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.o.push({ type: 'bird', x: 40, dy: -50, w: 42, h: 27 })`);
  await chrome.waitFor(`__dp.state === 'over'`, 4000); await sleep(200);
  t.check('coins: game over says how many got away', await ev(`__dp.textBoxes.some(b => b.t.includes('Monedas: 1 / 3 - perdidas: 2'))`), await ev(`__dp.textBoxes.map(b => b.t)`));
  t.check('font: "/" has its own glyph', await ev(`!!FONT['/']`));

  /* ---- upgrades: bought level by level, for every run ---- */
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({ coins: 5000 }))`);
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=upg]').click()`);
  const upgTxt = await ev(`document.getElementById('shop-body').textContent`);
  t.check('upgrades: tab lists the three upgrades at level 0', ['Imán duradero', 'Más potenciadores', 'Fiebre del oro'].every((n) => upgTxt.includes(n)) && (upgTxt.match(/Nivel 0 \/ 5/g) || []).length === 3, upgTxt);
  const t0 = await ev(`__dp.MAGNET_TIME()`);
  await buyFor('Imán duradero'); await sleep(100); await buyFor('Imán duradero'); await sleep(100);
  t.check('upgrades: each level costs more (100 + 250) and adds a second of magnet', (await ev(`__dp.upg.magnet`)) === 2 && (await ev(`document.getElementById('shop-balance').textContent`)) === '4650' && (await ev(`__dp.MAGNET_TIME()`)) === t0 + 120);
  await ev(`__dp.upg.magnet = 5`); await ev(`document.querySelector('[data-stab=upg]').click()`);
  t.check('upgrades: at level 5 there is nothing more to buy', /Nivel 5 \/ 5/.test(await ev(`document.getElementById('shop-body').textContent`)) && (await ev(`document.querySelectorAll('#shop-body .buy').length`)) === 2);
  await click('shop-close');
  t.check('upgrades: levels travel in the cloud save', /"magnet":2/.test((await ev(`__dp.snapshot().keys['dp-upg']`)) || ''));
  await startRun('dino'); await noObstacles(); await ev(`__dp.setScore(1000)`);
  const goldRate = (lv) => ev(`(() => { __dp.upg.gold = ${lv}; let g = 0, n = 0; for (let i = 0; i < 1500; i++) { __dp.items.length = 0; __dp.addItems({ type: 'cactus', x: 600, w: 30, h: 39, dy: -37 }); if (__dp.items.some(it => it.kind === "coin")) { n++; if (__dp.items.some(it => it.v === 2)) g++; } } __dp.items.length = 0; return g / n; })()`);
  const g0 = await goldRate(0), g5 = await goldRate(5);
  t.check('upgrades: "Fiebre del oro" doubles the gold coins', g0 < 0.4 && g5 > 0.5, [g0, g5]);
  const powRate = (lv) => ev(`(() => { __dp.upg.power = ${lv}; let p = 0; for (let i = 0; i < 4000; i++) { __dp.items.length = 0; __dp.addItems({ type: 'cactus', x: 600, w: 30, h: 39, dy: -37 }); if (__dp.items.some(it => it.kind !== 'coin')) p++; } __dp.items.length = 0; __dp.upg.power = 0; __dp.upg.gold = 0; return p / 4000; })()`);
  const pw0 = await powRate(0), pw5 = await powRate(5);
  t.check('upgrades: "Más potenciadores" brings more of them (10% -> 16%)', pw0 > 0.08 && pw0 < 0.125 && pw5 > 0.135, [pw0, pw5]);
  await ev(`clearInterval(window.__clr)`);

  /* ---- gear: shop accessories with small powers ---- */
  await fresh(`localStorage.setItem('dp-stats', JSON.stringify({ coins: 3000 }))`);
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=gear]').click()`);
  const gearTxt = await ev(`document.getElementById('shop-body').textContent`);
  t.check('gear: tab lists the four accessories with their powers', ['Botas con muelles', 'Bufanda magnética', 'Collar de la suerte', 'Gafas de aviador'].every((n) => gearTxt.includes(n)) && /15% más alto/.test(gearTxt), gearTxt);
  const plain = await ev(`__dp.ANIMALS[0].frames[0].toDataURL()`);
  await buyFor('Gafas de aviador'); await sleep(150);
  t.check('gear: buying it puts it on the selected animal and spends the coins', (await ev(`__dp.gearOf('dino')`)) === 'goggles' && (await ev(`document.getElementById('shop-balance').textContent`)) === '2300');
  t.check('gear: it shows on the animal (menu card redrawn)', (await ev(`document.querySelector('[data-id=dino] canvas').toDataURL()`)) !== plain);
  await buyFor('Botas con muelles'); await sleep(150);
  t.check('gear: one at a time (boots replace the goggles; the goggles stay owned)', (await ev(`__dp.gearOf('dino')`)) === 'boots' && /Usar/.test(await ev(`document.getElementById('shop-body').textContent`)));
  await click('shop-close');
  t.check('gear: bought gear travels in the cloud save', /goggles/.test((await ev(`__dp.snapshot().keys['dp-gear']`)) || '') && (await ev(`__dp.snapshot().keys['dp-gear-dino']`)) === 'boots');
  // boots: higher jump than the plain dino (same test as the dino jump above)
  await startRun('dino'); await noObstacles(); await grounded();
  t.check('gear: the run uses the gear of the animal', (await ev(`__dp.gear`)) === 'boots');
  const hBoots = await maxHeight(`__dp.setJump(true); __dp.press()`, 1100); await ev(`__dp.setJump(false)`);
  t.check('gear: spring boots jump about 15% higher', hBoots > hDino * 1.1 && hBoots < hDino * 1.2, [hBoots, hDino]);
  // scarf: a 10 s magnet with a longer reach
  await fresh(`localStorage.setItem('dp-gear', '["scarf","collar","goggles"]'); localStorage.setItem('dp-gear-dino', 'scarf')`);
  await startRun('dino'); await noObstacles(); await grounded();
  await ev(`__dp.items.push({ kind: 'magnet', x: 56, dy: -30, w: 18, h: 18 })`); await sleep(300);
  t.check('gear: magnet scarf makes the magnet last 10 s', (await ev(`__dp.magnetT`)) > 540, await ev(`__dp.magnetT`));
  // collar: coins after most obstacles
  const coinRate = () => ev(`(() => { let n = 0; const keep = __dp.items.slice(); for (let i = 0; i < 400; i++) { __dp.items.length = 0; __dp.addItems({ type: 'bird', x: 300, w: 40, h: 20 }); if (__dp.items.some(it => it.kind === 'coin')) n++; } __dp.items.length = 0; keep.forEach(k => __dp.items.push(k)); return n / 400; })()`);
  await ev(`__dp.setScore(1000)`);
  const rScarf = await coinRate();
  await chrome.goto(base + '/manifest.json', 300); await ev(`localStorage.setItem('dp-gear-dino', 'collar')`); await chrome.goto(url, 1400);
  await startRun('dino'); await noObstacles(); await grounded(); await ev(`__dp.setScore(1000)`);
  const rCollar = await coinRate();
  t.check('gear: lucky collar brings coins after many more obstacles', (await ev(`__dp.gear`)) === 'collar' && rCollar > 0.68 && rCollar > rScarf + 0.2, [rCollar, rScarf]);
  // goggles: birds start further out and a "!" warns at the edge
  await chrome.goto(base + '/manifest.json', 300); await ev(`localStorage.setItem('dp-gear-dino', 'goggles')`); await chrome.goto(url, 1400);
  await startRun('dino'); await noObstacles(); await grounded(); await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.setScore(1000)`);
  const bx = await ev(`(() => { for (let i = 0; i < 200; i++) { __dp.o.length = 0; __dp.spawn(); const b = __dp.o.find(o => o.type === 'bird'); if (b) return b.x - __dp.W; } return null; })()`);
  t.check('gear: with goggles birds start well off screen (warning time)', bx > 200, bx);
  await ev(`__dp.o.length = 0; __dp.o.push({ type: 'bird', x: __dp.W + 300, dy: -58, w: 42, h: 27 }); window.__warn = 0; window.__w = setInterval(() => { if (__dp.textBoxes.some(b => b.t === '!')) window.__warn = 1; }, 5)`);
  await sleep(500);
  t.check('gear: a "!" warns of the coming bird', (await ev(`clearInterval(window.__w); window.__warn`)) === 1);

  // Halloween (forced with ?season=halloween; ?season=off everywhere else)
  const hurl = base + '/index.html?test=1&season=halloween';
  await fresh(); await chrome.goto(hurl, 1400);
  t.check('halloween: graveyard is a sixth zone, after the volcano', (await ev(`__dp.BIOMES.map(b => b.id).join()`)) === 'desert,snow,city,jungle,volcano,graveyard');
  t.check('halloween: menu in Halloween colors, with bats and pumpkins and a greeting', (await ev(`document.documentElement.classList.contains('halloween')`))
    && (await ev(`getComputedStyle(document.body).backgroundColor`)) === 'rgb(28, 15, 46)' && (await ev(`document.querySelectorAll('.spooky .bat').length`)) === 3
    && (await ev(`document.querySelectorAll('.spooky .pumpkin').length`)) === 2 && /Feliz Halloween/.test(await ev(`document.getElementById('tag').textContent`)));
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=hats]').click()`);
  const hatTxt = await ev(`document.getElementById('shop-body').textContent`);
  t.check('halloween: witch and pumpkin hats on sale, marked as seasonal', /Bruja/.test(hatTxt) && /Calabaza/.test(hatTxt) && /solo en Halloween/.test(hatTxt), hatTxt);
  await ev(`document.querySelector('[data-stab=skins]').click()`);
  const skinTxt = await ev(`document.getElementById('shop-body').textContent`);
  t.check('halloween: zombie and ghost colors on sale', /Zombi/.test(skinTxt) && /Fantasma/.test(skinTxt));
  await click('shop-close');
  await startRun(); await noObstacles();
  t.check('halloween: the menu decoration hides during the run', (await ev(`getComputedStyle(document.querySelector('.spooky')).display`)) === 'none');
  t.check('halloween: the run starts with a greeting', /Halloween/.test((await ev(`__dp.banner.text`)) || ''));
  await grounded();
  const candy0 = await ev(`__dp.stats.candy`);
  await ev(`(() => { __dp.items.push({ kind: 'coin', x: 60, dy: -30, w: 14, h: 14 }); })()`);
  await chrome.waitFor(`__dp.coinsRun > 0`, 3000);
  t.check('halloween: coins count as candies for "Truco o trato"', (await ev(`__dp.stats.candy`)) === candy0 + 1 && (await ev(`__dp.ACH.some(a => a.id === 'halloween')`)));
  await ev(`__dp.setScore(400)`); await sleep(3500);   // the sky fades over ~3 s
  t.check('halloween: night comes sooner (dark at 400 points)', (await ev(`__dp.night`)) > 0.5);
  await ev(`clearInterval(window.__clr); __dp.o.length = 0; __dp.o.push({ type: 'bird', x: 500, dy: -100, w: 42, h: 27 })`); await sleep(100);
  const pale = await ev(`(() => { const c = document.getElementById('game'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 240) < 4 && Math.abs(d[i + 1] - 224) < 4 && Math.abs(d[i + 2] - 255) < 4) n++; return n; })()`);
  t.check('halloween: at night bats get a pale outline so they stand out', pale > 20, pale);
  await ev(`clearInterval(window.__clr)`);
  const kinds = await ev(`(() => { const s = new Set(); for (let i = 0; i < 400; i++) { __dp.o.length = 0; __dp.spawn(); __dp.o.forEach(o => (o.parts || []).forEach(p => s.add(p.kind))); } __dp.o.length = 0; return [...s]; })()`);
  t.check('halloween: pumpkins show up among the cacti', kinds.includes('pumpkin') && kinds.includes('cactus'), kinds);
  await ev(`__dp.setScore(7600)`); await sleep(600);
  t.check('halloween: graveyard zone after the volcano, with its ghost mover', (await ev(`__dp.biome`)) === 'graveyard' && (await ev(`(() => { __dp.o.length = 0; return __dp.spawnMover(); })()`))?.kind === 'ghost');
  t.check('halloween: the graveyard has its own song', await ev(`!!__dp.SONGS.graveyard`));
  const hd = await ev(`__dp.makeDaily('2026-10-31', ['dino'])`);
  t.check('halloween: special daily challenge on the 31st (31 candies, 100 coins)', hd.special === 'halloween' && hd.n === 31 && hd.reward === 100 && hd.type === 'coins');
  t.check('halloween: other days keep the normal challenges', !(await ev(`__dp.makeDaily('2026-10-30', ['dino'])`)).special);
  await fresh();
  t.check('off season: no graveyard and no seasonal shop items for new players', (await ev(`__dp.BIOMES.length`)) === 5);
  t.check('off season: normal menu (no Halloween colors or decoration)', !(await ev(`document.documentElement.classList.contains('halloween')`)) && !(await ev(`document.querySelector('.spooky')`)) && !/Halloween/.test(await ev(`document.getElementById('tag').textContent`)));
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=hats]').click()`);
  t.check('off season: witch hat not on sale', !/Bruja/.test(await ev(`document.getElementById('shop-body').textContent`)));
  await click('shop-close');
  await fresh(`localStorage.setItem('dp-hats', '["witch"]')`);
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=hats]').click()`);
  t.check('off season: a witch hat you bought stays yours', /Bruja/.test(await ev(`document.getElementById('shop-body').textContent`)));
  await click('shop-close');

  // Christmas (forced with ?season=christmas)
  await fresh(); await chrome.goto(base + '/index.html?test=1&season=christmas', 1400);
  t.check('christmas: menu in green and red, with snow, trees and a greeting', (await ev(`document.documentElement.classList.contains('christmas')`))
    && (await ev(`getComputedStyle(document.body).backgroundColor`)) === 'rgb(15, 42, 34)' && (await ev(`document.querySelectorAll('.xmas .flake').length`)) > 10
    && (await ev(`document.querySelectorAll('.xmas .tree').length`)) === 2 && /Feliz Navidad/.test(await ev(`document.getElementById('tag').textContent`)));
  t.check('christmas: North Pole is a sixth zone, no graveyard and no Halloween look', (await ev(`__dp.BIOMES.map(b => b.id).join()`)) === 'desert,snow,city,jungle,volcano,northpole' && !(await ev(`document.documentElement.classList.contains('halloween')`)));
  await click('shop-btn'); await ev(`document.querySelector('[data-stab=hats]').click()`);
  const xhat = await ev(`document.getElementById('shop-body').textContent`);
  t.check('christmas: reindeer and elf hats on sale, marked as seasonal; witch hat not', /Reno/.test(xhat) && /Gorro de elfo/.test(xhat) && /solo en Navidad/.test(xhat) && !/Bruja/.test(xhat), xhat);
  await ev(`document.querySelector('[data-stab=skins]').click()`);
  const xskin = await ev(`document.getElementById('shop-body').textContent`);
  t.check('christmas: elf and gingerbread colors on sale', /Elfo/.test(xskin) && /Jengibre/.test(xskin) && !/Zombi/.test(xskin));
  await click('shop-close');
  await startRun(); await noObstacles();
  t.check('christmas: the menu decoration hides during the run', (await ev(`getComputedStyle(document.querySelector('.xmas')).display`)) === 'none');
  t.check('christmas: the run starts with a greeting', /Navidad/.test((await ev(`__dp.banner.text`)) || ''));
  await grounded();
  const gifts0 = await ev(`__dp.stats.gifts`);
  await ev(`__dp.items.push({ kind: 'coin', x: 60, dy: -30, w: 14, h: 14 })`);
  await chrome.waitFor(`__dp.coinsRun > 0`, 3000);
  t.check('christmas: coins count as presents for "Feliz Navidad"', (await ev(`__dp.stats.gifts`)) === gifts0 + 1 && (await ev(`__dp.ACH.some(a => a.id === 'christmas')`)));
  await ev(`clearInterval(window.__clr); __dp.o.length = 0`); await sleep(150);
  const whites = () => ev(`(() => { const c = document.getElementById('game'), d = c.getContext('2d').getImageData(0, 0, c.width, Math.floor(c.height * 0.6)).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 220 && d[i + 1] > 220 && d[i + 2] > 220) n++; return n; })()`);
  const withSnow = await whites();
  await ev(`window.__sv = __dp.snow.map(f => f.v); __dp.snow.forEach(f => { f.y = -60; f.v = 0; })`); await sleep(100);
  const noSnow = await whites();
  await ev(`__dp.snow.forEach((f, i) => { f.v = window.__sv[i]; })`);
  const flakes = withSnow - noSnow;
  t.check('christmas: snow falls over the stage', flakes > 60, flakes);
  const xkinds = await ev(`(() => { const s = new Set(); for (let i = 0; i < 400; i++) { __dp.o.length = 0; __dp.spawn(); __dp.o.forEach(o => (o.parts || []).forEach(p => s.add(p.kind))); } __dp.o.length = 0; return [...s]; })()`);
  t.check('christmas: Christmas trees show up among the cacti, no pumpkins', xkinds.includes('xtree') && xkinds.includes('cactus') && !xkinds.includes('pumpkin'), xkinds);
  await ev(`__dp.setScore(7600)`); await sleep(600);
  t.check('christmas: North Pole zone after the volcano, with its sleigh mover and song', (await ev(`__dp.biome`)) === 'northpole' && (await ev(`(() => { __dp.o.length = 0; return __dp.spawnMover(); })()`))?.kind === 'sled' && (await ev(`!!__dp.SONGS.northpole`)));
  const npk = await ev(`(() => { const s = new Set(); for (let i = 0; i < 300; i++) { __dp.o.length = 0; __dp.spawn(); __dp.o.forEach(o => (o.parts || []).forEach(p => s.add(p.kind))); } __dp.o.length = 0; return [...s]; })()`);
  t.check('christmas: the North Pole has giant presents and trees', npk.includes('present') && npk.includes('xtree'), npk);
  await ev(`fightAt = Infinity; __dp.setScore(8750)`); await sleep(400);
  t.check('christmas: the North Pole wave is the runaway sleigh', /Trineo/.test((await ev(`__dp.banner.text`)) || '') && (await ev(`__dp.boss`))?.zone !== undefined, await ev(`__dp.banner.text`));
  const xd = await ev(`__dp.makeDaily('2026-12-25', ['dino'])`);
  t.check('christmas: special daily challenge on the 25th (25 presents, 100 coins)', xd.special === 'christmas' && xd.n === 25 && xd.reward === 100 && xd.type === 'coins');
  const so = (d) => ev(`__dp.seasonOf(new Date(${JSON.stringify(d)} + 'T12:00'))`);
  t.check('seasons by date: Halloween Oct 24 - Nov 2, Christmas Dec 15 - Jan 6, and from Nov 8 in 2026 only',
    (await so('2026-10-31')) === 'halloween' && (await so('2026-11-02')) === 'halloween' && (await so('2026-11-07')) === null && (await so('2026-11-08')) === 'christmas'
    && (await so('2026-11-30')) === 'christmas' && (await so('2027-01-06')) === 'christmas' && (await so('2027-01-07')) === null
    && (await so('2027-11-08')) === null && (await so('2027-12-14')) === null && (await so('2027-12-15')) === 'christmas');
  t.check('christmas: an ordinary day has no fireworks nor kings', (await ev(`__dp.PARTY`)) === null && (await ev(`__dp.sparks.length`)) === 0);
  const po = (d) => ev(`__dp.partyOf(new Date(${JSON.stringify(d)} + 'T12:00'))`);
  t.check('parties by date: New Year Dec 31 - Jan 1, Three Kings Jan 5 - 6', (await po('2026-12-30')) === null && (await po('2026-12-31')) === 'newyear' && (await po('2027-01-01')) === 'newyear'
    && (await po('2027-01-02')) === null && (await po('2027-01-05')) === 'kings' && (await po('2027-01-06')) === 'kings' && (await po('2027-01-07')) === null);
  t.check('new year: greets the year that starts, on both days', (await ev(`[__dp.newYear(new Date('2026-12-31T12:00')), __dp.newYear(new Date('2027-01-01T12:00'))].join()`)) === '2027,2027');
  const nd = await ev(`__dp.makeDaily('2026-12-31', ['dino'])`), kd = await ev(`__dp.makeDaily('2027-01-06', ['dino'])`);
  t.check('special challenges: 12 grapes on Dec 31, 30 presents on Jan 6', nd.special === 'newyear' && nd.n === 12 && nd.reward === 120 && nd.type === 'coins' && kd.special === 'kings' && kd.n === 30 && kd.reward === 100 && kd.type === 'coins');

  // New Year (?season=newyear) and Three Kings (?season=kings): Christmas plus their own sky
  await fresh(); await chrome.goto(base + '/index.html?test=1&season=newyear', 1400);
  t.check('new year: still Christmas, and the menu welcomes the year', (await ev(`__dp.BIOMES.length`)) === 6 && /Feliz 20\d\d/.test(await ev(`document.getElementById('tag').textContent`)));
  await startRun(); await noObstacles();
  t.check('new year: the run starts with the greeting', /^Feliz 20\d\d!$/.test((await ev(`__dp.banner.text`)) || ''), await ev(`__dp.banner.text`));
  t.check('new year: fireworks in a night sky from the start', (await chrome.waitFor(`__dp.sparks.length > 0`, 5000)) !== false && (await chrome.waitFor(`__dp.night === 1`, 6000)) !== false && (await ev(`__dp.score`)) < 700, await ev(`[__dp.sparks.length, __dp.night, __dp.score]`));
  await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const sp0 = await ev(`(() => { __dp.sparks.length = 0; return 0; })()`); await sleep(2500);
  t.check('new year: no fireworks with reduced motion', (await ev(`__dp.sparks.length`)) === sp0);
  await chrome.send('Emulation.setEmulatedMedia', { features: [] });
  await fresh(); await chrome.goto(base + '/index.html?test=1&season=kings', 1400);
  t.check('kings: greeting in the menu', /Felices Reyes/.test(await ev(`document.getElementById('tag').textContent`)));
  await startRun(); await noObstacles();
  t.check('kings: greeting in the run, no fireworks', /Reyes/.test((await ev(`__dp.banner.text`)) || '') && (await ev(`__dp.sparks.length`)) === 0);
  const starPx = await ev(`(() => { const c = document.getElementById('game'), k = __dp.K, d = c.getContext('2d').getImageData((__dp.W - 290) * k, 58 * k, 1, 1).data; return [...d].join(); })()`);
  t.check('kings: the guiding star shines in the sky', starPx === '255,246,192,255', starPx);
  await fresh(); await chrome.goto(base + '/index.html?test=1', 1400);   // real date: the season is stale only when it changes
  t.check('season change with the app open is detected (and never when forced)', (await ev(`!__dp.seasonStale() && [new Date(2027, 9, 31), new Date(2027, 11, 31)].some((d) => __dp.seasonStale(d))`)));
  await fresh();
  t.check('forced season is never stale', !(await ev(`__dp.seasonStale(new Date(2027, 9, 31))`)));
  t.check('off season: no Christmas colors or decoration', !(await ev(`document.documentElement.classList.contains('christmas')`)) && !(await ev(`document.querySelector('.xmas')`)));

  // language: the menu button switches to English (and back); the choice stays on this device only
  await fresh();
  t.check('language: Spanish menu offers "English"', (await ev(`document.documentElement.lang`)) === 'es' && (await ev(`document.querySelector('#lang span').textContent`)) === 'English' && (await ev(`document.querySelector('#play span').textContent`)) === 'JUGAR');
  await click('lang'); await sleep(1400);
  t.check('language: English after the switch (menu, abilities, animals)', (await ev(`localStorage.getItem('dp-lang')`)) === 'en' && (await ev(`document.documentElement.lang`)) === 'en'
    && (await ev(`document.querySelector('#play span').textContent`)) === 'PLAY' && (await ev(`document.querySelector('#lang span').textContent`)) === 'Español'
    && (await ev(`document.querySelector('[data-id=dino] span').textContent`)) === 'Dino' && /Next animal at 1000/.test(await ev(`document.getElementById('tag').textContent`)));
  await click('help-btn');
  t.check('language: help in English', /Keyboard/.test(await ev(`document.getElementById('help-body').textContent`)) && (await ev(`document.querySelector('#help-close span').textContent`)) === 'Close');
  await ev(`document.querySelector('#help [data-tab=tips]').click()`);
  t.check('language: tips in English', /every 1000 points/.test(await ev(`document.getElementById('help-body').textContent`)));
  await click('help-close'); await click('shop-btn');
  t.check('language: shop in English', /SHOP/.test(await ev(`document.querySelector('#shop h2').textContent`)) && /Cat/.test(await ev(`document.getElementById('shop-body').textContent`)) && (await ev(`document.querySelector('[data-stab=hats]').textContent`)) === 'Hats');
  await click('shop-close'); await click('ach-btn');
  t.check('language: achievements in English', /First steps/.test(await ev(`document.getElementById('ach-body').textContent`)) && /ACHIEVEMENTS/.test(await ev(`document.querySelector('#ach h2').textContent`)));
  await click('ach-close');
  t.check('language: nothing Spanish left in the visible menu', !/Elige|Tienda|Logros|Ayuda|Música|Efectos|Velocidad/.test(await ev(`document.getElementById('menu').innerText`)), await ev(`document.getElementById('menu').innerText`));
  t.check('language: the choice is a device setting (not in the cloud save)', !('dp-lang' in (await ev(`__dp.snapshot().keys`))));
  await click('lang'); await sleep(1400);
  t.check('language: back to Spanish', (await ev(`localStorage.getItem('dp-lang')`)) === 'es' && (await ev(`document.querySelector('#play span').textContent`)) === 'JUGAR');

  t.check('no JavaScript errors anywhere', chrome.errors.length === 0, chrome.errors.slice(0, 3));
} catch (e) {
  t.check('suite crashed: ' + e.message, false);
}
await chrome.close(); site.close(); redis.close();
process.exit(t.done() ? 1 : 0);
