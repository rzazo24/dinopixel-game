// DinoPixel - escenario: cielo, paisaje de cada zona (con parallax) y suelo.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- colors and basic shapes ---------- */
// Every lap from the second one has its own light over the same zones: sunset, sea green, violet, pink, and again
const LOOKS = [
  { top: '#8a5ac0', sky: '#ffa860', land: '#b8482e', night: '#5a1a3a' }, { top: '#3aa8b0', sky: '#8ae0b8', land: '#1f6a6a', night: '#063c44' },
  { top: '#5a48c0', sky: '#c8a0f0', land: '#4a3a8a', night: '#2e0e5a' }, { top: '#e0589a', sky: '#ffc0b0', land: '#9a3068', night: '#54083a' },
];
function bpal(i, which, k, l = look) {
  const c = BIOMES[i][which][k] || (which === 'day' ? DAY : NIGHT)[k];
  if (!l || k === 'hud') return c;
  const t = LOOKS[(l - 1) % LOOKS.length];
  if (which === 'night') return mix(c, t.night, 0.4);
  return k === 'skyT' ? mix(c, t.top, 0.65) : k === 'skyB' ? mix(c, t.sky, 0.7) : k === 'cloud' ? mix(c, t.sky, 0.35) : mix(c, t.land, 0.28);
}
const col = (k) => mix(
  mix(bpal(biomePrev, 'day', k, lookPrev), bpal(biome, 'day', k), biomeT),
  mix(bpal(biomePrev, 'night', k, lookPrev), bpal(biome, 'night', k), biomeT), night);

// pixel disc; with `cut` ([dx, dy, r] in cells) the cut-out disc is skipped, giving a crescent
function pixelDisc(cx, cy, r, c, cut) {
  ctx.fillStyle = c;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    if (!cut) { ctx.fillRect(cx - half * 4, cy + dy * 4, half * 8 + 4, 4); continue; }   // a whole row at once
    for (let dx = -half; dx <= half; dx++) if ((dx - cut[0]) ** 2 + (dy - cut[1]) ** 2 > cut[2] ** 2) ctx.fillRect(cx + dx * 4, cy + dy * 4, 4, 4);
  }
}

const col0 = (k, which) => mix(bpal(biomePrev, which, k, lookPrev), bpal(biome, which, k), biomeT);

const dark = (c, t) => mix(c, '#000000', t), light = (c, t) => mix(c, '#ffffff', t);
const SKY_BODY_Y = 66;                                  // vertical position of the sun / moon (it used to sit right under the score)
const SKY_BODY_DX = 170;                                // sun / moon distance from the right edge: keeps the HUD column (score, coins, magnet) clear

// Everything in the landscape is placed by a fixed hash of its index, so it scrolls steadily and never pops.
const hash = (i, n = 0) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
// calls fn(x, i) for every item of a layer on screen: par = scroll speed (0 far - 1 ground), step = distance between items
function scatter(par, step, seed, fn, margin = 140) {
  const off = worldX * par;
  for (let i = Math.floor((off - margin) / step); i * step - off < W + margin; i++) fn(Math.round(i * step - off + hash(i, seed) * step * 0.5), i);
}
const HILL1 = [34, 14, 0.012, 0.15], HILL2 = [18, 10, 0.02, 0.4];   // base, amplitude, frequency, parallax
function hillTop(x, [base, amp, freq, par]) {
  const a = (x + worldX * par) * freq;
  return Math.round((GROUND - base - Math.sin(a) * amp - Math.sin(a * 2.3) * amp * 0.4) / 4) * 4;
}
function drawHills(hill, color) {                       // stepped hills with a lighter edge; equal columns are merged into one rect
  const edge = light(color, 0.14);
  for (let x = 0, x0 = 0, top = hillTop(0, hill); x <= W + 4; x += 4) {
    const next = x > W ? null : hillTop(x, hill);
    if (next === top) continue;
    ctx.fillStyle = color; ctx.fillRect(x0, top, x - x0, GROUND - top);
    ctx.fillStyle = edge; ctx.fillRect(x0, top, x - x0, 4);
    x0 = x; top = next;
  }
}
// a stepped mountain: lit left side, shaded right side, optional cap (snow) with a jagged edge; cut = flat top (crater)
function drawPeak(cx, h, slope, c, { cap = null, capH = 0, cut = 0, seed = 0 } = {}) {
  const shade = dark(c, 0.12), hollow = dark(c, 0.06);
  let l = Math.round((cut + 4) / slope / 4) * 4, r = l, ridge = 0;
  for (let y = cut, n = 0; y < h - 12; y += 4, n++) {      // (the last rows always hide behind the hills)
    const top = GROUND - h + y, a = hash(n, seed), b = hash(n, seed + 0.5);
    if (n) { l += Math.round((4 / slope) * (0.4 + a * 1.2) / 2) * 2; r += Math.round((4 / slope) * (0.4 + b * 1.2) / 2) * 2; ridge = Math.max(-l / 2, Math.min(r / 2, ridge + Math.round((a - b) * 2) * 4)); }   // uneven sides, winding ridge
    const snowy = cap && y < capH + (Math.floor(y / 4) % 2) * 4;
    ctx.fillStyle = snowy ? cap : c; ctx.fillRect(cx - l, top, l + ridge, 4);
    ctx.fillStyle = snowy ? dark(cap, 0.1) : shade; ctx.fillRect(cx + ridge, top, r - ridge, 4);
    if (cap && !snowy && y < capH + 20) { ctx.fillStyle = cap; ctx.fillRect(cx - l + 4, top, 6, 4); ctx.fillRect(cx + ridge - 8, top, 8, 4); }   // snow running down
    else if (!snowy && n > 5 && a > 0.55) { ctx.fillStyle = hollow; ctx.fillRect(cx - Math.round(l * b * 0.8), top, 10, 4); }   // rock texture
  }
}

