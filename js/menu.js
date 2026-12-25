// DinoPixel - menú: selector de animales, ajustes, instalación, PWA y gancho de tests.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- UI: animal picker, sound, install ---------- */
const picker = $('picker');
function showAbility() {
  const [n, d] = ABILITY[animal.id];
  $('ability').textContent = animal.name + ': ' + n + ' - ' + d;
}
function showCoins() {                                   // total coins ever collected (kept with the other stats)
  $('coins-total').textContent = balance().toLocaleString(LOCALE);
  $('wallet').setAttribute('aria-label', balance() + L(' monedas. Toca para ir a la tienda', ' coins. Tap to open the shop'));
}
function drawCard(b, a) {
  const c = b.querySelector('canvas'), g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.imageSmoothingEnabled = false;
  const img = lookOf(a).frames[0], k = Math.min(c.width / img.width, c.height / img.height);   // a hat makes it taller: fit it
  g.drawImage(img, (c.width - img.width * k) / 2, c.height - img.height * k, img.width * k, img.height * k);
}
function refreshPicker() {
  showCoins();
  showDaily();
  [...picker.children].forEach((b) => {
    const a = ANIMALS.find((x) => x.id === b.dataset.id);
    const open = unlocked(a);
    b.classList.toggle('locked', !open);
    drawCard(b, a);
    b.setAttribute('aria-disabled', String(!open));
    b.querySelector('span').textContent = open ? a.name : '???';
    b.querySelector('small').innerHTML = open
      ? iconSvg('star') + store.get('dp-hi-' + a.id, '0')
      : iconSvg('lock') + a.unlock;
  });
  showAbility();
  const next = ANIMALS.filter((a) => !unlocked(a)).sort((x, y) => x.unlock - y.unlock)[0];
  $('tag').textContent = (HALLOWEEN ? L('¡Feliz Halloween! - ', 'Happy Halloween! - ') : NEWYEAR ? L('¡Feliz ', 'Happy ') + newYear() + '! - ' : KINGS ? L('¡Felices Reyes! - ', 'Happy Three Kings! - ') : CHRISTMAS ? L('¡Feliz Navidad! - ', 'Merry Christmas! - ') : '') + (next ? L('Próximo animal a los ', 'Next animal at ') + next.unlock : L('Todos desbloqueados!', 'All unlocked!'));
}
function showPick() {                                    // phones: the animals slide sideways; bring the chosen one into view
  const b = picker.querySelector('.pick.on');
  if (b && picker.scrollWidth > picker.clientWidth) picker.scrollLeft = b.offsetLeft - picker.offsetLeft - (picker.clientWidth - b.offsetWidth) / 2;
}
function selectAnimal(id) {
  const a = ANIMALS.find((x) => x.id === id) || ANIMALS[0];
  if (!unlocked(a)) return;
  animal = a;
  store.set('dp-animal', animal.id);
  [...picker.children].forEach((b) => b.classList.toggle('on', b.dataset.id === animal.id));
  showPick();
  hi = Number(store.get('dp-hi-' + animal.id, '0'));
  showAbility();
}
ANIMALS.forEach((a) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pick';
  b.dataset.id = a.id;
  const c = document.createElement('canvas');
  c.width = c.height = (SP + 2) * S;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(a.frames[0], 0, 0, (SP + 2) * S, (SP + 2) * S);
  const s = document.createElement('span');
  s.textContent = a.name;
  const best = document.createElement('small');
  b.append(c, s, best);
  b.addEventListener('click', () => selectAnimal(a.id));
  picker.appendChild(b);
});
selectAnimal(animal.id);
refreshPicker();
addEventListener('resize', showPick);
if (HALLOWEEN) {                                         // menu decoration: bats at the top, pumpkins in the bottom corners
  const deco = document.createElement('div'); deco.className = 'spooky'; deco.setAttribute('aria-hidden', 'true');
  const put = (img, cls, k, css) => { const c = spriteCanvas(img, k); c.className = cls; Object.assign(c.style, css); deco.appendChild(c); };
  put(batNightImgs[0], 'bat', 3, { top: '14%', left: '8%' });   // night bats: the pale outline shows on the dark menu
  put(batNightImgs[1], 'bat', 2, { top: '8%', right: '22%' });
  put(batNightImgs[0], 'bat', 2, { top: '4%', left: '28%' });
  put(OBST.pumpkin, 'pumpkin', 4, { left: 'calc(12px + env(safe-area-inset-left))' });
  put(OBST.pumpkin, 'pumpkin', 3, { right: 'calc(12px + env(safe-area-inset-right))' });
  $('menu').before(deco);
}
if (CHRISTMAS) {                                         // menu decoration: snow falling over the menu, Christmas trees in the bottom corners
  const deco = document.createElement('div'); deco.className = 'spooky xmas'; deco.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 24; i++) {
    const f = document.createElement('i'); f.className = 'flake';
    Object.assign(f.style, { left: (i * 41 % 100) + '%', animationDelay: -(i * 0.7 % 8) + 's', animationDuration: 6 + (i % 5) + 's' });
    deco.appendChild(f);
  }
  [[4, 'left'], [3, 'right']].forEach(([k, side]) => {
    const c = spriteCanvas(OBST.xtree, k); c.className = 'tree'; c.style[side] = 'calc(12px + env(safe-area-inset-' + side + '))'; deco.appendChild(c);
  });
  $('menu').before(deco);
}

