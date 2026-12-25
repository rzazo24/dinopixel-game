// DinoPixel - utilidades: colores, almacenamiento, paletas de día/noche y zonas.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- helpers ---------- */
const $ = (id) => document.getElementById(id);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));
const mixCache = new Map();                             // the landscape asks for the same few blends hundreds of times per frame
const mix = (a, b, t) => {
  const key = a + b + t;
  let c = mixCache.get(key);
  if (!c) {
    const A = hex(a), B = hex(b);
    c = '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
    if (mixCache.size > 3000) mixCache.clear();
    mixCache.set(key, c);
  }
  return c;
};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};
// Seasons: Halloween Oct 24 - Nov 2 (bats, candies, pumpkins, a graveyard zone, seasonal shop items),
// Christmas Dec 15 - Jan 6 (falling snow, presents, Christmas trees, seasonal shop items).
// Inside Christmas there are two short parties (PARTY): New Year (Dec 31 - Jan 1: fireworks, grapes, always night)
// and the Three Kings (Jan 5 - 6: guiding star and camels).
// ?season=halloween / christmas / newyear / kings / off forces it (tests).
function seasonOf(d) {
  const m = d.getMonth(), day = d.getDate();
  if ((m === 9 && day >= 24) || (m === 10 && day <= 2)) return 'halloween';
  if ((m === 11 && day >= 15) || (m === 0 && day <= 6)) return 'christmas';
  if (d.getFullYear() === 2026 && ((m === 10 && day >= 8) || m === 11)) return 'christmas';   // 2026 only: Christmas from Nov 8
  return null;
}
function partyOf(d) {
  const m = d.getMonth(), day = d.getDate();
  if ((m === 11 && day === 31) || (m === 0 && day === 1)) return 'newyear';
  return m === 0 && (day === 5 || day === 6) ? 'kings' : null;
}
const FORCED = (/[?&]season=(\w+)/.exec(location.search) || [])[1];
const PARTY = FORCED ? (['newyear', 'kings'].includes(FORCED) ? FORCED : null) : partyOf(new Date());
const SEASON = PARTY ? 'christmas' : FORCED ? (['halloween', 'christmas'].includes(FORCED) ? FORCED : null) : seasonOf(new Date());
const seasonStale = (d = new Date()) => !FORCED && (seasonOf(d) !== SEASON || partyOf(d) !== PARTY);   // the app stayed open into another season
const newYear = (d = new Date()) => d.getFullYear() + (d.getMonth() === 0 ? 0 : 1);   // the year being welcomed
const NEWYEAR = PARTY === 'newyear', KINGS = PARTY === 'kings';
const HALLOWEEN = SEASON === 'halloween', CHRISTMAS = SEASON === 'christmas';
const SEASON_NAME = { halloween: 'Halloween', christmas: L('Navidad', 'Christmas') };
const inSeason = (x, owned) => !x.season || x.season === SEASON || owned.includes(x.id);   // seasonal shop items: on sale only in season, kept forever
document.documentElement.classList.toggle('halloween', HALLOWEEN);   // seasonal colors for the menu and screens (style.css)
document.documentElement.classList.toggle('christmas', CHRISTMAS);
if (SEASON) document.querySelector('meta[name=theme-color]').setAttribute('content', HALLOWEEN ? '#1c0f2e' : '#0f2a22');   // system bars, if any, blend with the menu
const pad = (n) => String(Math.floor(n)).padStart(5, '0');