// Each layer is painted once on a strip wider than the screen, which then just slides: it is painted again only when it
// runs out or the colors change. It keeps the detailed landscape cheap on phones.
const STRIP_EXTRA = 256, strips = {};
let stripPaints = 0;
const blendStep = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : 'm' + Math.floor(v * 20));   // blends are repainted in 20 steps
// up / down: how far the layer reaches above / below the ground line (the strip is only that tall)
function strip(id, par, zone, up, down, paint) {
  const off = worldX * par, key = [zone, biomePrev, biome, lookPrev, look, blendStep(biomeT), blendStep(night), W, H].join();
  const s = strips[id] || (strips[id] = { c: document.createElement('canvas'), key: '' });
  if (s.key !== key || off < s.off || off - s.off > STRIP_EXTRA) {
    s.key = key; s.off = Math.floor(off / 4) * 4; stripPaints++;
    s.c.width = W + STRIP_EXTRA + 4; s.c.height = up + down;     // (also clears it)
    const main = [ctx, W, worldX];
    ctx = s.c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.translate(0, up - GROUND); W = s.c.width; worldX = s.off / par;
    try { paint(); } finally { [ctx, W, worldX] = main; }
  }
  ctx.drawImage(s.c, Math.round((s.off - off) * K) / K, GROUND - up);
}

