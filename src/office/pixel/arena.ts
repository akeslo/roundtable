/**
 * The arcade arena: what the room becomes when the `neon` dial is all the way up.
 *
 * Not a re-lit office. A synthwave stage — indigo-to-magenta sky, a striped retro sun, neon-edged
 * mountains, a perspective grid floor running to the horizon — with the office furniture replaced
 * by glowing terminal stations standing on the *same* anchors `engine.ts` seats people at. The
 * engine, the walking routes and the characters are untouched: people still walk the same lanes
 * and sit in the same places; only what they sit at changes.
 *
 * Everything here is filled rectangles over the same deterministic clock as the rest of the room,
 * so the software canvas the tests and the GIF encoder use draws exactly what the browser does.
 * `Scene` decides how much of this to show (`neon` alpha) and crossfades it over the office.
 */
import { drawText, drawTextScaled, PAL, PIX, pool, rect, textWidth } from './art';

/** The horizon: the row the office's wall used to meet its floor on. */
export const HORIZON = 38;

// ------------------------------------------------------------------ colour

const hex2 = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
const rgb = (c: string): [number, number, number] => [
  parseInt(c.slice(1, 3), 16),
  parseInt(c.slice(3, 5), 16),
  parseInt(c.slice(5, 7), 16),
];
/** A colour `f` of the way from `a` to `b`, as `#rrggbb` (the only form the soft canvas reads). */
export function mix(a: string, b: string, f: number): string {
  const x = rgb(a);
  const y = rgb(b);
  const k = f < 0 ? 0 : f > 1 ? 1 : f;
  return `#${hex2(x[0] + (y[0] - x[0]) * k)}${hex2(x[1] + (y[1] - x[1]) * k)}${hex2(x[2] + (y[2] - x[2]) * k)}`;
}

/** Walks a list of stops; `f` 0..1. */
function ramp(stops: readonly string[], f: number): string {
  const k = Math.max(0, Math.min(0.9999, f)) * (stops.length - 1);
  const i = Math.floor(k);
  return mix(stops[i], stops[i + 1], k - i);
}

export const AR = {
  magenta: '#ff3ea5',
  pink: '#ff9bd0',
  cyan: '#28e7ff',
  ice: '#b8f7ff',
  gold: '#ffd84a',
  violet: '#8a4dff',
  ink: '#0b0620',
  body: '#1d1040',
  body2: '#2c1a5c',
  body3: '#3d2878',
} as const;

/** Top of the ceiling strip down to the horizon. */
const SKY = ['#070418', '#140a3a', '#2c0f5e', '#5a1478', '#a0217f', '#e0368e'] as const;

/** Tiny deterministic hash, for the star field. */
const h32 = (n: number): number => {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
};

// ------------------------------------------------------------------ the sky

const SUN = { cx: 240, cy: 14, r: 46 } as const;
/** Room-space y of the top of the ceiling strip that sits over the buffer. */
const SKY_TOP = -72;

/**
 * The sky, sun and mountains, for buffer rows `0 .. rows-1` where buffer row `r` is room row
 * `r + oy`. The room draws it with `oy` 0; the ceiling strip above the room draws it with
 * `oy = -CEILING_H`, so the sun's dome carries on up into the headroom without a seam.
 */