const DAY = { skyT: '#6ec6f0', skyB: '#d4f1fc', hill1: '#a8dba0', hill2: '#7cc47a', ground: '#e0c48a', lip: '#8a6a3a', speck: '#b89860', cloud: '#ffffff', hud: '#2c2c2c' };
// Zones: the scenery and obstacles change every BIOME_LEN points (colors blend over ~2 s)
const BIOME_LEN = 1500;
const BIOMES = [
  { id: 'desert', name: L('Desierto', 'Desert'), obs: ['cactus'], day: {}, night: {} },
  { id: 'snow', name: L('Nieve', 'Snow'), obs: ['snowman', 'pine'],
    day: { skyB: '#e8f6fc', hill1: '#cfe0ee', hill2: '#a3bfd6', ground: '#f4f8fb', lip: '#9fb6c9', speck: '#cfdde8' },
    night: { hill1: '#3a4a73', hill2: '#2c3a5e', ground: '#4f5d84', lip: '#28304d', speck: '#6a78a0' } },
  { id: 'city', name: L('Ciudad', 'City'), obs: ['cone', 'hydrant'], skyline: true,
    day: { hill1: '#9aa7b8', hill2: '#6f7d91', ground: '#7a7a82', lip: '#4a4a52', speck: '#c9c9cf' },
    night: { hill1: '#2a2f4a', hill2: '#1e2238', ground: '#2c2c38', lip: '#15151d', speck: '#8a8060' } },
  { id: 'jungle', name: L('Selva', 'Jungle'), obs: ['bush', 'stump'],
    day: { skyB: '#dff7d6', hill1: '#5fae5a', hill2: '#2f8a4a', ground: '#7a5532', lip: '#3e2a18', speck: '#a07a4a' },
    night: { hill1: '#1f4a3a', hill2: '#163828', ground: '#3a2a20', lip: '#1a1210', speck: '#5a4630' } },
  { id: 'volcano', name: L('Volcán', 'Volcano'), obs: ['rock', 'lava'],
    day: { skyT: '#e98a5a', skyB: '#fcd6a8', hill1: '#9a6252', hill2: '#6a3e34', ground: '#5a4640', lip: '#e2572a', speck: '#ff8a3a' },
    night: { skyT: '#1e0c14', skyB: '#4a1e2a', hill1: '#4a2228', hill2: '#33161c', ground: '#2e2020', lip: '#c2401e', speck: '#ff7030' } },
];
const NIGHT = { skyT: '#0d0f2b', skyB: '#2a2d5c', hill1: '#2d3a63', hill2: '#212b4d', ground: '#3b3452', lip: '#1c1830', speck: '#554c72', cloud: '#4a5080', hud: '#e8e8ff' };
if (HALLOWEEN) {
  Object.assign(NIGHT, { skyT: '#1a0a2a', skyB: '#6a2a4a', hill1: '#3a2050', hill2: '#2a1640', cloud: '#5a3a6a' });   // purple-orange nights
  BIOMES.push({ id: 'graveyard', name: L('Cementerio', 'Graveyard'), obs: ['tomb', 'pumpkin'],
    day: { skyT: '#8a6a9a', skyB: '#e8b88a', hill1: '#5a4a6a', hill2: '#3e3250', ground: '#4a4238', lip: '#2a2420', speck: '#6a5e50' },
    night: { hill1: '#2a1f3a', hill2: '#1e1630', ground: '#2a2420', lip: '#14100c', speck: '#4a3e30' } });
}
if (CHRISTMAS) BIOMES.push({ id: 'northpole', name: L('Polo Norte', 'North Pole'), obs: ['present', 'xtree'],   // Christmas: sixth zone after the volcano
  day: { skyT: '#7ab8e0', skyB: '#f0f8ff', hill1: '#e4eef6', hill2: '#c2d6e6', ground: '#fbfdff', lip: '#a8c0d4', speck: '#d4e2ee' },
  night: { skyT: '#071a2a', skyB: '#1a4a5a', hill1: '#2e4a66', hill2: '#223a54', ground: '#5a6e8a', lip: '#2a3650', speck: '#8ab0d0' } });

function slideTo(box, sel) {                              // a row that slides sideways: its chosen element, to the middle
  const b = box.querySelector(sel), r = box.getBoundingClientRect();
  if (b && box.scrollWidth > box.clientWidth) { const q = b.getBoundingClientRect(); box.scrollLeft += q.left + q.width / 2 - r.left - r.width / 2; }
}
