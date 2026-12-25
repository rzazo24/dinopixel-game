// DinoPixel - la entrada y la salida de las fases especiales: un portal en el camino y un iris de píxeles que cierra y abre la imagen.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- to a bonus stage and back ---------- */
// A beaten boss opens a portal on the road ahead: the road clears, you run (or jump, or fly) into it, the picture closes on you and opens on the
// stage. On the way back it closes again and opens on the run, coming out of the same portal. `portal` (engine.js) holds it, or null.
const PT_AHEAD = 70, PT_SHUT = 24, PT_OPEN = 24, PT_OUT = 20;   // frames: how far ahead it opens, closing and opening the picture, standing still on the way out
const PT_RX = 28, PT_RY = 48;                            // half its size
const STAGE_NAMES = {
  maze: L('Laberinto', 'Maze'), cross: L('Cruce', 'Crossing'), chicks: L('Fila de pollitos', 'Line of chicks'), climb: L('Subida', 'Climb'),
  dig: L('Excavación', 'Dig'), eggs: L('Lluvia de huevos', 'Rain of eggs'), memo: L('Memoria', 'Memory'),
};
function openPortal() {
  portal = { out: false, x: Math.min(PX + 24 + speed * PT_AHEAD, W - insetR - 40), h: P.h, t: 0, shut: 0, name: STAGE_NAMES[stageKind(stageN)] };
  obstacles.forEach((o) => { if (o.x < W) for (let i = 0; i < 10; i++) dust.push({ x: o.x + rnd(0, o.w), y: GROUND + o.dy + rnd(0, o.h), vx: rnd(-2, 2), vy: rnd(-2.5, 0), life: rnd(14, 26) }); });
  clearRoad(0); items = items.filter((it) => it.x < portal.x);   // nothing in the way, and nothing lies beyond it
  sfx.portal(false); haptic([20, 30, 40]);
}
function comeBack() { portal = { out: true, x: PX + 24, h: 0, t: 0, shut: 0, name: '' }; sfx.portal(true); }
function updatePortal(dt) {                              // true: the run stands still (the picture is closing or opening)
  portal.t += dt;
  const still = portal.out ? portal.t < PT_OUT : portal.shut > 0;
  if (still) { stats.timeSec += dt / 60 / simPace(); flapT += dt; }
  if (portal.out) {
    if (!still && (portal.x -= speed * dt) < -PT_RX * 2) portal = null;
    return still;
  }
  if (still) { if ((portal.shut += dt / PT_SHUT) >= 1) startStage(); return true; }
  portal.x -= speed * dt; distSince = 0;                 // nothing else comes up until you go in
  portal.h += (P.h - portal.h) * Math.min(1, 0.15 * dt);   // it follows you up and down: it cannot be missed
  if (portal.x <= PX + 24) { portal.x = PX + 24; portal.shut = 0.001; sfx.jump(); haptic(30); }
  return false;
}

/* ---------- drawing ---------- */
const PT_RINGS = [[1, '#2a1458'], [0.92, '#7c4dff'], [0.78, '#c9a7ff'], [0.66, '#4527a0'], [0.5, '#1b0f3d'], [0.3, '#7c4dff'], [0.14, '#ffffff']];
function drawPortal() {
  const grow = portal.out ? 1 : Math.min(1, portal.t / 14), cx = Math.round(portal.x), cy = Math.round(GROUND - portal.h - PT_RY + 4);
  PT_RINGS.forEach(([k, c], i) => {
    const s = grow * k * (1 + (i && i < 5 ? 0.05 : 0.1) * Math.sin(flapT / 5 + i * 1.7)), rx = PT_RX * s, ry = PT_RY * s;
    ctx.fillStyle = c;
    for (let y = -Math.ceil(ry / 4) * 4; y < ry; y += 4) { const u = (y + 2) / ry, half = Math.abs(u) >= 1 ? 0 : Math.round(rx * Math.sqrt(1 - u * u) / 2) * 2; if (half) ctx.fillRect(cx - half, cy + y, half * 2, 4); }
  });
  ctx.fillStyle = '#ffe9a8';                             // sparks going round: into it, or out of it on the way back
  for (let i = 0; i < 9; i++) {
    const p = (flapT / 40 + i / 9) % 1, k = (portal.out ? p : 1 - p) * 0.9 + 0.4, a = i * 2.4 + flapT / 22;
    ctx.fillRect(Math.round(cx + Math.cos(a) * PT_RX * 1.5 * k * grow), Math.round(cy + Math.sin(a) * PT_RY * 1.2 * k * grow), 4, 4);
  }
}
function drawTraveller() {                               // the player, shrinking into the portal or growing out of it
  const s = portal.out ? Math.min(1, portal.t / PT_OUT) : 1 - Math.min(1, portal.shut * 1.6);
  if (s <= 0) return;
  const y = GROUND - P.h - 24;
  ctx.save(); ctx.translate(PX + 24, y); ctx.scale(s, s); ctx.translate(-PX - 24, -y); drawPlayer(); ctx.restore();
  if (s === 1) drawShieldBubble();
}
// How closed the picture is, from 0 (open) to 1: around you in the run, around the middle in a stage
function irisShut() {
  if (maze) return maze.intro > 0 ? 1 - (MZ_INTRO - maze.intro) / PT_OPEN : maze.outro > 0 ? 1 - maze.outro / PT_SHUT : 0;
  return !portal ? 0 : portal.out ? 1 - portal.t / PT_OPEN : portal.shut;
}
function drawIris() {
  const k = Math.min(1, irisShut());
  if (k <= 0 || state !== 'running') return;
  if (reduceMotion.matches) { ctx.globalAlpha = k; ctx.fillStyle = '#0b0818'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; return; }   // a plain fade
  const cx = maze ? W / 2 : PX + 24, cy = maze ? H / 2 : GROUND - P.h - 24, r = (1 - k) * Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
  for (const [grow, c] of [[0, '#7c4dff'], [10, '#0b0818']]) {   // a violet rim, and night outside
    ctx.fillStyle = c;
    for (let y = 0; y < H; y += 8) {
      const d = y + 4 - cy, q = r + (k < 1 ? grow : 0), half = Math.abs(d) >= q ? 0 : Math.round(Math.sqrt(q * q - d * d) / 8) * 8, l = Math.round(cx - half), e = Math.round(cx + half);
      if (!half) { ctx.fillRect(0, y, W, 8); continue; }
      if (l > 0) ctx.fillRect(0, y, l, 8);
      if (e < W) ctx.fillRect(e, y, W - e, 8);
    }
  }
}