export function drawSky(ctx: CanvasRenderingContext2D, oy: number, rows: number, t: number): void {
  const y0 = Math.max(0, SKY_TOP - oy);
  const y1 = Math.min(rows, HORIZON + 1 - oy);
  // Banded gradient: quantised to 3-row steps with a one-row dither between steps, which is how
  // a sixteen-bit sky reads as a gradient rather than as a smear.
  for (let r = y0; r < y1; r++) {
    const ry = r + oy;
    const f = (ry - SKY_TOP) / (HORIZON - SKY_TOP);
    const q = Math.floor(f * 30) / 30;
    rect(ctx, 0, r, PIX.w, 1, ramp(SKY, q));
    if (ry % 3 === 0) {
      const c = ramp(SKY, q + 1 / 30);
      for (let x = ry & 1 ? 0 : 1; x < PIX.w; x += 2) rect(ctx, x, r, 1, 1, c);
    }
  }

  // Stars, only in the dark upper half; a few twinkle.
  for (let i = 0; i < 90; i++) {
    const h = h32(i * 7919 + 13);
    const sx = h % PIX.w;
    const syRoom = SKY_TOP + ((h >>> 9) % 70);
    const r = syRoom - oy;
    if (r < 0 || r >= rows || syRoom > 6) continue;
    const tw = 0.5 + 0.5 * Math.sin(t / 700 + (h % 97));
    rect(ctx, sx, r, 1, 1, h % 5 === 0 ? AR.ice : '#ffffff', (h % 3 === 0 ? tw : 0.55) * 0.9);
  }

  // Sun bloom behind the disc.
  const sunR = SUN.cy - oy;
  pool(ctx, SUN.cx, sunR, 90, 44, AR.magenta, 0.22, 5);

  // The striped sun: a disc with a hot ramp and horizontal cuts that widen toward the horizon.
  const top = SUN.cy - SUN.r;
  for (let ry = top; ry <= Math.min(HORIZON, SUN.cy + SUN.r); ry++) {
    const r = ry - oy;
    if (r < 0 || r >= rows) continue;
    const d = (ry - SUN.cy) / SUN.r;
    const half = Math.round(SUN.r * Math.sqrt(Math.max(0, 1 - d * d)));
    if (half <= 0) continue;
    // Cuts in the lower 55%: band period 7, gap growing 1 -> 4 rows.
    const below = ry - (SUN.cy - SUN.r * 0.1);
    if (below > 0) {
      const period = 7;
      const gap = 1 + Math.floor((below / (SUN.r * 1.1)) * 4);
      if (((below + Math.floor(t / 180)) % period) < gap) continue;
    }
    const f = (ry - top) / (SUN.r * 2);
    const c = ramp(['#fff27a', '#ffc44a', '#ff8a3d', '#ff4f7a', '#ff2e9a'], f * 1.15);
    rect(ctx, SUN.cx - half, r, half * 2 + 1, 1, c);
    // A hot rim on the left, a shaded rim on the right: roundness at a glance.
    rect(ctx, SUN.cx - half, r, 1, 1, '#fff8c0', 0.8);
  }

  // Mountains: two ranges each side, back range cyan-edged, front range magenta-edged.
  mountains(ctx, oy, rows, BACK, '#241050', AR.cyan, 0.9);
  mountains(ctx, oy, rows, FRONT, '#140833', AR.magenta, 1);

  // The horizon itself: a hot line with glow either side.
  const hr = HORIZON - oy;
  if (hr >= 0 && hr < rows) {
    rect(ctx, 0, hr, PIX.w, 1, AR.pink);
    rect(ctx, 0, hr - 1, PIX.w, 1, AR.magenta, 0.55);
  }
}

type Peak = readonly [number, number];
const BACK: readonly Peak[] = [
  [0, 16], [26, 24], [52, 14], [84, 28], [118, 12], [150, 20], [178, 6], [196, 0],
  [290, 0], [312, 9], [338, 22], [366, 13], [398, 27], [430, 15], [458, 23], [480, 12],
];
const FRONT: readonly Peak[] = [
  [0, 9], [18, 13], [44, 5], [70, 17], [100, 7], [128, 12], [150, 3], [164, 0],
  [318, 0], [336, 6], [360, 14], [384, 5], [412, 16], [440, 8], [466, 12], [480, 6],
];

function heightAt(peaks: readonly Peak[], x: number): number {
  for (let i = 0; i < peaks.length - 1; i++) {
    const [ax, ah] = peaks[i];
    const [bx, bh] = peaks[i + 1];
    if (x >= ax && x <= bx) return ah + ((bh - ah) * (x - ax)) / Math.max(1, bx - ax);
  }
  return 0;
}

