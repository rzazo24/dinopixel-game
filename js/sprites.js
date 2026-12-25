// DinoPixel - constantes, sprites de animales y obstáculos, dibujo de sprites.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- constants ---------- */
let W = 600, H = 200, GROUND = 160;                     // logical size (adapts to the screen), ground line
const S = 3;                                            // sprite scale
const GRAV = 0.6, JUMP_V = 12, START_SPEED = 6, MAX_SPEED = 13;
const FOX_CD = 480;                                      // frames (~8 s) the fox needs to recharge its bird dodge
const RAM_CD = 1200;                                     // frames (~20 s) the rhino needs before the next charge
const SPEED_RAMP = 14000;                               // how gradually the speed approaches MAX_SPEED (bigger = slower ramp; hard mode has its own)
const PX = 50;                                          // player x
const SP = 16;                                          // animal sprite size in cells

/* ---------- pixel sprites ---------- */
const QUAD_LEGS = [
  ['..aa........aa..', '..aa........aa..', '..aaa......aaa..'],
  ['....aa....aa....', '....aa....aa....', '....aaa...aaa...'],
];
const BIPED_LEGS = (ch) => [
  ['......X...X.....', '......X...X.....', '.....XX...XX....'].map((r) => r.replace(/X/g, ch)),
  ['......X....X....', '......X....X....', '......XX..XXX...'].map((r) => r.replace(/X/g, ch)),
];