function setMuted(m) {
  muted = m;
  store.set('dp-muted', m ? '1' : '0');
  setIcon($('mute').querySelector('i'), m ? 'mute' : 'sound');
  $('mute').querySelector('span').textContent = m ? L('Sin efectos', 'No sounds') : L('Efectos', 'Sounds');
}
function setVibe(v) {
  vibeOn = v;
  store.set('dp-vibe', v ? '1' : '0');
  $('vibe').querySelector('span').textContent = v ? L('Vibración', 'Vibration') : L('Sin vibración', 'No vibration');
  $('vibe').classList.toggle('off', !v);
}
if (canVibrate) $('vibe').hidden = false;      // hide the button on devices without vibration (iOS, desktop)
$('vibe').addEventListener('click', (e) => { setVibe(!vibeOn); if (vibeOn) haptic(25); e.currentTarget.blur(); });
setVibe(vibeOn);
$('mute').addEventListener('click', (e) => { setMuted(!muted); e.currentTarget.blur(); });
function setMusic(on) {
  music.on = on;
  store.set('dp-music', on ? '1' : '0');
  $('music').querySelector('span').textContent = on ? L('Música', 'Music') : L('Sin música', 'No music');
  $('music').classList.toggle('off', !on);
  if (!on) stopMusic(0.15);
  else if (inGame && state === 'running' && !paused) startMusic(false);
}
$('music').addEventListener('click', (e) => { setMusic(!music.on); e.currentTarget.blur(); });
setMusic(music.on);
setMuted(muted);
/* ---------- settings dialog ---------- */
const settingsEl = $('settings');
function setTips(on) {
  tipsOn = on; store.set('dp-tips', on ? '1' : '0');
  $('tips').querySelector('span').textContent = on ? L('Consejos: sí', 'Tips: on') : L('Consejos: no', 'Tips: off');
  $('tips').classList.toggle('off', !on);
}
$('tips').addEventListener('click', (e) => {
  if (!tipsOn) { tipsSeen.length = 0; store.set('dp-tips-seen', '[]'); }   // turning them back on replays the whole tutorial
  setTips(!tipsOn); e.currentTarget.blur();
});
setTips(tipsOn);
function openSettings() { settingsEl.hidden = false; $('settings-close').focus(); }
function closeSettings() { settingsEl.hidden = true; $('set-btn').focus(); }
$('set-btn').addEventListener('click', openSettings);
$('settings-close').addEventListener('click', closeSettings);
const MODE_NAME = { normal: L('Normal', 'Normal'), hard: L('Difícil', 'Hard'), zen: L('Zen', 'Zen') };
// zen can start in any zone already reached, and at the beginning of any lap already reached
const zenStarts = () => [...BIOMES.keys(), ...[1, 2, 3, 4, 5].map((l) => l * BIOMES.length)].filter((z) => best >= z * BIOME_LEN);
function showMode() {
  $('mode').querySelector('span').textContent = L('Modo: ', 'Mode: ') + MODE_NAME[mode];
  $('mode').classList.toggle('off', mode !== 'normal');
  $('mode').hidden = !!duel;                              // a duel fixes the mode
  $('zone').hidden = mode !== 'zen' || !!duel;
  if (!zenStarts().includes(zenZone)) zenZone = 0;
  $('zone').querySelector('span').textContent = L('Empezar: ', 'Start: ') + (zenZone < BIOMES.length ? BIOMES[zenZone].name : L('Vuelta ', 'Lap ') + (lapOf(zenZone) + 1));
}
$('mode').addEventListener('click', (e) => { mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length]; store.set('dp-mode', mode); showMode(); e.currentTarget.blur(); });
$('zone').addEventListener('click', (e) => { const zs = zenStarts(); zenZone = zs[(zs.indexOf(zenZone) + 1) % zs.length]; showMode(); e.currentTarget.blur(); });
showMode();
$('lang').querySelector('span').textContent = L('English', 'Español');   // shows the language you switch to
$('lang').addEventListener('click', () => { store.set('dp-lang', L('en', 'es')); location.reload(); });