function mountains(
  ctx: CanvasRenderingContext2D,
  oy: number,
  rows: number,
  peaks: readonly Peak[],
  fill: string,
  edge: string,
  edgeA: number,
): void {
  let prev = -1;
  for (let x = 0; x < PIX.w; x++) {
    const h = Math.round(heightAt(peaks, x));
    if (h <= 0) {
      prev = -1;
      continue;
    }
    const topRoom = HORIZON - h;
    const r0 = Math.max(0, topRoom - oy);
    const r1 = Math.min(rows, HORIZON - oy);
    if (r1 > r0) {
      rect(ctx, x, r0, 1, r1 - r0, fill);
      // Faint wireframe ridges inside the silhouette.
      if (x % 9 === 0) rect(ctx, x, r0 + 2, 1, r1 - r0 - 2, edge, 0.12);
    }
    // The neon ridge: join to the previous column so steep flanks stay one unbroken tube.
    const a = prev < 0 ? topRoom : Math.min(prev, topRoom);
    const b = prev < 0 ? topRoom : Math.max(prev, topRoom);
    for (let ry = a; ry <= b; ry++) {
      const r = ry - oy;
      if (r >= 0 && r < rows) rect(ctx, x, r, 1, 1, edge, edgeA);
    }
    prev = topRoom;
  }
}

// ------------------------------------------------------------------ the floor

const VP_X = 240;

/** The grid floor, horizon to the bottom of the buffer. */
export function drawFloor(ctx: CanvasRenderingContext2D, t: number): void {
  const y0 = HORIZON + 1;
  const depth = PIX.h - y0;
  for (let y = y0; y < PIX.h; y++) {
    const f = (y - y0) / depth;
    rect(ctx, 0, y, PIX.w, 1, ramp(['#3a0c52', '#23093f', '#170733', '#12062c'], Math.floor(f * 12) / 12));
  }
  // Horizon haze.
  for (let i = 0; i < 6; i++) rect(ctx, 0, y0 + i, PIX.w, 1, AR.magenta, 0.35 * (1 - i / 6));

  // Horizontal lines: evenly spaced in depth, projected, scrolling slowly toward the viewer.
  const scroll = (t / 2400) % 1;
  for (let k = 0; k < 22; k++) {
    const p = (k + 1 - scroll) / 22;
    const yy = Math.round(y0 + depth * p * p);
    if (yy <= y0 || yy >= PIX.h) continue;
    const near = (yy - y0) / depth;
    rect(ctx, 0, yy, PIX.w, 1, AR.magenta, 0.18 + 0.42 * near);
  }

  // Vertical lines radiating from the vanishing point.
  for (let i = -24; i <= 24; i++) {
    const spread = i * 44; // x offset at the bottom row
    let prevX = VP_X;
    for (let y = y0; y < PIX.h; y++) {
      const near = (y - HORIZON) / (PIX.h - HORIZON);
      const x = Math.round(VP_X + spread * near);
      const a = Math.min(prevX, x);
      const w = Math.max(1, Math.abs(x - prevX));
      if (a > PIX.w || a + w < 0) {
        prevX = x;
        continue;
      }
      rect(ctx, a, y, w, 1, AR.magenta, 0.12 + 0.4 * near);
      prevX = x;
    }
  }
}

/** A soft floor-glow in a colour, for under a station or the arena ring. */
export function floorGlow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, c: string, a: number): void {
  pool(ctx, cx, cy, rx, ry, c, a, 4);
}

// ------------------------------------------------------------------ the marquee

/** "ROUNDTABLE" in tubes, floating in the sky on the right. */
export function drawMarquee(ctx: CanvasRenderingContext2D, cx: number, y: number, t: number): void {
  const word = 'ROUNDTABLE';
  const k = 2;
  const w = textWidth(word) * k + k;
  const bob = Math.round(Math.sin(t / 900));
  const x = Math.round(cx - w / 2);
  const yy = y + bob;
  pool(ctx, cx, yy + 6, w / 2 + 14, 12, AR.magenta, 0.28, 4);
  // Frame.
  rect(ctx, x - 5, yy - 4, w + 10, 18, AR.ink, 0.72);
  rect(ctx, x - 5, yy - 4, w + 10, 1, AR.magenta);
  rect(ctx, x - 5, yy + 13, w + 10, 1, AR.magenta);
  rect(ctx, x - 5, yy - 4, 1, 18, AR.magenta);
  rect(ctx, x + w + 4, yy - 4, 1, 18, AR.magenta);
  rect(ctx, x - 3, yy - 2, w + 6, 1, AR.pink, 0.35);
  // Chaser bulbs along the top and bottom rails.
  const step = Math.floor(t / 160);
  for (let i = 0; i < w + 10; i += 4) {
    const on = ((i >> 2) + step) % 3 === 0;
    rect(ctx, x - 5 + i, yy - 4, 1, 1, on ? '#ffffff' : AR.gold, on ? 1 : 0.7);
    rect(ctx, x - 5 + i, yy + 13, 1, 1, on ? '#ffffff' : AR.gold, on ? 1 : 0.7);
  }
  // Glow halo, then the tube, then its hot core.
  drawTextScaled(ctx, word, x + 1, yy + 1, k, AR.magenta, 0.9);
  drawTextScaled(ctx, word, x, yy, k, AR.cyan);
}