/* ---------- landscape props ---------- */
// Row strings with three inks: s = body, h = highlight, y = light (a window or a lamp: glows at night)
function prop(rows) {
  const w = Math.max(...rows.map((r) => r.length)), full = rows.map((r) => r.padEnd(w, '.'));
  const only = (chars) => (full.some((r) => [...r].some((c) => chars.includes(c))) ? sprite(full, Object.fromEntries([...chars].map((c) => [c, '#ffffff'])), null) : null);
  return { w, h: rows.length, body: only('shy'), hi: only('h'), lamp: only('y') };
}
function drawProp(p, x, base, k, color, hi = light(color, 0.18)) {   // x = center, base = where it stands
  const w = p.w * k, h = p.h * k, x0 = Math.round(x - w / 2), a = ctx.globalAlpha;
  if (x0 > W || x0 + w < 0) return;
  blit(tint(p.body, color), x0, base - h, w, h);
  if (p.hi) blit(tint(p.hi, hi), x0, base - h, w, h);
  if (p.lamp && night > 0) { ctx.globalAlpha = a * night; blit(tint(p.lamp, '#ffd86a'), x0, base - h, w, h); ctx.globalAlpha = a; }
}
const PROPS = {
  saguaro: prop(['...hs...', '...hs...', '...hs..s', 's..hs.hs', 'hs.hs.hs', 'hs.hsshs', 'hsshsss.', '.sshs...', '...hs...', '...hs...', '...hs...', '...hs...']),
  shrub: prop(['..s..s...', 's..s.s.s.', '.s.ss.s.s', '..ssssss.', '...sss...']),
  pine: prop(['....h....', '...hhs...', '...hss...', '..hhsss..', '...hss...', '..hhsss..', '.hhsssss.', '..hssss..', '.hhsssss.', 'hhsssssss', '....s....', '....s....']),
  cabin: prop(['...........ss..', '...........ss..', '....hhhhhhhhh..', '..hhhhhhhhhhhh.', 'hhhhhhhhhhhhhhh', '.sssssssssssss.', '.ssyysssssyyss.', '.ssyysssssyyss.', '.sssssssssssss.', '.sssssssssssss.']),
  palm: prop(['...hh...hhh....', '.hhsss.hssshh..', 'hsssssssssssss.', 'ss..sssssss..ss', 's..ss.ss.sss..s', '..ss..ss...ss..', '..s...ss....s..', '......ss.......', '.....ss........', '.....ss........', '.....ss........', '....ss.........', '....ss.........', '....ss.........', '...sss.........']),
  tree: prop(['.....hhhhh.....', '...hhhsssshh...', '..hhssssssssh..', '.hhsssssssssss.', '.hssssssssssss.', 'hhsshhsssssssss', 'hsshhssssshssss', '.sssssssshhsss.', '..ssssssssssss.', '....ss.sss.ss..', '......sss......', '......sss......', '......sss......', '.....sssss.....']),
  fern: prop(['.h..h...h..h.', 'hsh.hs.hs.hsh', '.hsshsshsshs.', '..sssssssss..', '...sssssss...']),
  spire: prop(['...h....', '...hs...', '..hss...', '..hsss..', '..hsss..', '.hhsss.h', '.hssss.h', '.hssssss', 'hhssssss', 'hsssssss']),
  dead: prop(['s....s....s..', '.s...s...s..s', '..s..ss.s..s.', '..ss.ss.s.s..', '...ssss.sss..', '.s...ssss....', '..ss.sss.....', '....ssss.....', '.....ss......', '.....ss......', '.....ss......', '.....ss......', '....ssss.....']),
  cross: prop(['..h..', '..s..', 'hssss', '..s..', '..s..', '..s..', '..s..']),
  grave: prop(['.hss.', 'hssss', 'hssss', 'hssss', 'hssss']),
  chapel: prop(['.....s.......', '....sss......', '.....s.......', '.....h.......', '....hhs......', '...hhsss.....', '..hhsssss....', '..hsyysss....', '..hsyyssshhh.', '..hsssssshhhh', '..hssssssssss', '..hsssssysysy', '..hsyyssysysy', '..hsyysssssss', '..hsyysssssss']),
  igloo: prop(['.....hhhh......', '...hhhsshhs....', '..hhsssssshs...', '.hhssshsssssss.', '.hsssssssssyyss', 'hhshssshsssyyss', 'hsssssssssyyyys', 'hsssssssssyyyys']),
  lamp: prop(['.sss.', 'yyys.', 'yy.s.', '...s.', '...s.', '...s.', '...s.', '...s.', '...s.', '...s.', '...s.', '...s.', '...s.', '...s.', '..sss']),
};
const near = () => dark(col('hill2'), 0.16), far = () => mix(col('hill1'), col('skyB'), 0.45);   // props on the near hills / the furthest layer (pale: it is a long way off)
// props standing on a hill layer; one of `names` is picked for each, `skip` leaves gaps
function plant(hill, names, step, k, color, { skip = 0.25, seed = 1, hi } = {}) {
  scatter(hill[3], step, seed, (x, i) => {
    if (hash(i, seed + 1) < skip) return;
    const p = PROPS[names[Math.floor(hash(i, seed + 2) * names.length)]];
    drawProp(p, x, hillTop(x, hill) + 4, k + (hash(i, seed + 3) > 0.65 ? 1 : 0), color, hi);
  });
}

