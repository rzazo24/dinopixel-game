// DinoPixel - duelos por enlace: retar a alguien a superar tu partida en el mismo recorrido.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- seeded courses ---------- */
// Every run has a seed and obstacle number n is drawn from (seed, n) alone, so two runs with the same seed meet the same
// sequence even if their scores drift apart (combos, coins...). What depends on the score (zone, birds, movers) can still differ.
const newSeed = () => (Math.random() * 4294967296) >>> 0;
function courseRand(seed, n) {                               // mulberry32
  let a = (seed ^ Math.imul(n + 1, 0x9e3779b1)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- the link ---------- */
// ?duel=<seed, base 36>.<score>.<animal>.<n|h>[.<nickname>]  Nothing is stored on the server: the link is the whole duel.
// It comes from outside, so anything odd is ignored; the name is only ever drawn as plain text.
const DUEL_MIN = 20;                                     // runs below this are not worth sharing
function parseDuel(search) {
  const m = /^([0-9a-z]{1,7})\.(\d{2,6})\.([a-z]+)\.([nh])(?:\.(.*))?$/u.exec(new URLSearchParams(search).get('duel') || '');
  const a = m && ANIMALS.find((x) => x.id === m[3]);
  if (!a || Number(m[2]) < DUEL_MIN) return null;
  const name = (m[5] || '').normalize('NFC').trim().toUpperCase();
  const ok = [...name].length <= 10 && /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name);   // same rules as the ranking nicknames
  return { seed: parseInt(m[1], 36) >>> 0, score: Number(m[2]), animal: a, mode: m[4] === 'h' ? 'hard' : 'normal', name: ok ? name : L('TU RIVAL', 'YOUR RIVAL'), best: 0, won: false };
}
const duelLink = (seed, pts, a, hard, name) => location.origin + '/?duel=' + [seed.toString(36), Math.floor(pts), a.id, hard ? 'h' : 'n'].join('.') + (name ? '.' + encodeURIComponent(name) : '');
let duel = parseDuel(location.search);                   // the duel being played, or null; it lasts until it is won or dismissed

/* ---------- menu strip (takes the place of the tag line) ---------- */
function showDuel() {
  $('duel').hidden = !duel;
  $('tag').hidden = !!duel;
  $('play').querySelector('span').textContent = duel ? L('JUGAR DUELO', 'PLAY DUEL') : L('JUGAR', 'PLAY');
  if (!duel) return;
  const pts = duel.score.toLocaleString(LOCALE), hard = duel.mode === 'hard' ? L(' en difícil', ' on hard') : '';
  $('duel-text').textContent = duel.best
    ? L('Duelo con ', 'Duel with ') + duel.name + ': ' + pts + L('. Tu mejor intento: ', '. Your best try: ') + duel.best.toLocaleString(LOCALE)
    : L('¡' + duel.name + ' te reta! ' + pts + ' puntos con ' + duel.animal.name + hard, duel.name + ' challenges you! ' + pts + ' points with the ' + duel.animal.name.toLowerCase() + hard);
}
function endDuel() {
  duel = null;
  const u = new URL(location.href); u.searchParams.delete('duel');
  history.replaceState(null, '', u);                     // a reload must not bring it back
  showDuel(); showMode();
}
$('duel-quit').addEventListener('click', () => { endDuel(); $('play').focus(); });
showDuel();