// ------------------------------------------------------------------ the mission screen

/** The task, on a translucent holo screen hung in the sky where the whiteboard was. */
export function drawMission(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yBase: number,
  w: number,
  h: number,
  lines: readonly string[],
  more: boolean,
  tally: { live: number; done: number },
  t: number,
): void {
  const x0 = Math.round(cx - w / 2);
  const y0 = yBase - h + 1;
  rect(ctx, x0, y0, w, h, AR.ink, 0.8);
  // Scanlines through the glass.
  for (let y = y0 + 1; y < y0 + h; y += 2) rect(ctx, x0 + 1, y, w - 2, 1, AR.cyan, 0.05);
  rect(ctx, x0, y0, w, 1, AR.cyan);
  rect(ctx, x0, y0 + h - 1, w, 1, AR.cyan);
  rect(ctx, x0, y0, 1, h, AR.cyan);
  rect(ctx, x0 + w - 1, y0, 1, h, AR.cyan);
  // Magenta corner brackets.
  for (const [bx, by, dx, dy] of [
    [x0 - 1, y0 - 1, 1, 1],
    [x0 + w, y0 - 1, -1, 1],
    [x0 - 1, y0 + h, 1, -1],
    [x0 + w, y0 + h, -1, -1],
  ] as const) {
    rect(ctx, Math.min(bx, bx + dx * 3), by, 4, 1, AR.magenta);
    rect(ctx, bx, Math.min(by, by + dy * 3), 1, 4, AR.magenta);
  }
  drawText(ctx, 'MISSION', x0 + 3, y0 + 3, AR.magenta);
  const blink = Math.floor(t / 500) % 2 === 0;
  if (blink) rect(ctx, x0 + 3 + textWidth('MISSION') + 2, y0 + 3, 2, 5, AR.magenta);
  const tag = `${tally.live}UP ${tally.done}CLR`;
  drawText(ctx, tag, x0 + w - 3 - textWidth(tag), y0 + 3, AR.gold);
  lines.slice(0, 3).forEach((l, i) => {
    const s = i === Math.min(2, lines.length - 1) && more ? `${l}...` : l;
    drawText(ctx, s, x0 + 3, y0 + 10 + i * 6, AR.ice);
  });
}

// ------------------------------------------------------------------ the portal

/** The door, as a neon portal standing on the horizon. `open` 0..1 flares it. */
export function drawPortal(ctx: CanvasRenderingContext2D, cx: number, yBase: number, t: number, open: number): void {
  const rx = 10;
  const ry = 16;
  const cy = yBase - ry;
  pool(ctx, cx, yBase + 3, 20, 5, AR.cyan, 0.35 + 0.3 * open, 3);
  pool(ctx, cx, cy, 20, 22, AR.violet, 0.25 + 0.3 * open, 4);
  for (let ry2 = -ry; ry2 <= ry; ry2++) {
    const f = ry2 / ry;
    const half = Math.round(rx * Math.sqrt(1 - f * f));
    const y = cy + ry2;
    // Vortex: bands that rotate with t.
    for (let x = -half; x <= half; x++) {
      const ang = Math.atan2(ry2 / ry, x / rx);
      const dist = Math.hypot(x / rx, ry2 / ry);
      const v = Math.sin(ang * 3 + dist * 9 - t / 260);
      const c = v > 0.35 ? AR.cyan : v > -0.2 ? '#4a1d9a' : '#1a0a3e';
      rect(ctx, cx + x, y, 1, 1, c, v > 0.35 ? 0.55 + 0.4 * open : 1);
    }
    // Outer ring magenta, inner ring cyan.
    rect(ctx, cx - half - 1, y, 1, 1, AR.magenta);
    rect(ctx, cx + half + 1, y, 1, 1, AR.magenta);
    rect(ctx, cx - half, y, 1, 1, AR.pink, 0.8);
    rect(ctx, cx + half, y, 1, 1, AR.pink, 0.8);
  }
  rect(ctx, cx - 3, cy - ry - 1, 7, 1, AR.magenta);
  rect(ctx, cx - 3, cy + ry + 1, 7, 1, AR.magenta);
  // Pylons either side.
  for (const px of [cx - rx - 5, cx + rx + 4]) {
    rect(ctx, px, yBase - 26, 2, 27, AR.body2);
    rect(ctx, px, yBase - 26, 2, 1, AR.cyan);
    const blink = Math.floor(t / 300 + px) % 4 === 0;
    rect(ctx, px, yBase - 20, 2, 2, blink ? '#ffffff' : AR.cyan, 0.9);
    rect(ctx, px, yBase - 12, 2, 2, AR.magenta, 0.8);
  }
}

