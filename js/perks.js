// DinoPixel - ventajas: al completar una vuelta se elige 1 de 3, y dura toda la partida.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- perks ---------- */
// Completing a lap stops the run and offers three perks; the one you pick lasts until the run ends. The options come from the run's
// seed, so both sides of a duel are offered the same. PERK_EVERY: with high combos a lap takes under half a minute, so they are spaced.
const PERK_EVERY = 60, PERK_GUARD = 700;                 // seconds of running between two choices; ms in which a tap meant for a jump picks nothing
const SHIELD_EVERY = 40, SHIELD_MAX = 3, PERK_REACH = 110, PERK_X2 = 6, PERK_X3 = 15;
const PERKS = {
  shield: { img: SHIELD_IMG, zen: false, name: L('Escudos', 'Shields'), desc: L('Uno ahora y otro cada 40 segundos, hasta 3', 'One now and another every 40 seconds, up to 3') },
  coins: { img: COIN_IMGS[0], name: L('Monedas dobles', 'Double coins'), desc: L('Cada moneda vale por dos', 'Every coin counts twice') },
  magnet: { img: MAGNET_IMG, name: L('Imán fijo', 'Built-in magnet'), desc: L('Atrae siempre las monedas cercanas', 'Always pulls in nearby coins') },
  combo: { img: PERK_IMGS.combo, name: L('Combo rápido', 'Fast combo'), desc: L('x2 con 6 esquivados y x3 con 15', 'x2 after 6 dodges and x3 after 15') },
  powers: { img: PERK_IMGS.powers, name: L('Más poder', 'More power'), desc: L('Salen el doble de potenciadores', 'Twice as many power-ups') },
  jump: { img: PERK_IMGS.jump, name: L('Doble salto', 'Double jump'), desc: L('Salta otra vez en el aire', 'Jump again in mid-air') },
  long: { img: CLOCK_IMG, name: L('Más tiempo', 'More time'), desc: L('Los potenciadores duran un 50% más', 'Power-ups last 50% longer') },
  second: { img: PERK_IMGS.second, zen: false, name: L('Segunda vida', 'Second life'), desc: L('Te salva una vez de perder', 'Saves you once from losing') },
  near: { img: PERK_IMGS.near, name: L('Temerario', 'Daredevil'), desc: L('Pasar muy cerca da 40 puntos, no 20', 'Close calls give 40 points, not 20') },
};
const PERK_IDS = Object.keys(PERKS);
const perkEl = $('perk'), perkList = $('perk-list');
// what can come up: not the ones you have, nor those that would do nothing (the cat already jumps twice, the raccoon pulls in coins; in zen you cannot lose)
const perkPool = () => PERK_IDS.filter((k) => !perks.has(k) && !(k === 'jump' && animal.id === 'cat') && !(k === 'magnet' && animal.id === 'coon') && !(runMode === 'zen' && PERKS[k].zen === false));
function perkOptions() {
  const r = courseRand(runSeed, 6e6 + lap), a = PERK_IDS.slice(), ok = perkPool();
  for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }   // shuffled whole, so what you own does not change the order
  return a.filter((k) => ok.includes(k)).slice(0, 3);
}
function offerPerk() {                                   // the run stands still (see update) until one is picked
  perkDue = false; perkAt = runTime;
  const o = perkOptions();
  if (!o.length) return;
  perk = o; jumpHeld = false; bufT = 0; sfx.unlock(); haptic([30, 40, 30]);
  const cell = innerHeight < 420 ? 3 : 4;
  perkList.replaceChildren(...o.map((k, i) => {
    const b = document.createElement('button'), em = document.createElement('em'), p = document.createElement('span');
    b.type = 'button'; b.className = 'small'; b.dataset.perk = k; em.textContent = PERKS[k].name; p.textContent = PERKS[k].desc;
    b.append(spriteCanvas(PERKS[k].img, cell), em, p); b.addEventListener('click', () => choosePerk(i));
    return b;
  }));
  showPerk();
}
function showPerk() {                                    // hidden under the pause menu; coming back from it starts the guard again
  perkEl.hidden = !(perk && inGame && !paused);
  if (!perkEl.hidden) perkShown = performance.now();
}
function choosePerk(i) {
  if (!perk || paused || !perk[i] || performance.now() - perkShown < PERK_GUARD) return;
  const k = perk[i];
  perks.add(k); perk = null; showPerk();
  if (k === 'shield') { P.shield = Math.min(SHIELD_MAX, P.shield + 1); shieldAt = runTime; }
  stats.perks = (stats.perks || 0) | 1 << PERK_IDS.indexOf(k);
  popup(PERKS[k].name + '!', '#9be564'); sfx.power();
  clearRoad(60); saveStats(); checkAch();
}
function clearRoad(inv) { obstacles = []; patternQ = []; distSince = 0; gap = 420; P.inv = Math.max(P.inv, inv); }   // back to the run: nothing in the way and a moment of protection
function updatePerks() {
  if (!perks.has('shield') || runTime - shieldAt < SHIELD_EVERY) return;
  shieldAt = runTime;
  if (P.shield < SHIELD_MAX) { P.shield++; popup(L('Escudo +1', 'Shield +1'), '#4fc3f7'); sfx.power(); }
}
function secondLife() {                                  // a hit that would end the run: used up, and it may be offered again later
  if (!perks.delete('second')) return false;
  clearRoad(150); combo = 0; shakeT = 14; flash = 60; sfx.die(); haptic([60, 40, 60]);
  banner = { text: L('Segunda vida!', 'Second life!'), t: 120 };
  return true;
}
function perkKey(e) {                                    // keyboard: 1-3, or arrows and Enter / Space. true: the key was for this screen
  const n = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code), bs = [...perkList.children], at = bs.indexOf(document.activeElement);
  const step = { ArrowRight: 1, KeyD: 1, ArrowDown: 1, ArrowLeft: -1, KeyA: -1, ArrowUp: -1 }[e.code];
  if (n < 0 && !step && !['Enter', 'NumpadEnter', 'Space', 'KeyW', 'KeyS'].includes(e.code)) return false;
  e.preventDefault();
  if (e.repeat) return true;
  if (n >= 0) choosePerk(n % 3);
  else if (step) bs[at < 0 ? (step > 0 ? 0 : bs.length - 1) : (at + step + bs.length) % bs.length].focus();
  else if (at >= 0 && e.code !== 'KeyW' && e.code !== 'KeyS') choosePerk(at);
  return true;
}
function drawPerks() {                                   // the ones you have, small, on the ground at the right
  let x = W - insetR - 12;
  ctx.globalAlpha = 0.9;
  [...perks].reverse().forEach((k) => { x -= 18; blit(PERKS[k].img, x, GROUND + 12, 18, 18); x -= 6; });
  ctx.globalAlpha = 1;
}