const ANIMALS = [
  {
    id: 'dino', name: 'Dino',
    pal: { a: '#4caf50', b: '#b6e388', k: '#1a1a1a' },
    body: [
      '........aaaaaa..', '.......aaaaaaaa.', '.......aakaaaaa.', '.......aaaaaaaa.',
      '.......aaaaa....', '.......aaaaaaa..', 'a.....aaaaa.....', 'aa...aaaaaaa.a..',
      'aaa.aaaaaaaaaa..', '.aaaaabbbbbbaa..', '..aaabbbbbbaa...', '...aaaaaaaa.....',
      '....aaaaaa......',
    ],
    legs: [      // a real stride: one leg planted, the other lifted, then swapped
      ['....aa..aa......', '....aa..........', '....aaa.........'],
      ['....aa..aa......', '........aa......', '........aaa.....'],
    ],
  },
  {
    id: 'cat', name: L('Gato', 'Cat'),
    pal: { a: '#f0a030', b: '#fcd58a', c: '#e0607e', k: '#1a1a1a' },
    body: [
      '..........a....a', '..........aa..aa', '..........aaaaaa', '..........akaaka',
      'a.........aaccaa', 'a..........aaaa.', 'aa.aaaaaaaaaaa..', '.aaaaabbbbaaaaa.',
      '..aaaaaaaaaaaa..', '..aaaaaaaaaaaa..', '..aabbbbbbbbaa..', '..aaaaaaaaaaaa..',
      '..aaaaaaaaaaaa..',
    ],
    legs: QUAD_LEGS,
  },
  {
    id: 'dog', name: L('Perro', 'Dog'),
    pal: { a: '#b9783c', b: '#7a4a20', c: '#1a1a1a', k: '#1a1a1a' },
    body: [
      '..........aaaa..', '.........aaaaaa.', '.........baakaaa', '.........baaaaac',
      '.........bbaaaaa', '..........aaaaa.', 'a.aaaaaaaaaaaa..', 'aaaaaaaaaaaaaa..',
      '.aaaaaaaaaaaaa..', '..aaaaaaaaaaaa..', '..aabbbbbbbbaa..', '..aaaaaaaaaaaa..',
      '..aaaaaaaaaaaa..',
    ],
    legs: QUAD_LEGS,
  },
  {
    id: 'bunny', name: L('Conejo', 'Bunny'),
    pal: { a: '#d9c7f0', b: '#f4a6b8', c: '#e0607e', w: '#ffffff', k: '#1a1a1a' },
    body: [
      '..........aa.aa.', '..........ab.ab.', '..........ab.ab.', '..........aa.aa.',
      '..........aaaaaa', '..........akaaka', '..........aaacca', '...........aaaa.',
      '..aaaa.aaaaaaa..', '.aaaaaaaaaaaaa..', 'wwaaaaaaaaaaaa..', 'wwaabbbbbbbbaa..',
      '..aaaaaaaaaaaa..',
    ],
    legs: QUAD_LEGS,
  },
  {
    id: 'chick', name: L('Gallina', 'Chicken'),
    pal: { a: '#fafafa', w: '#cfcfcf', r: '#e03030', c: '#f5a623', k: '#1a1a1a' },
    body: [
      '..........rrr...', '.........aaaaa..', '.........aakaaac', '.........aaaaac.',
      '.........aar....', '........aaaaa...', '..a....aaaaaaa..', '..aa.aaaaaaaaa..',
      '...aaaaaaaaaaa..', '...aawwwwwwaa...', '....aawwwwaa....', '.....aaaaaa.....',
      '......aaaa......',
    ],
    bodyUp: [                          // wing raised behind the back (flap frame)
      '..........rrr...', '.........aaaaa..', '.........aakaaac', '.........aaaaac.',
      '.........aar....', '...www..aaaaa...', '..awww.aaaaaaa..', '..aawwaaaaaaaa..',
      '...aaaaaaaaaaa..', '...aaaaaaaaaaa..', '....aaaaaaaa....', '.....aaaaaa.....',
      '......aaaa......',
    ],
    legs: BIPED_LEGS('c'),
  },
  {
    id: 'peng', name: L('Pingüino', 'Penguin'),
    pal: { a: '#34548f', w: '#f5f5f5', c: '#f5a623', k: '#ffffff' },
    body: [
      '.......aaaaaa...', '......aaaaaaaa..', '......aaaaakaaac', '......aaaaaaacc.',
      '......aaaaaaaa..', '.....aaawwwaaa..', '....aaawwwwwaaa.', '....aaawwwwwaaa.',
      '....aaawwwwwaaa.', '....aaawwwwwaaa.', '.....aawwwwwaa..', '.....aaawwwaa...',
      '......aaaaaa....',
    ],
    legs: [
      ['......cc.cc.....', '......cc.cc.....', '....ccc..ccc....'],
      ['......cc.cc.....', '......cc.cc.....', '......ccc.ccc...'],
    ],
  },
  {
    id: 'frog', name: L('Rana', 'Frog'),
    pal: { a: '#5fbf4a', b: '#cdeb8b', d: '#2e6b2a', k: '#1a1a1a', w: '#ffffff' },
    body: [
      '................', '................', '................', '.........aa.aa..',
      '........awkawka.', '........aaaaaaa.', '...aaaaaaaaaaaaa', '..aaaaaaaaaadddd',
      '.aaaaaaaaaaaaaa.', '.aabbbbbbbbbbaa.', '.aabbbbbbbbbbaa.', '..aaaaaaaaaaaa..',
      '..aaa......aaa..',
    ],
    legs: [
      ['.aaa......aaa...', '.aa........aa...', 'aaaa......aaaa..'],
      ['..aa.....aa.....', '..aa.....aa.....', '.aaaa...aaaa....'],
    ],
  },
  {
    id: 'fox', name: L('Zorro', 'Fox'),
    pal: { a: '#e8762c', w: '#fff3e0', d: '#4a2a14', k: '#1a1a1a' },
    body: [
      '...........a..a.', '..........aa.aa.', '..........aaaaa.', '..........akaaww',
      '..........aaawwk', '...........aww..', 'ww.aaaaaaaaaa...', 'awaaaaaaaaaaa...',
      'aaa.aaaaaaaaaa..', '....awwwwwwaa...', '....aaaaaaaaa...', '....aaaaaaaaa...',
      '....aa.....aa...',
    ],
    legs: [
      ['....dd.....dd...', '....dd.....dd...', '...ddd....ddd...'],
      ['.....dd...dd....', '.....dd...dd....', '....ddd..ddd....'],
    ],
  },
  {
    id: 'turtle', name: L('Tortuga', 'Turtle'),
    pal: { s: '#3f8f4a', S: '#2a6a35', h: '#9ccf6e', k: '#1a1a1a', b: '#d8c78a' },
    body: [
      '................', '................', '................', '................',
      '................', '.....ssssss.....', '....sSsSsSss....', '...sSSsSSsSss.hh',
      '..sssssssssss.hk', '..ssSsssSsssshhh', '.bbbbbbbbbbbbb..', '..bbbbbbbbbbb...',
      '...bbbbbbbbb....',
    ],
    legs: [
      ['...hh.....hh....', '...hh.....hh....', '..hhh....hhh....'],
      ['....hh...hh.....', '....hh...hh.....', '...hhh..hhh.....'],
    ],
  },
  {
    id: 'hedge', name: L('Erizo', 'Hedgehog'),
    pal: { s: '#6b4a36', t: '#a8825e', f: '#f0cfa0', d: '#c98f5e', k: '#1a1a1a' },
    body: [
      '................', '................', '......t..t......', '...t..st.st.t...',
      '...st.sssss.st..', '.t.ssssssssssst.', '.st.stssstssss..', '..sssssssssssff.',
      'tssstssstssfffff', '.sssssssssffkfff', '..sstssstssffffk', '.tsssssssfffffff',
      '..ssdddddddfff..',
    ],
    legs: [
      ['...dd......dd...', '...dd......dd...', '...ddd.....ddd..'],
      ['....dd....dd....', '....dd....dd....', '....ddd...ddd...'],
    ],
    rolled: [                                            // rolled up, 13x13: two poses, also drawn a quarter turn round
      [
        '....t...t....', '..t.ss.ss.t..', '..sssssssss..', 't.ssttsssss.t', '.sstssssstss.',
        '.ssssssssstss', 'tsssssdsssss.', '.sstssssssst.', '.sstsssstsss.', 't.sssstttss.t',
        '..sssssssss..', '..t.ss.ss.t..', '....t...t....',
      ],
      [
        '..t...t...t..', '...ss.s.ss...', 't.sssssssss.t', '.sssstsssss..', '.sstssssttss.',
        'tsstssssssss.', '.sssssdssssst', '.sssssssstsst', '.ssttsssstss.', '..sssssssss..',
        't.ssssttsss.t', '...ss.s.ss...', '..t...t...t..',
      ],
    ],
  },
  {
    id: 'roo', name: L('Canguro', 'Kangaroo'),
    pal: { a: '#c98a52', b: '#f0d2a4', d: '#8f5a30', k: '#1a1a1a', p: '#e59a94' },
    body: [
      '..........a.a...', '..........apap..', '..........aaaaa.', '..........aakaaa',
      '..........aaaaak', '..........aaaaa.', '.........aaaa...', '........aaaaaa..',
      '.......aabbadd..', '......aaabba.d..', 'a....aaaabbb....', 'aa..aaaaabba....',
      '.aaaaaaaaaa.....',
    ],
    legs: [
      ['..aa..aaa.......', '......aaa.......', '......ddddd.....'],
      ['..aa...aaa......', '.........aa.....', '........dddd....'],
    ],
  },
  {
    id: 'rhino', name: L('Rino', 'Rhino'),
    pal: { a: '#8f98a3', b: '#6f7883', c: '#c3cad1', h: '#f3ead2', k: '#1a1a1a' },
    body: [
      '................', '................', '................', '...........a....',
      '...aaaaa..aab...', '..aaaaaaaaaaa..h', '.aaaaaaaaaaaa.hh', '.aaaabaaaakaahh.',
      'baaaabaaaaaaaah.', 'b.aaabaaaaaaaaa.', '.aaaabaaaaaaaaa.', '.aaaaaabaaabbb..',
      '..accccccca.....',
    ],
    legs: [
      ['..aaa....aaa....', '..aaa....aaa....', '..bbb....bbb....'],
      ['...aaa..aaa.....', '...aaa..aaa.....', '...bbb..bbb.....'],
    ],
  },
  {
    id: 'coon', name: L('Mapache', 'Raccoon'),
    pal: { a: '#8a8f98', b: '#c9ced6', d: '#3a3d47', w: '#f4f4f4', k: '#1a1a1a' },
    body: [
      '................', '..........d...d.', '..........da.ad.', '.dd.......aaaaa.',
      'dddb......waaaww', 'bbbdd.....dkwdkw', '.ddddb....wwwwww', '.dbbbb.....wwkw.',
      '..bbdaaaaaaaww..', '...ddaaaaaaaaa..', '....aaaaaaaaaa..', '....abbbbbbbaa..',
      '....aaaaaaaaaa..',
    ],
    legs: [
      ['....aa.....aa...', '....dd.....dd...', '....ddd....ddd..'],
      ['.....aa...aa....', '.....dd...dd....', '.....ddd..ddd...'],
    ],
  },
];