// ------------------------------------------------------------------ stations

export type StationState = {
  /** The agent's own tint, for the neon trim. */
  tint: string;
  /** Somebody is assigned here and has not gone home. */
  lit: boolean;
  /** An open tool call: the screen is live. */
  working: boolean;
  errored: boolean;
  seed: number;
};

/**
 * A terminal station, anchored like the desk it replaces: centred on `cx`, bottom row `yBase`,
 * `w` wide (the desk's own width), so the seat in front of it is where the chair was.
 */
export function drawStation(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yBase: number,
  w: number,
  boss: boolean,
  s: StationState,
  t: number,
): void {
  const x0 = Math.round(cx - w / 2);
  const trim = s.errored ? '#ff4d6a' : boss ? AR.gold : s.lit ? s.tint : '#5a4a8a';
  const glowA = s.lit ? (s.working ? 0.42 : 0.3) : 0.1;
  pool(ctx, cx, yBase + 2, w / 2 + 8, 7, trim, glowA, 4);

  // Console body: a low wedge — top deck, then the front face.
  const bodyH = boss ? 11 : 9;
  const deckH = 4;
  const yTop = yBase - bodyH - deckH + 1;
  rect(ctx, x0 + 1, yBase + 1, w - 2, 1, '#000000', 0.45);
  rect(ctx, x0 + 2, yTop, w - 4, deckH, AR.body3);
  rect(ctx, x0 + 2, yTop, w - 4, 1, mix(AR.body3, '#ffffff', 0.2));
  rect(ctx, x0, yTop + deckH, w, bodyH, AR.body);
  rect(ctx, x0, yTop + deckH, w, 1, trim);
  rect(ctx, x0, yTop + deckH + 1, w, 1, trim, 0.35);
  rect(ctx, x0, yTop + deckH, 1, bodyH, trim, 0.7);
  rect(ctx, x0 + w - 1, yTop + deckH, 1, bodyH, trim, 0.7);
  rect(ctx, x0 + 1, yBase, w - 2, 1, trim, s.lit ? 0.9 : 0.4);
  // Front-face grille / lights.
  for (let i = 0; i < Math.floor((w - 8) / 4); i++) {
    const on = s.lit && (i + Math.floor(t / (s.working ? 120 : 400)) + s.seed) % 5 === 0;
    rect(ctx, x0 + 4 + i * 4, yTop + deckH + 4, 2, 1, on ? '#ffffff' : trim, on ? 1 : 0.3);
  }
  // Joystick + buttons on the deck, arcade style.
  rect(ctx, x0 + 5, yTop - 2, 1, 3, '#cfc6ff');
  rect(ctx, x0 + 4, yTop - 3, 3, 2, AR.magenta);
  rect(ctx, x0 + w - 10, yTop + 1, 2, 1, AR.cyan, s.lit ? 1 : 0.4);
  rect(ctx, x0 + w - 7, yTop + 1, 2, 1, AR.gold, s.lit ? 1 : 0.4);

  // The holo screen, standing on the deck.
  const scW = boss ? 30 : 22;
  const scH = boss ? 15 : 13;
  const sx0 = Math.round(cx - scW / 2);
  const sy0 = yTop - scH - 1;
  rect(ctx, cx - 1, sy0 + scH, 3, 2, AR.body3);
  rect(ctx, sx0 - 1, sy0 - 1, scW + 2, scH + 2, AR.ink);
  rect(ctx, sx0 - 1, sy0 - 1, scW + 2, 1, trim, s.lit ? 1 : 0.5);
  rect(ctx, sx0 - 1, sy0 + scH, scW + 2, 1, trim, s.lit ? 1 : 0.5);
  rect(ctx, sx0 - 1, sy0 - 1, 1, scH + 2, trim, s.lit ? 1 : 0.5);
  rect(ctx, sx0 + scW, sy0 - 1, 1, scH + 2, trim, s.lit ? 1 : 0.5);
  if (!s.lit) {
    const pulse = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t / 900 + s.seed));
    rect(ctx, cx, sy0 + Math.floor(scH / 2), 1, 1, AR.cyan, pulse);
    return;
  }
  rect(ctx, sx0, sy0, scW, scH, mix(AR.ink, trim, 0.18));
  if (s.errored) {
    // A red GAME OVER-ish cross.
    for (let i = 0; i < Math.min(scW, scH) - 4; i++) {
      rect(ctx, sx0 + 2 + i + Math.floor((scW - scH) / 2), sy0 + 2 + i, 1, 1, '#ff4d6a');
      rect(ctx, sx0 + scW - 3 - i - Math.floor((scW - scH) / 2), sy0 + 2 + i, 1, 1, '#ff4d6a');
    }
  } else {
    // Equaliser bars — typing when working, a slow idle wave otherwise.
    const n = Math.floor((scW - 4) / 3);
    for (let i = 0; i < n; i++) {
      const ph = s.working ? t / 110 : t / 700;
      const v = 0.5 + 0.5 * Math.sin(ph + i * 1.7 + s.seed);
      const bh = 1 + Math.round(v * (scH - 5));
      rect(ctx, sx0 + 2 + i * 3, sy0 + scH - 2 - bh, 2, bh, i % 2 ? AR.cyan : trim, 0.95);
    }
  }
  // Scanline + glass sheen.
  rect(ctx, sx0, sy0 + (Math.floor(t / 90 + s.seed) % scH), scW, 1, '#ffffff', 0.12);
  rect(ctx, sx0, sy0, scW, 1, '#ffffff', 0.18);
  if (boss) {
    // The crown: the orchestrator's station wears it.
    const cxr = Math.round(cx);
    rect(ctx, cxr - 5, sy0 - 5, 11, 2, AR.gold);
    rect(ctx, cxr - 5, sy0 - 7, 1, 2, AR.gold);
    rect(ctx, cxr, sy0 - 8, 1, 3, AR.gold);
    rect(ctx, cxr + 5, sy0 - 7, 1, 2, AR.gold);
    rect(ctx, cxr, sy0 - 9, 1, 1, '#ffffff');
  }
}