let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvt = e;
  $('install').hidden = false;
});
$('install').addEventListener('click', async () => {
  if (!installEvt) return;
  installEvt.prompt();
  await installEvt.userChoice;
  installEvt = null;
  $('install').hidden = true;
});
window.addEventListener('appinstalled', () => { $('install').hidden = true; });

// a phone keeps the app open for days: coming back to the menu in another season (or party day) reloads it
document.addEventListener('visibilitychange', () => { if (!document.hidden && !inGame && seasonStale()) location.reload(); });

/* ---------- PWA: service worker + "new version" notice ---------- */
if ('serviceWorker' in navigator) {
  const toast = $('update');
  let reloading = false;

  const offer = (worker) => {
    toast.hidden = false;
    $('update-now').onclick = () => worker.postMessage({ type: 'SKIP_WAITING' });
    $('update-later').onclick = () => { toast.hidden = true; };
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });

  window.addEventListener('load', async () => {
    let reg;
    try { reg = await navigator.serviceWorker.register('sw.js'); } catch { return; }

    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        // "installed" with an existing controller = an update, not the first install
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });

    // look for updates when the app comes back to the foreground and hourly
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    setInterval(check, 60 * 60 * 1000);
  });
}

/* ---------- test hook: only when the URL has ?test=1 (used by tests/, harmless otherwise) ---------- */
if (/[?&]test=1/.test(location.search)) {
  window.__dp = {
    get duel() { return duel; }, get duelBeat() { return duelBeat; }, get maze() { return maze; }, zoneOrder, zoneAt, get look() { return look; }, get evt() { return evt; }, startEvent, darkness, newChance, spawnNew, makeMaze, startMaze, mazeDir, courseRand, get starT() { return starT; }, get slowT() { return slowT; }, simPace, pickPower, POWERS, flyH, parseDuel, duelLink, get runSeed() { return runSeed; }, setSeed: (v) => { runSeed = v; spawnN = 0; },
    ANIMALS, ACH, stats, ach, snow, seasonOf, partyOf, newYear, PARTY, seasonStale, get sparks() { return sparks; }, upg, MAGNET_TIME, get coinsMissed() { return coinsMissed; }, get weekly() { return weekly; }, makeWeekly, weekStr, loadWeekly: () => { weekly = loadWeekly(); return weekly; }, ghostX, get recordBeat() { return recordBeat; }, music, sfx, get master() { return master; }, press, setScore: (v) => { score = v; },
     setJump: (v) => { jumpHeld = v; },
    get P() { return P; }, get o() { return obstacles; }, get state() { return state; }, get score() { return score; },
    get biome() { return BIOMES[biome].id; }, BIOMES, SONGS, get night() { return night; }, get gear() { return gear; }, fastFall, get popups() { return popups; }, pattern: (n) => { patternQ = PATTERNS[n].slice(); }, get gap() { return gap; }, get combo() { return combo; }, comboMult, get missions() { return missions; }, startMissions, MISSIONS, setMissions: (ids) => { missions = ids.map((id) => ({ m: MISSIONS.find((m) => m.id === id), done: false })); }, get boss() { return boss; }, get lap() { return lap; }, setLap: (v) => { lap = v; }, lapTwists, lapPrize, LAP_LEN, gust, setFlap: (v) => { flapT = v; }, get mode() { return mode; }, get tipShow() { return tipShow; }, tipsSeen, get tipQ() { return tipQ; }, setVars: (o) => { const set = { combo: (v) => { combo = v; }, magnetT: (v) => { magnetT = v; }, starT: (v) => { starT = v; }, slowT: (v) => { slowT = v; }, banner: (v) => { banner = v; }, achShow: (v) => { achShow = v; }, lastRank: (v) => { lastRank = v; }, newlyUnlocked: (v) => { newlyUnlocked = v; }, coinsRun: (v) => { coinsRun = v; }, popups: (v) => { popups = v; } }; Object.entries(o).forEach(([k, v]) => set[k](v)); }, get runMode() { return runMode; }, get shakeT() { return shakeT; }, addItems, GEAR, gearOf, get banner() { return banner; }, get K() { return K; }, spawn, makeMover, spawnMover: () => { const m = makeMover(); if (m) obstacles.push(m); return m; }, get cloudCode() { return cloudCode; }, cloudSave, snapshot, persist, get daily() { return daily; }, makeDaily, todayStr, yesterdayStr, get dailyDoneRun() { return dailyDoneRun; }, balance, get items() { return items; }, get coinsRun() { return coinsRun; }, get magnetT() { return magnetT; }, get GROUND() { return GROUND; }, get W() { return W; }, get H() { return H; }, get insets() { return [insetL, insetR]; }, textBoxes, get speed() { return speed; }, get best() { return best; }, get newAch() { return newAch; }, get achShow() { return achShow; },
  };
}