const CACTUS = [
  '....gg....', '...ggGg...', '...ggGg.g.', '.g.ggGg.g.', '.g.ggGg.g.', '.ggggGg.gg',
  '..gggGggg.', '...ggGg...', '...ggGg...', '...ggGg...', '...ggGg...', '...ggGg...', '...ggGg...',
];
const CACTUS_PAL = { g: '#2e8b3d', G: '#1f6b2b' };
const BIRD = [
  [
    '......pp......', '.....pppp.....', 'cc..ppppppp...', 'ccpkpppppppppp', '.cpppppppppp..',
    '..pppppppp....', '....pppp......', '..............', '..............',
  ],
  [
    '..............', '..............', 'cc............', 'ccpkpppppppppp', '.cpppppppppp..',
    '...pppppppp...', '....pppppp....', '.....pppp.....', '......pp......',
  ],
];
const BIRD_PAL = { p: '#7a4fb5', c: '#f5a623', k: '#ffffff' };
// Sprites get a 1-cell transparent margin that holds an automatic dark outline.
// Always draw them with blit(), which accounts for that margin.
function sprite(rows, pal, outline = '#1b1b2b') {
  const w = rows[0].length, h = rows.length;
  const c = document.createElement('canvas');
  c.width = w + 2;
  c.height = h + 2;
  const g = c.getContext('2d');
  const on = (x, y) => x >= 0 && x < w && y >= 0 && y < h && !!pal[rows[y][x]];
  if (outline) {
    g.fillStyle = outline;
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) g.fillRect(x + 1, y + 1, 1, 1);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (on(x, y)) { g.fillStyle = pal[rows[y][x]]; g.fillRect(x + 1, y + 1, 1, 1); }
  }
  return c;
}
// draw `img` so that its art (without the outline margin) fills x, y, w, h
function blit(img, x, y, w, h) {
  const cx = w / (img.width - 2), cy = h / (img.height - 2);
  ctx.drawImage(img, x - cx, y - cy, img.width * cx, img.height * cy);
}

// All the frames of an animal for a given palette (running, and wings up for animals that flap)
function buildLooks(a, pal, gear) {
  const mk = (body, legs) => { const rows = [...body, ...legs].map((r) => r.padEnd(SP, '.')); return sprite(gear ? gearRows(rows, gear) : rows, gear ? { ...pal, ...GEAR_PAL } : pal); };
  const looks = { frames: a.legs.map((l) => mk(a.body, l)) };
  if (a.bodyUp) looks.framesUp = a.legs.map((l) => mk(a.bodyUp, l));   // animals with flapping wings get a second set
  if (a.rolled) looks.ball = a.rolled.map((b) => sprite(b, pal));
  return looks;
}
ANIMALS.forEach((a) => Object.assign(a, buildLooks(a, a.pal)));