/* ---------- one landscape per zone ---------- */
// back: behind the hills. mid: on the far hills. front: on the near hills. posts: street lamps. soil: on the ground strip, never above the ground
// line, so nothing can be taken for an obstacle. sky / haze / air are animated, the rest are strips; [parallax, paint].
function drawMesas() {                                   // red sandstone buttes: a cliff with strata on a skirt of rubble
  const c = mix(mix('#e08a58', '#4a3a68', night), col('skyB'), 0.42), shade = dark(c, 0.13), line = light(c, 0.18), band = dark(c, 0.07);
  scatter(0.06, 210, 11, (x, i) => {
    const h = 64 + Math.floor(hash(i, 12) * 12) * 4, w = 40 + Math.floor(hash(i, 13) * 12) * 8, cliff = Math.round(h * 0.07) * 4;
    for (let y = 0, n = 0, l = 0, r = 0; y < h; y += 4, n++) {
      if (y > cliff) { l += 4 + Math.floor(hash(n, i) * 2) * 4; r += 4 + Math.floor(hash(n, i + 0.5) * 2) * 4; }   // the skirt widens downwards
      else if (n) { l = Math.floor(hash(n >> 1, i) * 3) * 2; r = Math.floor(hash(n >> 1, i + 0.5) * 3) * 2; }        // the cliff is a bit uneven
      const top = GROUND - h + y, sh = Math.round((w * 0.28 + r * 0.6) / 2) * 2;
      ctx.fillStyle = n === 0 ? line : y <= cliff && n % 4 === 2 ? band : c; ctx.fillRect(x - l, top, w + l + r - sh, 4);
      ctx.fillStyle = shade; ctx.fillRect(x + w + r - sh, top, sh, 4);
    }
    if (hash(i, 14) > 0.45) { const px = x + w + 46, ph = Math.round(h * 0.17) * 4; ctx.fillStyle = c; ctx.fillRect(px, GROUND - ph, 10, ph); ctx.fillStyle = shade; ctx.fillRect(px + 8, GROUND - ph + 4, 6, ph); ctx.fillStyle = line; ctx.fillRect(px - 2, GROUND - ph, 14, 4); }   // a lone pillar
  }, 260);
}
function drawRange(step, h0, h1, slope, cap) {           // snowy mountains
  const c = far();
  scatter(0.06, step, 21, (x, i) => { const h = Math.round((h0 + hash(i, 22) * (h1 - h0)) / 4) * 4; drawPeak(x, h, slope, c, { cap, capH: Math.round(h * 0.07) * 4, seed: i }); }, 260);
}
function drawBuildings(par, bw, base, amp, color, seed, windows) {
  const lit = night > 0 ? mix(color, '#ffd86a', night) : color, pane = night > 0.5 ? dark(color, 0.15) : light(color, 0.14), edge = light(color, 0.1);
  const off = worldX * par, a = ctx.globalAlpha;
  for (let i = Math.floor(off / bw) - 1; i * bw - off < W; i++) {
    const x = Math.round(i * bw - off), w = bw - (hash(i, seed + 1) > 0.5 ? 4 : 0), top = Math.round((GROUND - base - hash(i, seed) * amp) / 4) * 4;
    ctx.fillStyle = color; ctx.fillRect(x, top, w, GROUND - top);
    const roof = hash(i, seed + 2);
    if (roof > 0.75) { ctx.fillRect(x + w / 2 - 1, top - 18, 2, 18); ctx.fillRect(x + w / 2 - 5, top - 12, 10, 2); if (night > 0) { ctx.fillStyle = '#ff5a5a'; ctx.globalAlpha = a * night; ctx.fillRect(x + w / 2 - 1, top - 20, 3, 3); ctx.globalAlpha = a; } }   // antenna
    else if (roof > 0.5) { ctx.fillRect(x + 6, top - 8, w - 18, 8); }          // roof shed
    else if (roof > 0.35) { ctx.fillRect(x + 8, top - 16, 14, 10); ctx.fillRect(x + 9, top - 6, 2, 6); ctx.fillRect(x + 19, top - 6, 2, 6); }   // water tank
    ctx.fillStyle = edge; ctx.fillRect(x, top, 2, GROUND - top); ctx.fillRect(x, top, w, 2);
    if (!windows) continue;
    for (let wy = top + 8, r = 0; wy < GROUND - 8; wy += 10, r++) for (let wx = x + 6, c = 0; wx < x + w - 6; wx += 8, c++) {
      ctx.fillStyle = hash(i * 31 + r * 7 + c, seed + 3) > 0.62 ? lit : pane; ctx.fillRect(wx, wy, 4, 5);
    }
  }
}
const volcanoH = (i) => 104 + Math.floor(hash(i, 32) * 8) * 4;
function drawSmoke() {
  const t = flapT / 60, a = ctx.globalAlpha;
  scatter(0.05, 330, 31, (x, i) => {
    const top = GROUND - volcanoH(i) + 24;
    for (let k = 0; k < 6; k++) {                        // smoke: puffs that rise, grow and fade
      const u = (t * 0.12 + k / 6 + hash(i, 33)) % 1, s = 10 + Math.round(u * 6) * 4;
      ctx.globalAlpha = a * 0.4 * (1 - u); ctx.fillStyle = dark(col('hill1'), 0.25);
      ctx.fillRect(Math.round(x + u * 44 - s / 2), Math.round(top - 6 - u * 60 - s / 2), s, s);
    }
  });
  ctx.globalAlpha = a;
}
function drawVolcanoes() {
  const c = far(), a = ctx.globalAlpha;
  scatter(0.05, 330, 31, (x, i) => {
    const h = volcanoH(i), cut = 24, top = GROUND - h + cut;
    drawPeak(x, h, 1.35, c, { cut, seed: i });
    const w = Math.round((cut + 4) / 1.35 / 4) * 4;
    ctx.fillStyle = '#ff8a3a'; ctx.fillRect(x - w + 4, top, w * 2 - 8, 4); ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - 8, top, 14, 3);
    ctx.fillStyle = '#e2572a'; ctx.globalAlpha = a * 0.8;  // lava streams
    [[-10, 9], [6, 14]].forEach(([dx, n], q) => { for (let k = 1; k < n; k++) ctx.fillRect(x + dx + Math.round((hash(k, i + q) - 0.5) * 2) * 4 + (dx < 0 ? -k : k), top + k * 4, 4, 4); });
    ctx.globalAlpha = a;
  }, 260);
}
function drawCanopy() {                                  // jungle: a wall of giant trees in the haze, with trunks and vines
  const c = far(), lo = dark(c, 0.07), off = worldX * 0.07;
  ctx.fillStyle = c;
  for (let x = 0; x < W; x += 4) { const u = (x + off) * 0.03, h = 74 + Math.abs(Math.sin(u)) * 26 + Math.sin(u * 0.37) * 14, top = Math.round((GROUND - h) / 4) * 4; ctx.fillRect(x, top, 4, GROUND - top); }
  ctx.fillStyle = lo;
  scatter(0.07, 46, 41, (x, i) => { const w = 6 + Math.floor(hash(i, 42) * 3) * 2; ctx.fillRect(x, GROUND - 62, w, 62); ctx.fillRect(x + 20, GROUND - 74, 2, 14 + Math.floor(hash(i, 43) * 8) * 4); });
}
function drawAurora() {                                  // North Pole nights
  if (night <= 0) return;
  const t = flapT / 150, a = ctx.globalAlpha;
  ['#5affb0', '#58c8ff', '#b48aff'].forEach((c, n) => {
    ctx.fillStyle = c;
    for (let x = 0; x < W; x += 8) {
      const y = 46 + n * 16 + Math.sin(x * 0.011 + t + n * 1.7) * 16 + Math.sin(x * 0.027 - t * 0.7) * 6;
      const g = a * night * (0.1 + 0.07 * Math.sin(x * 0.05 + t * 2 + n));
      ctx.globalAlpha = g; ctx.fillRect(x, Math.round(y), 8, 34); ctx.globalAlpha = g * 1.4; ctx.fillRect(x, Math.round(y) + 26, 8, 8);
    }
  });
  ctx.globalAlpha = a;
}
function drawMotes(color, up, onlyNight) {               // embers over the volcano, fireflies in the jungle
  const a = ctx.globalAlpha, k = onlyNight ? night : 1;
  if (k <= 0) return;
  ctx.fillStyle = color;
  for (let i = 0; i < 16; i++) {
    const x = ((hash(i, 51) * (W + 40) - worldX * 0.5 + Math.sin(flapT / 50 + i) * 12) % (W + 40) + W + 40) % (W + 40);
    const y = up ? GROUND - (flapT * (0.3 + hash(i, 52) * 0.5) + hash(i, 53) * 150) % 150 : GROUND - 24 - hash(i, 52) * 70 + Math.sin(flapT / 40 + i * 2) * 8;
    ctx.globalAlpha = a * k * (up ? 0.8 * (1 - (GROUND - y) / 150) : 0.35 + 0.5 * Math.sin(flapT / 18 + i * 3)); if (ctx.globalAlpha > 0.02) ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
  }
  ctx.globalAlpha = a;
}
// ground strip: fringe under the ground line, stones, tufts, cracks... (all of it between GROUND and the bottom)
function drawFringe(color, step, min, max) {
  ctx.fillStyle = color;
  const off = worldX;
  for (let i = Math.floor(off / step); i * step - off < W; i++) ctx.fillRect(Math.round(i * step - off), GROUND + 4, step, Math.round((min + hash(i, 61) * (max - min)) / 2) * 2);
}
function drawStones(step, seed) {
  const g = col('ground'), a = dark(g, 0.2), b = light(g, 0.22);
  scatter(1, step, seed, (x, i) => { const w = 8 + Math.floor(hash(i, seed + 1) * 4) * 3, y = GROUND + 14 + Math.floor(hash(i, seed + 2) * 8) * 2; ctx.fillStyle = a; ctx.fillRect(x, y, w, 6); ctx.fillRect(x + 2, y - 2, w - 4, 2); ctx.fillStyle = b; ctx.fillRect(x + 2, y - 2, w - 6, 2); });
}
function drawDrifts() {                                  // snow: soft mounds and glints
  const g = col('ground');
  scatter(1, 130, 71, (x, i) => { const w = 50 + Math.floor(hash(i, 72) * 8) * 6, y = GROUND + 16 + Math.floor(hash(i, 73) * 5) * 3; ctx.fillStyle = dark(g, 0.09); ctx.fillRect(x, y, w, 2); ctx.fillRect(x + 8, y - 2, w - 22, 2); ctx.fillStyle = light(g, 0.5); ctx.fillRect(x + 8, y - 4, w - 26, 2); });
}
const SCENES = {
  desert: { back: [0.06, drawMesas], mid: () => plant(HILL1, ['saguaro', 'shrub'], 110, 1, dark(col('hill1'), 0.16), { seed: 2 }), front: () => plant(HILL2, ['saguaro', 'shrub', 'shrub'], 150, 2, near(), { seed: 5 }),
    soil() { drawFringe(dark(col('ground'), 0.1), 12, 0, 6); drawStones(170, 81); } },
  snow: { back: [0.06, () => drawRange(120, 84, 132, 1.25, mix('#ffffff', '#8a9acc', night))], mid: () => plant(HILL1, ['pine'], 26, 1, dark(col('hill1'), 0.14), { seed: 2 }), front: () => { plant(HILL2, ['pine'], 62, 2, near(), { seed: 5, hi: mix(col('ground'), col('hill2'), 0.25) }); plant(HILL2, ['cabin'], 700, 2, dark(col('hill2'), 0.3), { seed: 8, skip: 0, hi: col('ground') }); },
    soil: drawDrifts },
  city: { back: [0.06, () => drawBuildings(0.06, 40, 66, 66, far(), 90, false)], hill1: () => drawBuildings(0.15, 36, 34, 56, col('hill1'), 91, true), hill2: () => drawBuildings(0.4, 52, 14, 40, col('hill2'), 95, true),
    posts: () => scatter(0.6, 190, 6, (x) => drawProp(PROPS.lamp, x, GROUND, 3, dark(col('hill2'), 0.25))),
    soil() { ctx.fillStyle = light(col('ground'), 0.16); ctx.fillRect(0, GROUND + 4, W, 6); ctx.fillStyle = dark(col('ground'), 0.25); ctx.fillRect(0, GROUND + 10, W, 2); scatter(1, 28, 0, (x, i) => ctx.fillRect(Math.round(i * 28 - worldX), GROUND + 4, 2, 6)); ctx.fillStyle = mix(col('ground'), '#ffe9a0', 0.6); for (let i = Math.floor(worldX / 90) - 1; i * 90 - worldX < W; i++) ctx.fillRect(Math.round(i * 90 - worldX), GROUND + 24, 44, 4); } },
  jungle: { back: [0.07, drawCanopy], mid: () => plant(HILL1, ['palm', 'tree'], 64, 1, dark(col('hill1'), 0.14), { seed: 2, skip: 0.15 }), front: () => { plant(HILL2, ['palm', 'tree', 'fern'], 96, 2, near(), { seed: 5 }); plant(HILL2, ['fern'], 44, 1, dark(col('hill2'), 0.08), { seed: 9 }); }, air: () => drawMotes('#e8ff8a', false, true),
    soil() { drawFringe(col('hill2'), 6, 2, 10); drawStones(210, 82); } },
  volcano: { back: [0.05, drawVolcanoes], haze: drawSmoke, mid: () => plant(HILL1, ['spire', 'dead'], 100, 1, dark(col('hill1'), 0.16), { seed: 2 }), front: () => { plant(HILL2, ['spire', 'dead', 'spire'], 130, 2, near(), { seed: 5 }); }, air: () => drawMotes('#ffb04a', true, false),
    soil() { drawFringe(dark(col('ground'), 0.25), 10, 2, 8); scatter(1, 120, 83, (x, i) => { let y = GROUND + 14 + Math.floor(hash(i, 84) * 4) * 2; for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 3 ? '#e2572a' : '#ffb04a'; ctx.fillRect(x + k * 8, y, 9, 3); y += hash(i, 85 + k) > 0.5 ? 3 : -3; } }); } },
  graveyard: { back: [0.06, () => drawRange(170, 60, 96, 0.8, null)], mid: () => { plant(HILL1, ['cross', 'grave', 'dead'], 44, 1, dark(col('hill1'), 0.2), { seed: 2 }); plant(HILL1, ['chapel'], 640, 2, dark(col('hill1'), 0.22), { seed: 8, skip: 0 }); }, front: () => plant(HILL2, ['dead', 'grave', 'cross', 'grave'], 76, 2, near(), { seed: 5 }),
    soil() { drawFringe(col('hill2'), 8, 0, 8); drawStones(140, 86); } },
  northpole: { sky: drawAurora, back: [0.06, () => drawRange(150, 70, 116, 1, mix('#ffffff', '#9ac0e0', night))], mid: () => plant(HILL1, ['pine'], 40, 1, dark(col('hill1'), 0.16), { seed: 2, skip: 0.4 }), front: () => { plant(HILL2, ['pine', 'pine', 'igloo'], 110, 2, near(), { seed: 5, hi: mix(col('ground'), col('hill2'), 0.2) }); plant(HILL2, ['cabin'], 760, 2, dark(col('hill2'), 0.34), { seed: 8, skip: 0, hi: col('ground') }); },
    soil: drawDrifts },
};