/**
 * The seat back drawn *in front of* whoever is in it, exactly where the office chair's back was —
 * so a seated agent's head and shoulders show over it and the rest is the pod.
 */
export function drawPodSeat(ctx: CanvasRenderingContext2D, cx: number, yBase: number, tint: string, empty = false): void {
  const x = Math.round(cx);
  const shell = mix(tint, AR.ink, empty ? 0.8 : 0.55);
  const lit = empty ? 0.45 : 1;
  // Pedestal and its floor ring.
  rect(ctx, x - 1, yBase - 3, 3, 3, '#2a2050');
  rect(ctx, x - 5, yBase, 11, 1, tint, empty ? 0.3 : 0.7);
  // Seat pan, seen past the back.
  rect(ctx, x - 7, yBase - 5, 15, 2, '#0a0618');
  rect(ctx, x - 6, yBase - 5, 13, 1, shell);
  // Racing-seat back: headrest, shoulders, waist.
  const rows: readonly [number, number][] = [
    [-15, 3], [-14, 3], [-13, 5], [-12, 6], [-11, 6], [-10, 6], [-9, 6], [-8, 5], [-7, 5], [-6, 6],
  ];
  for (const [dy, half] of rows) {
    rect(ctx, x - half - 1, yBase + dy, half * 2 + 3, 1, '#0a0618');
    rect(ctx, x - half, yBase + dy, half * 2 + 1, 1, shell);
  }
  rect(ctx, x - 3, yBase - 16, 7, 1, '#0a0618');
  // Neon piping down both bolsters and across the headrest.
  for (const [dy, half] of rows) {
    if (dy < -13) continue;
    rect(ctx, x - half, yBase + dy, 1, 1, tint, lit);
    rect(ctx, x + half, yBase + dy, 1, 1, tint, lit);
  }
  rect(ctx, x - 2, yBase - 15, 5, 1, tint, lit * 0.9);
  // A centre stripe and a sheen, so it reads as a padded shell not a box.
  rect(ctx, x, yBase - 12, 1, 6, mix(tint, '#ffffff', 0.3), empty ? 0.25 : 0.55);
  rect(ctx, x - 4, yBase - 12, 2, 1, '#ffffff', empty ? 0.08 : 0.2);
}