// Colour skins (bought in the shop): recolour every palette entry except near-black and near-white (eyes, outlines, teeth)
const SKINS = [
  { id: 'base', name: L('Original', 'Original'), price: 0 },
  { id: 'gold', name: L('Dorado', 'Gold'), price: 300, f: (h, s, l) => [45, Math.max(s, 0.75), l] },
  { id: 'shadow', name: L('Sombra', 'Shadow'), price: 300, f: (h, s, l) => [h, s * 0.15, l * 0.55] },
  { id: 'ice', name: L('Hielo', 'Ice'), price: 300, f: (h, s, l) => [195, s * 0.8, Math.min(0.85, l + 0.1)] },
  { id: 'candy', name: L('Chicle', 'Bubblegum'), price: 300, f: (h, s, l) => [320, Math.max(s, 0.6), Math.min(0.8, l + 0.05)] },
  // seasonal: only on sale during their season (see SEASON in helpers.js); once bought they stay
  { id: 'zombie', name: L('Zombi', 'Zombie'), price: 300, season: 'halloween', f: (h, s, l) => [95, s * 0.4 + 0.1, l * 0.85] },
  { id: 'ghost', name: L('Fantasma', 'Ghost'), price: 300, season: 'halloween', f: (h, s, l) => [235, s * 0.12, Math.min(0.88, l * 0.45 + 0.5)] },
  { id: 'elf', name: L('Elfo', 'Elf'), price: 300, season: 'christmas', f: (h, s, l) => [130, Math.max(s, 0.55), l * 0.9] },
  { id: 'ginger', name: L('Jengibre', 'Gingerbread'), price: 300, season: 'christmas', f: (h, s, l) => [28, Math.max(s, 0.55), l * 0.75] },
];
function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function hslToHex(h, s, l) {
  s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
function skinPal(pal, skin) {
  const out = {};
  for (const [k, hex] of Object.entries(pal)) {
    const [h, s, l] = hexToHsl(hex);
    out[k] = l < 0.15 || l > 0.9 ? hex : hslToHex(...skin.f(h, s, l));
  }
  return out;
}
const lookCache = {};
function looksOf(a, skinId, gearId = 'none') {
  const skin = SKINS.find((x) => x.id === skinId), gear = GEAR.find((x) => x.id === gearId && x.id !== 'none');
  if ((!skin || !skin.f) && !gear) return a;
  const key = a.id + ':' + skinId + ':' + gearId;
  return lookCache[key] || (lookCache[key] = buildLooks(a, skin && skin.f ? skinPal(a.pal, skin) : a.pal, gear && gear.id));
}

// Gear (shop "Accesorios"): one per animal, each with a small power (see engine.js). Drawn by recolouring cells of the
// animal's own rows: goggles across the eye row, collar / scarf around the neck (2 rows below the eyes), boots on the feet.
const GEAR = [
  { id: 'none', name: L('Sin accesorio', 'No gear'), price: 0 },
  { id: 'boots', name: L('Botas con muelles', 'Spring boots'), price: 500, desc: L('Saltas un 15% más alto', 'Jump 15% higher'), icon: ['.BB.....', '.BB.....', '.BBBBB..', '.BBBBBB.', '..N..N..', '.N..N...'] },
  { id: 'scarf', name: L('Bufanda magnética', 'Magnet scarf'), price: 400, desc: L('El imán dura 10 s y atrae desde más lejos', 'The magnet lasts 10 s and reaches further'), icon: ['RRRRRRR.', 'RWRWRWR.', '.....RR.', '.....RW.', '.....RR.'] },
  { id: 'collar', name: L('Collar de la suerte', 'Lucky collar'), price: 600, desc: L('Salen muchas más monedas', 'Many more coins show up'), icon: ['C......C', '.C....C.', '..CCCC..', '...YY...', '...YY...'] },
  { id: 'goggles', name: L('Gafas de aviador', 'Aviator goggles'), price: 700, desc: L('Los pájaros avisan antes de llegar', 'Birds are announced before they arrive'), icon: ['.GG..GG.', 'GLLGGLLG', 'GLLGGLLG', '.GG..GG.'] },
];
const GEAR_PAL = { G: '#2c2c3a', L: '#7fe0ff', C: '#ffd23f', Y: '#ffd23f', R: '#e53935', W: '#ffffff', B: '#c0392b', N: '#cfd8dc' };   // capitals only: animal palettes use lowercase (and the turtle's S, unused here)
GEAR.forEach((g) => { if (g.icon) g.img = sprite(g.icon, GEAR_PAL); });
function gearRows(rows, gear) {
  const r = rows.map((x) => [...x]), eye = r.findIndex((x) => x.includes('k'));
  const set = (y, x, c) => { if (y >= 0 && y < r.length && x >= 0 && x < SP) r[y][x] = c; };
  if (gear === 'boots') [SP - 2, SP - 1].forEach((y) => r[y].forEach((c, x) => { if (c !== '.') r[y][x] = 'B'; }));
  else if (gear === 'goggles' && eye >= 0) {
    const ks = r[eye].map((c, x) => (c === 'k' ? x : -1)).filter((x) => x >= 0);
    for (let x = Math.min(...ks) - 1; x <= Math.max(...ks) + 1; x++) set(eye, x, ks.includes(x) ? 'L' : 'G');
  } else if (eye >= 0) {                                   // collar / scarf: the last few cells of the neck row
    const y = eye + 2, row = r[y];
    let end = row.length - 1; while (end > 0 && row[end] === '.') end--;
    let start = end; while (start > 0 && row[start - 1] !== '.' && end - start < 4) start--;
    for (let x = start; x <= end; x++) row[x] = gear === 'scarf' ? ((x - start) % 2 ? 'W' : 'R') : 'C';
    if (gear === 'scarf') { set(y + 1, start - 1, 'R'); set(y + 2, start - 1, 'R'); }   // the scarf's tail flaps behind
    else set(y + 1, (start + end) >> 1, 'Y');                                            // the lucky tag
  }
  return r.map((x) => x.join(''));
}

// Hats (bought in the shop, one per animal): drawn on top of the head. HEAD = [centre column, top row] of each
// animal's head in its 16x16 grid; the hat's bottom row overlaps that top row.
const HEAD = { dino: [10.5, 0], cat: [12.5, 1], dog: [11.5, 0], bunny: [12.5, 0], chick: [11, 1], peng: [9.5, 0], frog: [11.5, 3], fox: [12.5, 1], turtle: [14.5, 7], hedge: [9.5, 4], roo: [12, 1], rhino: [10.5, 4], coon: [12.5, 2] };
const HAT_PAD = 6;                                       // extra rows above the 16x16 grid so tall hats fit
const HATS = [
  { id: 'none', name: L('Sin sombrero', 'No hat'), price: 0 },
  { id: 'cap', name: L('Gorra', 'Cap'), price: 150, rows: ['..rrrr....', '.rrwrrr...', '.rrrrrrrrr'], pal: { r: '#e53935', w: '#ffffff' }, dx: 1 },
  { id: 'top', name: L('Chistera', 'Top hat'), price: 250, rows: ['.kkkkk.', '.kkkkk.', '.kkkkk.', '.rrrrr.', 'kkkkkkk'], pal: { k: '#2c2c3a', r: '#c62828' } },
  { id: 'cowboy', name: L('Vaquero', 'Cowboy'), price: 300, rows: ['...bbb...', '..bbbbb..', '..ddddd..', 'bbbbbbbbb'], pal: { b: '#a0672e', d: '#5e3a1e' } },
  { id: 'santa', name: L('Papá Noel', 'Santa'), price: 400, rows: ['......ww', '....rrrw', '...rrrr.', '..rrrrr.', '.wwwwwww'], pal: { r: '#d32f2f', w: '#f5f5f5' } },
  { id: 'crown', name: L('Corona', 'Crown'), price: 600, rows: ['y..y..y', 'yy.y.yy', 'yyyyyyy', 'yryybyy'], pal: { y: '#ffd23f', r: '#e53935', b: '#3f7fe0' } },
  { id: 'witch', name: L('Bruja', 'Witch'), price: 250, season: 'halloween', rows: ['.....k...', '....kk...', '...kkk...', '...kkkk..', '..kpppk..', 'kkkkkkkkk'], pal: { k: '#2c1f3a', p: '#8e44ad' } },
  { id: 'pumpkin', name: L('Calabaza', 'Pumpkin'), price: 350, season: 'halloween', rows: ['...gg..', '.ooOoo.', 'ooyOyoo', 'oOoOoOo', '.ooOoo.'], pal: { o: '#f28a1a', O: '#c4600e', g: '#3a7a2a', y: '#ffd23f' } },
  { id: 'antlers', name: L('Reno', 'Reindeer'), price: 300, season: 'christmas', rows: ['b.b...b.b', 'bb.....bb', '.bb...bb.', '..bbbbb..'], pal: { b: '#7a4a24' } },
  { id: 'elfhat', name: L('Gorro de elfo', 'Elf hat'), price: 300, season: 'christmas', rows: ['......y', '.....gg', '....ggg', '...gggg', '..ggggg', '.rrrrrrr'], pal: { g: '#2e9a4a', r: '#d32f2f', y: '#ffd23f' } },
];
HATS.forEach((h) => { if (h.rows) h.img = sprite(h.rows, h.pal); });
// an animal frame with a hat on it: a taller canvas (HAT_PAD more rows on top)
function withHat(frame, a, hat) {
  const c = document.createElement('canvas');
  c.width = frame.width; c.height = frame.height + HAT_PAD;
  const g = c.getContext('2d');
  g.drawImage(frame, 0, HAT_PAD);
  const [cx, top] = HEAD[a.id] || [8, 0], w = hat.rows[0].length, h = hat.rows.length;
  const x0 = Math.max(0, Math.min(SP - w, Math.round(cx - w / 2) + (hat.dx || 0)));
  g.drawImage(hat.img, x0, HAT_PAD + top - h + 1);       // hat art at (x0, top-h+1) in grid cells; both canvases carry a 1-cell margin
  return c;
}
const dressCache = {};
// everything the player looks like: colour skin + hat. `pad` = extra rows on top (0 without a hat).
function dressedLooks(a, skinId, hatId, gearId = 'none') {
  const lk = looksOf(a, skinId, gearId), hat = HATS.find((x) => x.id === hatId);
  if (!hat || !hat.rows) return Object.assign({ pad: 0 }, lk, { pad: 0 });
  const key = a.id + ':' + skinId + ':' + hatId + ':' + gearId;
  if (!dressCache[key]) {
    dressCache[key] = { pad: HAT_PAD, frames: lk.frames.map((f) => withHat(f, a, hat)), ball: lk.ball };
    if (lk.framesUp) dressCache[key].framesUp = lk.framesUp.map((f) => withHat(f, a, hat));
  }
  return dressCache[key];
}
const cactusImg = sprite(CACTUS, CACTUS_PAL);
// pickups: a spinning coin (face / edge), the shield bubble and the magnet
const COIN_PAL = { o: '#b8860b', y: '#ffd23f', w: '#fff6b0' };
const COIN_IMGS = [
  sprite(['..ooo..', '.oyyyo.', 'oywyyyo', 'oywyyyo', 'oyyyyyo', '.oyyyo.', '..ooo..'], COIN_PAL),
  sprite(['...o...', '..oyo..', '..owo..', '..owo..', '..oyo..', '..oyo..', '...o...'], COIN_PAL),
];
// Halloween: coins become wrapped candies (same spin: face / edge)
const CANDY_PAL = { o: '#b06ad8', c: '#ff8a1a', w: '#fff2c0', b: '#ffd23f' };
const CANDY_IMGS = [
  sprite(['o.....o', 'oocccoo', 'ocwccco', 'occcbco', 'ocbccco', 'oocccoo', 'o.....o'], CANDY_PAL),
  sprite(['...o...', '..ooo..', '..cwc..', '..ccc..', '..cbc..', '..ooo..', '...o...'], CANDY_PAL),
];
// Christmas: coins become presents (same spin: face / edge)
// New Year grapes (they replace the presents on Dec 31 and Jan 1): a bunch, with a glint on the second frame
const GRAPE_PAL = { g: '#b6e36a', G: '#6aa82e', w: '#f6ffe0', b: '#7a4a24', l: '#2e8a3a' };
const GRAPE_IMGS = ['w', 'g'].map((k) => sprite(['...bll.', '...b.l.', 'gGgGgG.', 'G' + k + 'GgGg.', '.GgGgG.', '..G' + (k === 'w' ? 'g' : 'w') + 'G..', '...G...'], GRAPE_PAL));
// One of the Three Kings on a camel (only its silhouette is drawn, walking over the far hills)
const CAMEL_LEGS = [['..ss..ss....ss..ss..', '..s....s....s....s..', '..s....s....s....s..'], ['..ss..ss....ss..ss..', '...s..s......s..s...', '...s..s......s..s...']];
const CAMEL_IMGS = CAMEL_LEGS.map((legs) => sprite(['.......s.s.s........', '.......sssss........', '........sss.........', '........sss.....sss.', '.......sssss....ssss', '......sssssss...ss..', '.....sssssssss..ss..',
  '..ssssssssssssssss..', '.sssssssssssssssss..', 's.ssssssssssssss....', 's.sssssssssssss.....', ...legs].map((r) => r.padEnd(20, '.')), { s: '#ffffff' }, null));
const GIFT_PAL = { r: '#d32f2f', R: '#9a1f1f', y: '#ffd23f' };
const GIFT_IMGS = [
  sprite(['.y...y.', '..y.y..', 'rrryrrr', 'yyyyyyy', 'rrryrrR', 'rrryrrR', 'RRRyRRR'], GIFT_PAL),
  sprite(['...y...', '...y...', '..ryr..', '..yyy..', '..ryR..', '..ryR..', '..RyR..'], GIFT_PAL),
];
const SHIELD_IMG = sprite([
  '..ccccc..', '.cwwbbbc.', 'cwbbbbbbc', 'cbbbbbbbc', 'cbbbbbbbc', 'cbbbbbbbc', 'cbbbbbbbc', '.cbbbbbc.', '..ccccc..',
], { c: '#1f6fb2', b: '#4fc3f7', w: '#ffffff' });
const MAGNET_IMG = sprite([
  'ss.....ss', 'ss.....ss', 'rr.....rr', 'rr.....rr', 'rr.....rr', 'rrr...rrr', '.rrrrrrr.', '..rrrrr..',
], { r: '#e53935', s: '#cfd8dc' });
const STAR_IMG = sprite([
  '....y....', '...ywy...', '...ywy...', 'yyywyyyyy', '.yyyyyyy.', '..yyyyy..', '..yyyyy..', '.ooo.ooo.', '.o.....o.',
], { y: '#ffd23f', w: '#ffffff', o: '#f39a1f' });
const CLOCK_IMG = sprite([
  '..ggggg..', '.gwwkwwg.', 'gwwwkwwwg', 'gwwwkwwwg', 'gwwwkkkwg', 'gwwwwwwwg', 'gwwwwwwwg', '.gwwwwwg.', '..ggggg..',
], { g: '#7e57c2', w: '#ffffff', k: '#2a2a3a' });
const ROCKET_IMG = sprite([
  '....r....', '...rrr...', '...www...', '...wbw...', '...www...', '..rwwwr..', '.rrwwwrr.', '.r.fff.r.', '....f....',
], { r: '#e53935', w: '#f4f4ff', b: '#4fc3f7', f: '#ff8a1a' });
const RIDE_IMG = sprite([                                // the rocket in flight, under the animal
  'rr..............', 'rrr.............', '.rwwwwwwwwwwrr..', 'wwwwwbwwbwwwrrrr', '.rwwwwwwwwwwrr..', 'rrr.............', 'rr..............',
], { r: '#e53935', w: '#f4f4ff', b: '#4fc3f7' });
const PERK_IMGS = {                                        // perks without a pickup of their own (perks.js)
  combo: sprite(['....o....', '...oo....', '..ooo..o.', '.oooooooo', '.ooyyooo.', 'ooyyyyoo.', 'ooywwyoo.', '.oywwyo..', '..oooo...'], { o: '#ff8a1a', y: '#ffd23f', w: '#ffffff' }),
  powers: sprite(['ppppppppp', 'pppwwwppp', 'ppwpppwpp', 'ppppppwpp', 'ppppwwppp', 'ppppwpppp', 'ppppppppp', 'ppppwpppp', 'PPPPPPPPP'], { p: '#7e57c2', P: '#4d3382', w: '#ffffff' }),
  jump: sprite(['....g....', '...ggg...', '..ggggg..', '.ggg.ggg.', '....g....', '...ggg...', '..ggggg..', '.ggg.ggg.', '.g.....g.'], { g: '#9be564' }),
  second: sprite(['.rr...rr.', 'rwrr.rrrr', 'rwrrrrrrr', 'rrrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'], { r: '#e53935', w: '#ffffff' }),
  near: sprite(['...bbb...', '.bb...bb.', '.b.....b.', 'b...r...b', 'b..rrr..b', 'b...r...b', '.b.....b.', '.bb...bb.', '...bbb...'], { b: '#7fd0ff', r: '#e53935' }),
};
const CHICK_IMGS = ['.o...o..', '..o.o...'].map((legs) => sprite(['..yyy...', '.yyyyy..', '.yykyyoo', 'yyyyyyo.', 'ydyyyyy.', 'yddyyyy.', '.yyyyy..', legs], { y: '#ffe04a', d: '#e0a92a', k: '#1b1b2b', o: '#ff8a1a' }));   // a chick (chicks.js), two steps
const POWER_IMGS = { shield: SHIELD_IMG, magnet: MAGNET_IMG, star: STAR_IMG, clock: CLOCK_IMG, rocket: ROCKET_IMG };
// moving obstacles (one per zone), two frames each to look like they roll
function ballRows(n, marks) {                           // a filled circle with a shaded lower-right side and some marks
  const r = n / 2 - 0.5, rows = [];
  for (let y = 0; y < n; y++) {
    let row = '';
    for (let x = 0; x < n; x++) {
      const dx = x - r, dy = y - r;
      row += dx * dx + dy * dy > (r + 0.5) * (r + 0.5) ? '.' : marks.some(([mx, my]) => mx === x && my === y) ? 'm' : dx + dy > r * 0.7 ? 's' : 'f';
    }
    rows.push(row);
  }
  return rows;
}
const TUMBLE_PAL = { f: '#b08a4a', s: '#8a6630', m: '#e2c48a' };
const COCO_PAL = { f: '#7a4a24', s: '#553018', m: '#c8a070' };
const BOULDER_PAL = { f: '#6e625e', s: '#4a403c', m: '#ff7a2a' };
const SNOWBALL_PAL = { f: '#f8fbff', s: '#b9cbe0', m: '#9fb6c9' };
const CAR_ROWS = (hub) => [
  '....rrrrrrr.......', '...rwwwrwwwr......', '..rwwwwrwwwwr.....', 'yrrrrrrrrrrrrrrrr.', 'rrrrrrrrrrrrrrrrrt',
  'rrrrrrrrrrrrrrrrrr', '.rrkkkrrrrrrkkkrr.', '...k' + hub + 'k......k' + hub + 'k...', '...kkk......kkk...',
];
const MOVERS = {                                         // w/h in logical px; extra = how much faster than the ground
  tumbleweed: { w: 30, h: 30, extra: [0.25, 0.4], bounce: 22, imgs: [ballRows(10, [[2, 2], [5, 4], [7, 7], [3, 6], [6, 1]]), ballRows(10, [[7, 2], [4, 5], [2, 7], [6, 6], [3, 1]])].map((r) => sprite(r, TUMBLE_PAL)) },
  snowball: { w: 36, h: 36, extra: [0.3, 0.45], bounce: 0, imgs: [ballRows(12, [[3, 3], [7, 8]]), ballRows(12, [[8, 3], [3, 8]])].map((r) => sprite(r, SNOWBALL_PAL)) },
  coconut: { w: 27, h: 27, extra: [0.25, 0.4], bounce: 16, imgs: [ballRows(9, [[2, 2], [4, 2], [3, 4]]), ballRows(9, [[6, 2], [6, 4], [4, 3]])].map((r) => sprite(r, COCO_PAL)) },
  boulder: { w: 36, h: 36, extra: [0.3, 0.45], bounce: 0, imgs: [ballRows(12, [[3, 4], [4, 5], [8, 7], [6, 2]]), ballRows(12, [[7, 3], [6, 4], [3, 7], [9, 6]])].map((r) => sprite(r, BOULDER_PAL)) },
  car: { w: 54, h: 27, extra: [0.4, 0.55], bounce: 0, imgs: ['g', 'k'].map((h) => sprite(CAR_ROWS(h), { r: '#2f6fd6', w: '#bfe6ff', y: '#ffe680', t: '#ff4d4d', k: '#1a1a1a', g: '#cfd8dc' })) },
};
const GHOST_ROWS = (tail) => ['..wwwwww..', '.wwwwwwww.', 'wwwwwwwwww', 'wwkkwwkkww', 'wwkkwwkkww', 'wwwwwwwwww', 'wwwwkkwwww', 'wwwwwwwwww', 'wwwwwwwwww', tail];
MOVERS.ghost = { w: 30, h: 30, extra: [0.25, 0.4], bounce: 18, imgs: ['w.ww.ww.ww', 'ww.ww.ww.w'].map((t) => sprite(GHOST_ROWS(t), { w: '#f4f4ff', k: '#2a2a3a' })) };
const SLED_ROWS = (b) => [                               // Christmas: a runaway sleigh full of presents, its bell swings
  '..........' + b + '.......', '...gg.rr...r....r.', '..ggyyrrg..rrrrrr.', '.rrrrrrrrrrrrrrrr.', 'rrrrrrrrrrrrrrrr..',
  '.rrryyyyyyyyyrrr..', '..rrrrrrrrrrrrr...', 'k..k.........k....', '.kkkkkkkkkkkkkkkkk',
];
MOVERS.sled = { w: 54, h: 27, extra: [0.3, 0.45], bounce: 0, imgs: ['y', '.'].map((b) => sprite(SLED_ROWS(b), { r: '#d32f2f', g: '#2e9a4a', y: '#ffd23f', k: '#5a3a1e' })) };
const ZONE_MOVER = { desert: 'tumbleweed', snow: 'snowball', city: 'car', jungle: 'coconut', volcano: 'boulder', graveyard: 'ghost', northpole: 'sled' };
const OBST = {
  cactus: cactusImg,
  snowman: sprite([
    '...hhhh...', '...hhhh...', '..hhhhhh..', '...wwww...', '..wkwwkw..', '..wwccww..', '...wwww...',
    '..wwwwww..', '.wwwkwwww.', 'swwwwwwwws', 'swwwkwwwws', 'swwwwwwwws', '.ssssssss.',
  ], { h: '#2c2c3a', w: '#f8fbff', s: '#b9cbe0', k: '#1a1a1a', c: '#f08a24' }),
  pine: sprite([
    '....ww....', '...wggw...', '...gggg...', '..wggggw..', '..gggggg..', '.wggggggw.', '.gggggggg.',
    'wggggggggw', 'gggggggggg', '....tt....', '....tt....', '....tt....', '...tttt...',
  ], { w: '#f8fbff', g: '#2f7a55', t: '#6b4426' }),
  cone: sprite([
    '....oo....', '....oo....', '...oooo...', '...wwww...', '...oooo...', '..oooooo..', '..wwwwww..',
    '..oooooo..', '.oooooooo.', '.oooooooo.', '.oooooooo.', 'dddddddddd', 'dddddddddd',
  ], { o: '#f26a1b', w: '#ffffff', d: '#3a3a44' }),
  hydrant: sprite([
    '....rr....', '...rrrr...', '..RRRRRR..', '.rrrrrrrr.', 'rrrrrrrrrr', '.rrrrrrrr.', '..rrrrrr..',
    '..rrRrrr..', '..rrrrrr..', '..rrrrrr..', '..rrrrrr..', '.RRRRRRRR.', '.RRRRRRRR.',
  ], { r: '#d8322a', R: '#9b1f1a' }),
  bush: sprite([
    '..........', '...gg.....', '..gGgg.g..', '.gggGggGg.', '.gGggggggg', 'gggggGgggg', 'ggGgggggGg',
    'gggggggggg', 'gGgggGgggg', 'gggggggggg', 'ggggggggGg', '.gggggggg.', '..dddddd..',
  ], { g: '#2f9a4a', G: '#1e6a32', d: '#5a3a20' }),
  stump: sprite([
    '..........', '..........', '...ll.....', '..llll....', '..lttl....', '.ttttttt..', 'tTtTttTtt.',
    'tttttttTt.', 'tTttttttt.', 'tttTttttt.', 'ttttttTtt.', 'tTttttttt.', 'rtttttttrr',
  ], { t: '#8a5a32', T: '#5e3a1e', l: '#4caa4a', r: '#5e3a1e' }),
  rock: sprite([
    '..........', '..........', '..........', '...rrr....', '..rrRrr...', '.rrrrrRr..', '.rRrrrrrr.',
    'rrrrrRrrr.', 'rrRrrrrrrr', 'rrrrrrRrrr', 'rRrrrrrrrr', 'rrrrrRrrrr', 'RRRRRRRRRR',
  ], { r: '#7a6a64', R: '#4a3e3a' }),
  lava: sprite([
    '....oo....', '...oyo....', '....o.....', '...rrr....', '..rrorr...', '.rrrorrr..', '.rRroorrr.',
    'rrrrorRrr.', 'rrRroorrrr', 'rrrrrorRrr', 'rRrroorrrr', 'rrrrrorrrr', 'RRRRRRRRRR',
  ], { r: '#3e3436', R: '#241e20', o: '#ff6a1a', y: '#ffd23f' }),
  pumpkin: sprite([                                     // Halloween: next to the cacti, and in the graveyard
    '..........', '..........', '..........', '....g.....', '....gg....', '..oOooOo..', '.oOooooOo.',
    'oOyooooyOo', 'oOooooooOo', 'oOyyyyyyOo', 'oOoyoyoyOo', '.oOooooOo.', '..oooooo..',
  ], { o: '#f28a1a', O: '#c4600e', g: '#3a7a2a', y: '#ffd23f' }),
  xtree: sprite([                                       // Christmas: next to the usual obstacles in every zone
    '....yy....', '....yy....', '....gg....', '...gggg...', '..ggrggg..', '...gggg...', '..ggggbg..',
    '.gyggggrg.', '..gggggg..', '.ggbggyggg', 'ggggrggggg', '....tt....', '...tttt...',
  ], { g: '#2f8a4a', y: '#ffd23f', r: '#e53935', b: '#4fc3f7', t: '#6b4426' }),
  present: sprite([                                     // Christmas: a big present in the North Pole
    '..........', '..........', '..........', '..y....y..', '...y..y...', '....yy....', 'gggggyyggg',
    'ggGggyyggg', 'gggggyygGg', 'yyyyyyyyyy', 'gGgggyyggg', 'gggggyyggG', 'GGGGGyyGGG',
  ], { g: '#2e9a4a', G: '#1e6a32', y: '#ffd23f' }),
  tomb: sprite([
    '..........', '..........', '...ssss...', '..ssssss..', '.ssssssss.', '.ssssSsss.', '.sssSSSss.',
    '.ssssSsss.', '.ssssSsss.', '.ssssssss.', '.ssssssss.', '.ssssssss.', 'gggggggggg',
  ], { s: '#9aa0a8', S: '#5c626a', g: '#3e5a2e' }),
};
const swoopImgs = BIRD.map((b) => sprite(b, { p: '#e0453a', c: '#ffd23f', k: '#ffffff' }));   // the red ones swoop (from the third lap)
const birdImgs = BIRD.map((b) => sprite(b, BIRD_PAL));
// Halloween: birds become bats (same size and flight); rows are left halves, mirrored
const BAT = [
  ['b......', 'bb.....', 'bbb..b.', '.bbb.bb', '.bbbbbr', '..bbbbb', '...b..b', '.......', '.......'],
  ['.......', '.......', '.....b.', '.....bb', '..bbbbr', '.bbbbbb', 'bbb.bbb', 'bb.....', 'b......'],
].map((half) => half.map((r) => r + [...r].reverse().join('')));
const batImgs = BAT.map((b) => sprite(b, { b: '#3d2c5c', r: '#ff4d4d' }));
// at night a dark bat vanishes against the purple sky: lighter body, pale outline, brighter eyes
const BAT_NIGHT_LINE = '#f0e0ff';
const batNightImgs = BAT.map((b) => sprite(b, { b: '#7a5aa8', r: '#ffe04d' }, BAT_NIGHT_LINE));