// New Year fireworks: a burst every ~0.7 s in the upper sky, behind everything else (none with reduced motion)
let sparks = [], nextBurst = 0;
const SPARK_COLORS = ['#ffd23f', '#ff6b6b', '#7fd0ff', '#9be564', '#ff9ae0'];
function drawFireworks() {
  if (reduceMotion.matches) return;
  if (!paused && (nextBurst -= 1) <= 0) {
    nextBurst = rnd(22, 60);
    const x = rnd(40, W - 40), y = rnd(24, GROUND * 0.45), c = SPARK_COLORS[(Math.random() * SPARK_COLORS.length) | 0], n = 36, v = rnd(2, 3.4);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = v * [1, 0.7, 0.4][i % 3]; sparks.push({ x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, c, t: 55 }); }
  }
  sparks.forEach((s) => {
    if (!paused) { s.x += s.vx; s.y += s.vy; s.vy += 0.018; s.vx *= 0.985; s.t--; }
    ctx.globalAlpha = Math.max(0, Math.min(1, s.t / 30)) * (0.35 + 0.65 * night); ctx.fillStyle = s.c;
    ctx.fillRect(Math.round(s.x), Math.round(s.y), 4, 4);
    ctx.globalAlpha *= 0.4; ctx.fillRect(Math.round(s.x - s.vx * 4), Math.round(s.y - s.vy * 4), 3, 3);   // tail
  });
  sparks = sparks.filter((s) => s.t > 0);
  ctx.globalAlpha = 1;
}
// Three Kings: the guiding star with its tail, and three camels walking over the far hills
function drawStar() {
  const x = W - SKY_BODY_DX - 120, y = 58;
  ctx.fillStyle = '#ffe98a';
  for (let i = 1; i < 14; i++) { ctx.globalAlpha = 0.6 * (1 - i / 14); ctx.fillRect(x - i * 5, y - i * 2, 5, i < 6 ? 6 : 3); }
  ctx.globalAlpha = 1; ctx.fillStyle = '#fff6c0';
  ctx.fillRect(x - 3, y - 12, 6, 24); ctx.fillRect(x - 12, y - 3, 24, 6); ctx.fillRect(x - 6, y - 6, 12, 12);
}
function drawKings() {
  const img = tint(CAMEL_IMGS[Math.floor(animT / 60) % 2], mix(col('hill2'), '#000000', 0.35)), k = 2;
  for (let i = 0; i < 3; i++) {
    const x = Math.round(W * 0.42 + i * 58), top = hillTop(x + 20, HILL1);
    blit(img, x, Math.round(top / 2) * 2 - 14 * k + 4, 20 * k, 14 * k);
  }
}

