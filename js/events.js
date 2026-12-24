// DinoPixel - eventos sorpresa: tramos cortos y especiales desde la segunda vuelta.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- surprise events ---------- */
// From the second lap on, now and then a zone brings a short special stretch. It is announced over a clear road (EV_WARN: nothing
// spawns), then it lasts EV_KINDS[kind].time frames. Never during a boss, and spaced by running time, like the mazes.
const EV_KINDS = {
  coins: { time: 480, name: L('Lluvia de monedas', 'Coin rain') },   // no obstacles: coins fall from the sky, the gold ones stay up high
  moon: { time: 600, name: L('Gravedad baja', 'Low gravity') },   // jumps go higher and float; obstacles come further apart
  flock: { time: 540, name: L('Bandada', 'Flock') },     // only birds, at any height
  dark: { time: 600, name: L('Apagón', 'Blackout') },    // you only see what is near you
};
const EV_IDS = Object.keys(EV_KINDS), EV_EVERY = 45, EV_WARN = 80, EV_POINTS = 100, MOON = 0.6;
const evOn = (kind) => !!evt && evt.kind === kind && evt.warn <= 0;
const evGravity = () => (evOn('moon') ? MOON : 1);

function maybeEvent() {                                  // called every step of a run: is it time for one?
  if (evt || boss || maze || P.fly > 0 || !lap || zoneNo % BIOMES.length === 0 || zoneNo === evZone) return;   // (the first zone of a lap already has its own news)
  const into = score % BIOME_LEN;
  if (into < 150 || into > 900 || runTime - evAt < EV_EVERY || runTime - mazeAt < 10) return;
  const r = courseRand(runSeed, 4e6 + zoneNo), kinds = EV_IDS.filter((k) => k !== evLast);   // never the same twice in a row
  startEvent(kinds[(r() * kinds.length) | 0]);
}
function startEvent(kind) {
  evt = { kind, warn: EV_WARN, t: EV_KINDS[kind].time, next: 0, r: courseRand(runSeed, 5e6 + zoneNo) };
  evZone = zoneNo; evLast = kind; patternQ = [];
  banner = { text: EV_KINDS[kind].name + '!', t: 150 }; sfx.power(); haptic([30, 40, 30]); tip('ev' + kind);
}
function updateEvent(dt) {
  if (evt.warn > 0) { evt.warn -= dt; distSince = 0; gap = speed * 20; return; }
  evt.t -= dt;
  if (evt.kind === 'coins') {
    distSince = 0;
    if (evt.t > 60 && (evt.next -= dt) <= 0) {           // one every ~1/4 s, falling just ahead of you; one in four is gold and stays at jump height
      evt.next = 13; const gold = evt.r() < 0.25, rest = gold ? -118 : -36;
      items.push({ kind: 'coin', v: gold ? 2 : 1, x: PX + speed * (42 + evt.r() * 26), dy: -GROUND, rest, fall: (GROUND + rest) / 38, w: gold ? 18 : 14, h: gold ? 18 : 14 });
    }
  }
  if (evt.t > 0) return;
  score += EV_POINTS; stats.events = (stats.events || 0) | 1 << EV_IDS.indexOf(evt.kind);
  popup(L('Evento superado! +', 'Event done! +') + EV_POINTS, '#9be564'); sfx.ach();
  if (evt.kind === 'coins') gap = speed * 20;
  evt = null; evAt = runTime; saveStats(); checkAch();
}
function spawnEvent(rg) {                                // what comes up during one; false: the usual
  if (!evt || evt.warn > 0) return false;
  if (evt.kind === 'flock') {
    distSince = -spawnBird([BIRD_HIGH, BIRD_MID, BIRD_LOW][(rand() * 3) | 0]); gap = speed * 30 + 130 + rg * 90;
    return true;
  }
  if (evt.kind === 'moon') {                             // a jump lasts almost twice as long: twice the room, and coins up where you float
    const lead = rand() < 0.3 ? spawnBird(BIRD_LOW) : spawnCactus(1 + ((rand() * 3) | 0)), o = obstacles[obstacles.length - 1];
    items = items.filter((it) => it.x < o.x || it.kind !== 'coin');
    for (let i = 0; i < 4; i++) items.push({ kind: 'coin', x: o.x + o.w / 2 - 50 + i * 30, dy: -Math.min(165, GROUND - 80) + (i % 3 ? 0 : 14), w: 14, h: 14 });
    distSince = -lead; gap = speed * 62 + 200 + rg * 200;
    return true;
  }
  return false;
}

/* ---------- blackout ---------- */
const darkness = () => (!evt || evt.kind !== 'dark' ? 0 : evt.warn > 0 ? 1 - evt.warn / EV_WARN : Math.min(1, evt.t / 40));   // fades in and out
function drawDark() {
  const k = darkness();
  if (k <= 0) return;
  // an oval of light around you that reaches ~38 frames ahead, whatever the speed; it closes in from the edges
  const reach = Math.max(PX + 230, PX + speed * 38), cx = reach * 0.42, open = 1 + (1 - k) * 2.5;
  for (const [grow, a] of [[1.12, 0.6], [1, 0.8]]) {     // two steps: half shadow, then night
    const rx = (reach - cx) * open * (grow === 1 ? 1.12 : 1), ry = GROUND * 0.95 * open * (grow === 1 ? 1.12 : 1), cy = GROUND - 40;
    ctx.fillStyle = '#04040c'; ctx.globalAlpha = a * k;
    for (let y = 0; y < H; y += 8) {
      const u = (y + 4 - cy) / ry, half = Math.abs(u) >= 1 ? 0 : Math.round(rx * Math.sqrt(1 - u * u) / 8) * 8;
      if (!half) { ctx.fillRect(0, y, W, 8); continue; }
      const l = Math.round(cx - half), r = Math.round(cx + half);
      if (l > 0) ctx.fillRect(0, y, l, 8);
      if (r < W) ctx.fillRect(r, y, W - r, 8);
    }
  }
  ctx.globalAlpha = 1;
}