// ------------------------------------------------------------------ the boss arena

/** The ring decal on the floor round the holo platform. Drawn with the floor, under people. */
export function drawArenaRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number): void {
  pool(ctx, cx, cy, 64, 20, AR.violet, 0.3, 4);
  ellipse(ctx, cx, cy, 58, 18, AR.magenta, 0.9);
  ellipse(ctx, cx, cy, 52, 16, AR.cyan, 0.35);
  // Rotating tick marks on the outer ring.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + t / 2200;
    rect(ctx, Math.round(cx + Math.cos(a) * 58), Math.round(cy + Math.sin(a) * 18), 2, 1, i % 4 === 0 ? '#ffffff' : AR.pink);
  }
}

function ellipse(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, c: string, a: number): void {
  const n = Math.round(rx * 4);
  let px = NaN;
  let py = NaN;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(ang) * rx);
    const y = Math.round(cy + Math.sin(ang) * ry);
    if (x === px && y === py) continue;
    rect(ctx, x, y, 1, 1, c, a);
    px = x;
    py = y;
  }
}

/** The holo platform where the roundtable stood: a glowing disc with a projected emblem. */
export function drawPlatform(ctx: CanvasRenderingContext2D, cx: number, yBase: number, t: number): void {
  const cy = yBase - 12;
  const rx = 27;
  const ry = 8;
  const thick = 4;
  // Side of the disc.
  for (let y = -ry; y <= ry; y++) {
    const f = y / ry;
    const half = Math.round(rx * Math.sqrt(1 - f * f));
    rect(ctx, cx - half, cy + y + thick, half * 2 + 1, 1, AR.body);
  }
  rect(ctx, cx - rx, cy + thick - 1, rx * 2 + 1, 1, AR.magenta, 0.6);
  // Top face.
  for (let y = -ry; y <= ry; y++) {
    const f = y / ry;
    const half = Math.round(rx * Math.sqrt(1 - f * f));
    rect(ctx, cx - half, cy + y, half * 2 + 1, 1, mix(AR.body2, AR.violet, 0.25 + 0.2 * (1 - Math.abs(f))));
  }
  ellipse(ctx, cx, cy, rx, ry, AR.cyan, 1);
  ellipse(ctx, cx, cy, rx - 7, ry - 2, AR.magenta, 0.8);
  ellipse(ctx, cx, cy, 8, 2, '#ffffff', 0.7);
  // Light spokes on the lip, chasing.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI + t / 900;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.abs(Math.sin(a)) * ry + thick - 1);
    rect(ctx, x, y, 1, 1, '#ffffff', 0.9);
  }
  // The projection: a beam and a turning diamond with the table's name on it.
  for (let i = 0; i < 16; i++) {
    const w = 3 + Math.round(i * 0.9);
    rect(ctx, cx - Math.floor(w / 2), cy - i - 1, w, 1, AR.cyan, 0.16 * (1 - i / 16) + 0.03);
  }
  const hov = cy - 22 + Math.round(Math.sin(t / 500) * 1.5);
  const spin = Math.abs(Math.cos(t / 700));
  const hw = Math.max(1, Math.round(8 * spin));
  for (let y = -8; y <= 8; y++) {
    const half = Math.round(hw * (1 - Math.abs(y) / 8));
    rect(ctx, cx - half, hov + y, half * 2 + 1, 1, y < 0 ? AR.ice : AR.cyan, 0.75);
  }
  rect(ctx, cx - hw, hov, hw * 2 + 1, 1, '#ffffff', 0.9);
}