/* ---------- sky ---------- */
const CLOUD_IMGS = [                                     // w = lit top, s = shaded belly
  ['.....www......', '..wwwwwwww....', 'wwwwwwwwwwww..', 'wwwwwwwwwwwwww', '.sssssssssss..'],
  ['...www..........', '.wwwwwww.www....', 'wwwwwwwwwwwwww..', 'wwwwwwwwwwwwwwww', '..ssssssssssss..'],
  ['....ww....', '..wwwwww..', 'wwwwwwwwww', '.ssssssss.'],
].map((rows) => ({ w: rows[0].length, h: rows.length, top: sprite(rows, { w: '#ffffff' }, null), low: sprite(rows, { s: '#ffffff' }, null) }));
function drawClouds() {
  const top = col('cloud'), low = mix(top, col('skyT'), 0.35);
  ctx.globalAlpha = 0.9;
  clouds.forEach((c, i) => { const m = CLOUD_IMGS[i % 3], x = Math.round(c.x), y = Math.round(c.y); blit(tint(m.top, top), x, y, m.w * c.s, m.h * c.s); blit(tint(m.low, low), x, y, m.w * c.s, m.h * c.s); });
  ctx.globalAlpha = 1;
}
function drawSunMoon() {
  const x = W - SKY_BODY_DX, y = SKY_BODY_Y;
  if (night < 1) {
    ctx.globalAlpha = (1 - night) * 0.16; pixelDisc(x, y, 9, '#fff2b0'); pixelDisc(x, y, 7, '#fff2b0');   // soft glow
    ctx.globalAlpha = 1 - night; pixelDisc(x, y, 5, '#ffd23f'); pixelDisc(x - 4, y - 4, 2, '#ffe680');
  }
  if (night > 0) {
    ctx.globalAlpha = night * 0.08; pixelDisc(x, y, 9, '#f4f1c8'); pixelDisc(x, y, 7, '#f4f1c8');
    ctx.globalAlpha = night;
    if (HALLOWEEN) { pixelDisc(x, y, 5, '#ffb347'); ctx.fillStyle = '#e8923a'; [[-8, -8, 8, 4], [4, 0, 8, 8], [-4, 8, 4, 4]].forEach(([dx, dy, w, h]) => ctx.fillRect(x + dx, y + dy, w, h)); }   // full orange moon
    else { pixelDisc(x, y, 5, '#f4f1c8', [3, -2, 4]); ctx.fillStyle = '#d8d4a4'; ctx.fillRect(x - 12, y, 4, 4); ctx.fillRect(x - 4, y + 12, 4, 4); }
  }
  ctx.globalAlpha = 1;
}
function drawBackground() {
  // stepped sky bands
  const bands = 14, bh = Math.ceil(GROUND / bands);
  for (let i = 0; i < bands; i++) {
    const f = i / (bands - 1);
    ctx.fillStyle = mix(mix(col0('skyT', 'day'), col0('skyB', 'day'), f), mix(col0('skyT', 'night'), col0('skyB', 'night'), f), night);
    ctx.fillRect(0, i * bh, W, bh + 1);
  }
  if (night > 0.05) {                                    // stars: small ones, and a few bright ones with a cross shape
    const t = performance.now() / 400;
    ctx.fillStyle = '#fff';
    stars.forEach((s, i) => {
      ctx.globalAlpha = night * (0.5 + 0.5 * Math.sin(t + s.p));
      const x = Math.round(s.x), y = Math.round(s.y), k = i % 3 ? 2 : 3;
      ctx.fillRect(x, y, k, k);
      if (i % 9 === 0) { ctx.fillRect(x - 3, y + 1, 9, 1); ctx.fillRect(x + 1, y - 3, 1, 9); }
    });
    ctx.globalAlpha = 1;
  }
  const z = SCENES[BIOMES[biomeT < 0.5 ? biomePrev : biome].id];   // the landscape swaps halfway through the color blend...
  const fade = Math.abs(biomeT * 2 - 1);                           // ...and its details fade out and in around that moment
  const layer = (fn) => { if (!fn) return; ctx.globalAlpha = fade; fn(); ctx.globalAlpha = 1; };
  layer(z.sky);
  drawSunMoon();
  if (NEWYEAR) drawFireworks();
  if (KINGS) drawStar();
  drawClouds();
  const id = BIOMES[biomeT < 0.5 ? biomePrev : biome].id;
  layer(() => strip('back', z.back[0], id, 160, 0, z.back[1]));
  layer(z.haze);
  strip('far', HILL1[3], id, 116, 0, () => { if (z.hill1) return layer(z.hill1); drawHills(HILL1, col('hill1')); layer(z.mid); });
  if (KINGS && !z.hill1) drawKings();
  strip('near', HILL2[3], id, 96, 0, () => { if (z.hill2) return layer(z.hill2); drawHills(HILL2, col('hill2')); layer(z.front); });
  if (z.posts) layer(() => strip('posts', 0.6, id, 60, 0, z.posts));
  layer(z.air);
  // ground: three tones, getting darker downwards
  const g = col('ground');
  ctx.fillStyle = g; ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.fillStyle = dark(g, 0.06); ctx.fillRect(0, GROUND + 22, W, H); ctx.fillStyle = dark(g, 0.13); ctx.fillRect(0, GROUND + 32, W, H);
  layer(() => strip('soil', 1, id, 0, H - GROUND, z.soil));
  ctx.fillStyle = col('lip'); ctx.fillRect(0, GROUND, W, 4);
  ctx.fillStyle = col('speck');
  const span = W + 40;                                   // specks move exactly with the ground (worldX), like the obstacles
  specks.forEach((s) => ctx.fillRect(Math.round(((s.x - worldX) % span + span) % span) - 20, s.y, s.w, 2));
}
