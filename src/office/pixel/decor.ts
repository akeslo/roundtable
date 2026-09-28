/**
 * The props that make the office somewhere people would want to work late: the neon sign the
 * room is named after, an arcade cabinet, a server rack, a bookshelf, a vending machine, the city
 * through the windows — and the synthwave after-hours pass that lights all of them.
 *
 * Same rules as the rest of `pixel/`: every prop is anchored at the **bottom row it occupies**,
 * colours come from `PAL`, light is hard-stepped, and nothing is random. Anything that blinks or
 * animates is a function of the tick `t` and a `hash()` of fixed integers, so the same instant is
 * the same picture every time and a preview PNG is evidence.
 *
 * `neon` is a dial like `night`, never a switch. Each prop draws its "tubes off" self in the normal
 * pass (graded by the night wash like everything else), and a separate `*Glow` call made **after**
 * the grade paints the lit tubes and their spill at `neon` alpha — because a tube of light is the
 * one thing in the room the dark does not dim.
 */
import { drawTextScaled, PAL, PIX, pool, rect, textWidth } from './art';
import type { PreviewItem } from './preview';

// ---------------------------------------------------------------- helpers

function hash(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x165667b1, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** A half-open pixel box. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

function clipped(
  ctx: CanvasRenderingContext2D,
  b: Box,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha = 1,
): void {
  const ax = Math.max(b.x0, Math.round(x));
  const ay = Math.max(b.y0, Math.round(y));
  const bx = Math.min(b.x1, Math.round(x) + Math.round(w));
  const by = Math.min(b.y1, Math.round(y) + Math.round(h));
  if (bx > ax && by > ay) rect(ctx, ax, ay, bx - ax, by - ay, color, alpha);
}

/** Contact shadow under a floor-standing prop, so nothing floats. */
function contact(ctx: CanvasRenderingContext2D, cx: number, yBase: number, w: number): void {
  pool(ctx, cx, yBase, Math.round(w / 2) + 2, 2, PAL.shd, 0.45, 2);
}

/** A boxy cabinet body: outline, face, a lit left edge and a shaded right edge. */
function body(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  face: string,
  lit: string,
  dark: string,
): void {
  rect(ctx, x0, y0, w, h, PAL.out);
  rect(ctx, x0 + 1, y0 + 1, w - 2, h - 2, face);
  rect(ctx, x0 + 1, y0 + 1, w - 2, 1, lit);
  rect(ctx, x0 + 1, y0 + 1, 1, h - 2, lit);
  rect(ctx, x0 + w - 2, y0 + 1, 1, h - 2, dark);
}

// ---------------------------------------------------------------- neon sign

export const SIGN_TEXT = 'ROUNDTABLE';
/** Glyph scale: the one word in the room meant to be read from across it. */
const SIGN_SCALE = 2;
const SIGN_TEXT_W = textWidth(SIGN_TEXT) * SIGN_SCALE;
export const SIGN = { w: SIGN_TEXT_W + 10, h: 21 } as const;

function signGeo(cx: number, yBase: number) {
  const x0 = Math.round(cx - SIGN.w / 2);
  const y0 = Math.round(yBase) - SIGN.h + 1;
  return { x0, y0, tx: x0 + 5, ty: y0 + 4, lineY: y0 + 16 };
}

/** Per-letter x, so a single tube can flicker without the word jittering. */
function letterXs(tx: number): number[] {
  const xs: number[] = [];
  let x = tx;
  for (let i = 0; i < SIGN_TEXT.length; i++) {
    xs.push(x);
    x += 4 * SIGN_SCALE;
  }
  return xs;
}

/**
 * The sign as it hangs with the power off: a dark backing board on two standoffs, the word bent in
 * pale pink glass, a cyan underline tube. Readable by day — pale tubes on a near-black board is the
 * strongest contrast on the wall — which is the point: it is the room's name, lit or not.
 */
export function drawNeonSign(ctx: CanvasRenderingContext2D, cx: number, yBase: number): void {
  const { x0, y0, tx, ty, lineY } = signGeo(cx, yBase);
  const w = SIGN.w;
  const h = SIGN.h - 1;
  // Standoffs, then the board's own shadow on the wall.
  rect(ctx, x0 + 1, y0 + h, w - 1, 1, PAL.shd, 0.4);
  rect(ctx, x0, y0, w, h, PAL.out);
  rect(ctx, x0 + 1, y0 + 1, w - 2, h - 2, PAL.ngd);
  rect(ctx, x0 + 1, y0 + 1, w - 2, 1, PAL.ou2);
  for (const sx of [x0 + 3, x0 + w - 4]) {
    rect(ctx, sx, y0 + 2, 1, 1, PAL.me3);
    rect(ctx, sx, y0 + h - 3, 1, 1, PAL.me3);
  }
  // Unlit tubes: glass tinted the colour it will glow.
  drawTextScaled(ctx, SIGN_TEXT, tx + 1, ty + 1, SIGN_SCALE, PAL.out, 0.8);
  drawTextScaled(ctx, SIGN_TEXT, tx, ty, SIGN_SCALE, PAL.ne2, 0.62);
  rect(ctx, tx, lineY, SIGN_TEXT_W, 1, PAL.nc2, 0.4);
}

/**
 * The sign switched on — magenta word, cyan underline, spill on the wall around it. Drawn after the
 * grade. One tube (the second T) catches a stutter now and then: the difference between a sign
 * and a label.
 */
export function drawNeonSignGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yBase: number,
  neon: number,
  t: number,
): void {
  const n = clamp01(neon);
  if (n <= 0.01) return;
  const { x0, y0, tx, ty, lineY } = signGeo(cx, yBase);
  pool(ctx, cx, y0 + 10, SIGN.w / 2 + 14, 17, PAL.neo, 0.22 * n, 4);
  pool(ctx, cx, lineY + 1, SIGN.w / 2 + 4, 5, PAL.nec, 0.18 * n, 3);
  const xs = letterXs(tx);
  const stutter = Math.floor(t / 110) % 41;
  for (let i = 0; i < SIGN_TEXT.length; i++) {
    const ch = SIGN_TEXT[i];
    const a = n * (i === 5 && (stutter === 0 || stutter === 2) ? 0.35 : 1);
    // Halo one pixel out, then the tube, then its hot core.
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      drawTextScaled(ctx, ch, xs[i] + dx, ty + dy, SIGN_SCALE, PAL.neo, 0.45 * a);
    }
    drawTextScaled(ctx, ch, xs[i], ty, SIGN_SCALE, PAL.neo, a);
    drawTextScaled(ctx, ch, xs[i], ty, SIGN_SCALE, PAL.ne2, 0.4 * a);
  }
  rect(ctx, tx - 1, lineY - 1, SIGN_TEXT_W + 2, 3, PAL.nec, 0.35 * n);
  rect(ctx, tx, lineY, SIGN_TEXT_W, 1, PAL.nc2, n);
  void x0;
}

// ---------------------------------------------------------------- arcade cabinet

export const ARCADE = { w: 18, h: 34 } as const;

/** Where the arcade's screen is, so the glow pass and the body agree. */
function arcadeScreen(cx: number, yBase: number): Box {
  const x0 = Math.round(cx) - 9;
  const y0 = Math.round(yBase) - ARCADE.h + 1;
  return { x0: x0 + 3, y0: y0 + 8, x1: x0 + 15, y1: y0 + 18 };
}

/** The attract-mode loop: a row of invaders marching, a ship, a shot. Pure function of `t`. */
function arcadeGame(ctx: CanvasRenderingContext2D, s: Box, t: number, alpha: number): void {
  const step = Math.floor(t / 400);
  const dx = [0, 1, 2, 1][step % 4];
  for (let i = 0; i < 3; i++) {
    const ix = s.x0 + 1 + dx + i * 3;
    clipped(ctx, s, ix, s.y0 + 2, 2, 1, PAL.ok, alpha);
    clipped(ctx, s, ix + (step % 2), s.y0 + 3, 1, 1, PAL.ok, alpha);
  }
  const ship = s.x0 + 2 + (Math.floor(t / 300) % 7);
  clipped(ctx, s, ship, s.y1 - 2, 3, 1, PAL.nec, alpha);
  clipped(ctx, s, ship + 1, s.y1 - 3, 1, 1, PAL.nec, alpha);
  const shot = Math.floor(t / 90) % 6;
  clipped(ctx, s, ship + 1, s.y1 - 4 - shot, 1, 1, PAL.wht, alpha);
}

/** An upright arcade cabinet, front on: marquee, screen, control deck, coin door. */
export function drawArcade(ctx: CanvasRenderingContext2D, cx: number, yBase: number, t: number): void {
  const x0 = Math.round(cx) - 9;
  const y0 = Math.round(yBase) - ARCADE.h + 1;
  contact(ctx, cx, yBase, ARCADE.w);
  body(ctx, x0, y0, ARCADE.w, ARCADE.h - 1, PAL.npu, '#5a2a8a', PAL.ngd);
  // Side-art stripes down the flanks.
  rect(ctx, x0 + 1, y0 + 20, 1, 8, PAL.neo, 0.7);
  rect(ctx, x0 + ARCADE.w - 2, y0 + 20, 1, 8, PAL.nec, 0.7);
  // Marquee.
  rect(ctx, x0 + 2, y0 + 2, 14, 4, PAL.out);
  rect(ctx, x0 + 3, y0 + 3, 12, 2, PAL.ne2, 0.85);
  rect(ctx, x0 + 5, y0 + 3, 1, 2, PAL.neo);
  rect(ctx, x0 + 8, y0 + 3, 2, 2, PAL.neo);
  rect(ctx, x0 + 12, y0 + 3, 1, 2, PAL.neo);
  // Bezel and screen.
  const s = arcadeScreen(cx, yBase);
  rect(ctx, s.x0 - 1, s.y0 - 1, s.x1 - s.x0 + 2, s.y1 - s.y0 + 2, PAL.out);
  rect(ctx, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, PAL.ngd);
  arcadeGame(ctx, s, t, 0.9);
  rect(ctx, s.x0, s.y0, 3, 1, PAL.wht, 0.18); // glass glint
  // Control deck, sloping toward the player.
  rect(ctx, x0 + 1, y0 + 19, 16, 1, PAL.ou2);
  rect(ctx, x0 + 1, y0 + 20, 16, 3, PAL.bl2);
  rect(ctx, x0 + 1, y0 + 20, 16, 1, PAL.me2);
  rect(ctx, x0 + 1, y0 + 23, 16, 1, PAL.out);
  rect(ctx, x0 + 4, y0 + 18, 1, 3, PAL.me3); // stick
  rect(ctx, x0 + 3, y0 + 17, 3, 2, PAL.err);
  rect(ctx, x0 + 3, y0 + 17, 1, 1, PAL.wht, 0.6);
  rect(ctx, x0 + 9, y0 + 21, 2, 1, PAL.wrn);
  rect(ctx, x0 + 12, y0 + 21, 2, 1, PAL.nec);
  // Coin door.
  rect(ctx, x0 + 5, y0 + 25, 8, 6, PAL.out);
  rect(ctx, x0 + 6, y0 + 26, 6, 4, PAL.bl2);
  rect(ctx, x0 + 7, y0 + 27, 1, 2, PAL.lm2);
  rect(ctx, x0 + 10, y0 + 27, 1, 2, PAL.lm2);
}

/** The cabinet's screen and marquee spilling light — post-grade, scaled by `glow` (0..1). */
export function drawArcadeGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yBase: number,
  t: number,
  glow: number,
): void {
  const g = clamp01(glow);
  if (g <= 0.01) return;
  const s = arcadeScreen(cx, yBase);
  const y0 = Math.round(yBase) - ARCADE.h + 1;
  pool(ctx, cx, (s.y0 + s.y1) / 2, 16, 10, PAL.nec, 0.2 * g, 3);
  pool(ctx, cx, y0 + 4, 12, 4, PAL.neo, 0.22 * g, 3);
  pool(ctx, cx, yBase + 3, 16, 5, PAL.nec, 0.14 * g, 3);
  rect(ctx, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, PAL.ngd, g);
  arcadeGame(ctx, s, t, g);
  rect(ctx, Math.round(cx) - 6, y0 + 3, 12, 2, PAL.ne2, g);
}

// ---------------------------------------------------------------- server rack

export const RACK = { w: 16, h: 34 } as const;

/** Where the rack's LED column is, per unit — shared by the body and the glow pass. */
function rackLeds(cx: number, yBase: number, t: number): { x: number; y: number; c: string; on: boolean }[] {
  const x0 = Math.round(cx) - 8;
  const y0 = Math.round(yBase) - RACK.h + 1;
  const out: { x: number; y: number; c: string; on: boolean }[] = [];
  for (let u = 0; u < 6; u++) {
    const uy = y0 + 3 + u * 5;
    for (let k = 0; k < 3; k++) {
      const period = 180 + Math.floor(hash(u, k + 9) * 520);
      const on = hash(u * 7 + k, Math.floor(t / period)) > 0.35;
      const c = k === 0 ? PAL.ok : k === 1 ? PAL.nec : u === 4 ? PAL.wrn : PAL.ok;
      out.push({ x: x0 + 10 + k * 2, y: uy + 1, c, on });
    }
  }
  return out;
}

/** A 42U rack, six servers racked, three status LEDs each blinking at their own rhythm. */
export function drawServerRack(ctx: CanvasRenderingContext2D, cx: number, yBase: number, t: number): void {
  const x0 = Math.round(cx) - 8;
  const y0 = Math.round(yBase) - RACK.h + 1;
  contact(ctx, cx, yBase, RACK.w);
  body(ctx, x0, y0, RACK.w, RACK.h - 1, PAL.blk, PAL.bl2, PAL.out);
  for (let u = 0; u < 6; u++) {
    const uy = y0 + 3 + u * 5;
    rect(ctx, x0 + 2, uy, 12, 4, PAL.bl2);
    rect(ctx, x0 + 2, uy, 12, 1, PAL.me2, 0.6);
    rect(ctx, x0 + 2, uy + 3, 12, 1, PAL.out);
    // Drive bays / vents.
    for (let v = 0; v < 3; v++) rect(ctx, x0 + 3 + v * 2, uy + 1, 1, 2, PAL.out, 0.7);
  }
  for (const l of rackLeds(cx, yBase, t)) rect(ctx, l.x, l.y, 1, 1, l.on ? l.c : PAL.out);
  // Feet.
  rect(ctx, x0 + 1, y0 + RACK.h - 1, 2, 1, PAL.out);
  rect(ctx, x0 + RACK.w - 3, y0 + RACK.h - 1, 2, 1, PAL.out);
}

/** LEDs re-lit after the grade, so a dark server room still twinkles. */
export function drawServerRackGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yBase: number,
  t: number,
  strength: number,
): void {
  const s = clamp01(strength);
  if (s <= 0.01) return;
  for (const l of rackLeds(cx, yBase, t)) if (l.on) rect(ctx, l.x, l.y, 1, 1, l.c, s);
  pool(ctx, cx + 3, yBase - 17, 6, 14, PAL.nec, 0.1 * s, 2);
}

// ---------------------------------------------------------------- bookshelf

export const BOOKSHELF = { w: 24, h: 30 } as const;

const SPINES = [PAL.pot, PAL.sc2, PAL.lf2, PAL.po2, PAL.gry, PAL.wdl, PAL.npu, PAL.acc, PAL.pap] as const;

/** A tall open bookshelf: three shelves of spines of hashed width, height and colour. */
export function drawBookshelf(ctx: CanvasRenderingContext2D, cx: number, yBase: number): void {
  const x0 = Math.round(cx) - 12;
  const y0 = Math.round(yBase) - BOOKSHELF.h + 1;
  contact(ctx, cx, yBase, BOOKSHELF.w);
  body(ctx, x0, y0, BOOKSHELF.w, BOOKSHELF.h - 1, PAL.wdd, PAL.wdl, PAL.fl4);
  for (let s = 0; s < 3; s++) {
    const sy = y0 + 2 + s * 9; // top of the shelf's cavity
    rect(ctx, x0 + 2, sy, 20, 7, PAL.fl4);
    rect(ctx, x0 + 2, sy, 20, 1, PAL.out, 0.5);
    let x = x0 + 2;
    let k = 0;
    while (x < x0 + 21) {
      const bw = 2 + Math.floor(hash(s, k) * 2);
      const bh = 4 + Math.floor(hash(s + 5, k) * 3);
      if (x + bw > x0 + 22) break;
      if (hash(s + 11, k) < 0.12) {
        x += bw; // a gap on the shelf
      } else {
        const c = SPINES[Math.floor(hash(s + 17, k) * SPINES.length)];
        rect(ctx, x, sy + 7 - bh, bw, bh, c);
        rect(ctx, x, sy + 7 - bh, 1, bh, PAL.wht, 0.18);
        rect(ctx, x + bw - 1, sy + 7 - bh, 1, bh, PAL.out, 0.35);
        x += bw;
      }
      k++;
    }
    rect(ctx, x0 + 1, sy + 7, 22, 2, PAL.wdf); // the shelf board
    rect(ctx, x0 + 1, sy + 7, 22, 1, PAL.wdl);
  }
}

// ---------------------------------------------------------------- vending machine

export const VENDING = { w: 20, h: 34 } as const;

function vendingGlass(cx: number, yBase: number): Box {
  const x0 = Math.round(cx) - 10;
  const y0 = Math.round(yBase) - VENDING.h + 1;
  return { x0: x0 + 2, y0: y0 + 3, x1: x0 + 13, y1: y0 + 24 };
}

const CANS = [PAL.err, PAL.ok, PAL.wrn, PAL.sc3, PAL.pap, PAL.neo] as const;

/** A drinks machine: lit glass front with four rows of cans, keypad, delivery flap. */
export function drawVending(ctx: CanvasRenderingContext2D, cx: number, yBase: number): void {
  const x0 = Math.round(cx) - 10;
  const y0 = Math.round(yBase) - VENDING.h + 1;
  contact(ctx, cx, yBase, VENDING.w);
  body(ctx, x0, y0, VENDING.w, VENDING.h - 1, PAL.sc2, PAL.sc3, PAL.scr);
  const g = vendingGlass(cx, yBase);
  rect(ctx, g.x0 - 1, g.y0 - 1, g.x1 - g.x0 + 2, g.y1 - g.y0 + 2, PAL.out);
  rect(ctx, g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0, PAL.day, 0.9);
  for (let r = 0; r < 4; r++) {
    const ry = g.y0 + 1 + r * 5;
    const c = CANS[(r * 2 + 1) % CANS.length];
    const c2 = CANS[(r * 2 + 2) % CANS.length];
    for (let k = 0; k < 5; k++) {
      rect(ctx, g.x0 + 1 + k * 2, ry, 1, 3, k % 2 === 0 ? c : c2);
    }
    rect(ctx, g.x0, ry + 3, g.x1 - g.x0, 1, PAL.me2); // the spiral shelf
  }
  rect(ctx, g.x0, g.y0, 1, g.y1 - g.y0, PAL.wht, 0.5); // glass edge catching the light
  // Keypad column.
  rect(ctx, x0 + 14, y0 + 4, 4, 5, PAL.ngd);
  rect(ctx, x0 + 15, y0 + 5, 2, 1, PAL.ok);
  for (let i = 0; i < 3; i++) rect(ctx, x0 + 14, y0 + 11 + i * 2, 4, 1, PAL.me3);
  rect(ctx, x0 + 15, y0 + 18, 2, 3, PAL.out); // coin slot
  // Delivery flap.
  rect(ctx, x0 + 2, y0 + 26, 16, 4, PAL.out);
  rect(ctx, x0 + 3, y0 + 27, 14, 2, PAL.blk);
  // Brand stripe across the top.
  rect(ctx, x0 + 1, y0 + 1, VENDING.w - 2, 1, PAL.wht, 0.6);
}

/** The glass front's own light, re-lit after the grade. */
export function drawVendingGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yBase: number,
  strength: number,
): void {
  const s = clamp01(strength);
  if (s <= 0.01) return;
  const g = vendingGlass(cx, yBase);
  rect(ctx, g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0, PAL.day, 0.25 * s);
  pool(ctx, cx - 2, yBase + 3, 16, 5, PAL.sc3, 0.16 * s, 3);
}

// ---------------------------------------------------------------- lounge rug

/** A rectangular woven rug, top-left anchored — the lounge's floor zone. */
export function drawLoungeRug(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  rect(ctx, x + 1, y + h, w - 1, 1, PAL.shd, 0.25);
  rect(ctx, x, y, w, h, PAL.po2);
  rect(ctx, x + 1, y + 1, w - 2, h - 2, PAL.pa2);
  rect(ctx, x + 3, y + 3, w - 6, h - 6, PAL.pot);
  for (let yy = y + 6; yy < y + h - 5; yy += 5) rect(ctx, x + 5, yy, w - 10, 1, PAL.pa2, 0.8);
  rect(ctx, x + 3, y + 3, w - 6, 1, PAL.po2);
  // Fringe on the short ends.
  for (let yy = y + 1; yy < y + h - 1; yy += 2) {
    rect(ctx, x - 1, yy, 1, 1, PAL.pa2);
    rect(ctx, x + w, yy, 1, 1, PAL.pa2);
  }
}

// ---------------------------------------------------------------- the city

/**
 * The skyline behind a window pane, from the window's own centre so each window shows a different
 * stretch of the same city. By day a hazy blue silhouette; by night dark blocks with a few warm
 * lit windows; `neon` paints the synthwave city over both — a purple-to-pink sky and towers lit in
 * magenta and cyan. `alphaScale` lets the post-grade pass repaint only the neon layer.
 */
export function drawSkyline(
  ctx: CanvasRenderingContext2D,
  pane: Box,
  worldX: number,
  night: number,
  neon: number,
  t: number,
  neonOnly = false,
): void {
  const n = clamp01(night);
  const ne = clamp01(neon);
  const ph = pane.y1 - pane.y0;

  if (ne > 0.01) {
    // Sky bands, hard stepped: deep purple overhead, hot pink at the horizon.
    const bands = [PAL.npu, PAL.npu, '#5a1e70', '#7a2476', PAL.npk];
    const bh = Math.ceil(ph / bands.length);
    for (let i = 0; i < bands.length; i++) {
      clipped(ctx, pane, pane.x0, pane.y0 + i * bh, pane.x1 - pane.x0, bh, bands[i], ne);
    }
    // A few stars stay, in cyan.
    for (let i = 0; i < 4; i++) {
      const sx = pane.x0 + Math.floor(hash(worldX + i, 71) * (pane.x1 - pane.x0));
      const sy = pane.y0 + Math.floor(hash(worldX + i, 73) * 6);
      const tw = (Math.floor(t / 540) + i) % 4 === 0 ? 0.3 : 1;
      clipped(ctx, pane, sx, sy, 1, 1, PAL.nc2, ne * tw);
    }
  }

  // Buildings, laid out along the world x so neighbouring windows are one continuous city.
  const x0 = pane.x0 - 8;
  let x = x0;
  let k = Math.floor(worldX);
  while (x < pane.x1) {
    const bw = 3 + Math.floor(hash(k, 3) * 4);
    const bh = 4 + Math.floor(hash(k, 5) * Math.min(12, ph - 3));
    const by = pane.y1 - bh;
    if (!neonOnly) {
      clipped(ctx, pane, x, by, bw, bh, PAL.me3, 0.55 * (1 - n));
      clipped(ctx, pane, x, by, 1, bh, PAL.wht, 0.2 * (1 - n));
      clipped(ctx, pane, x, by, bw, bh, PAL.blk, n);
      for (let wy = by + 1; wy < pane.y1 - 1; wy += 2) {
        for (let wx = x + 1; wx < x + bw - 1; wx += 2) {
          if (hash(wx * 13 + wy, 29) < 0.3) clipped(ctx, pane, wx, wy, 1, 1, PAL.lmp, 0.85 * n);
        }
      }
    }
    if (ne > 0.01) {
      clipped(ctx, pane, x, by, bw, bh, PAL.ngd, ne);
      clipped(ctx, pane, x, by, bw, 1, hash(k, 7) < 0.5 ? PAL.neo : PAL.nec, 0.8 * ne);
      for (let wy = by + 2; wy < pane.y1 - 1; wy += 2) {
        for (let wx = x + 1; wx < x + bw - 1; wx += 2) {
          const h = hash(wx * 13 + wy, 31);
          if (h < 0.38) clipped(ctx, pane, wx, wy, 1, 1, h < 0.19 ? PAL.neo : PAL.nec, ne);
        }
      }
    }
    x += bw + (hash(k, 11) < 0.3 ? 1 : 0);
    k++;
  }
}

// ---------------------------------------------------------------- strip lighting and grade

/**
 * The after-hours grade and the neon strip along the skirting. Post-grade: a purple wash over the
 * whole buffer (on top of the night's cool one), then a magenta tube along the skirting and a cyan
 * cove line under the ceiling, each spilling a few stepped rows of light.
 */
export function neonGrade(ctx: CanvasRenderingContext2D, neon: number, wallH: number, skirtH: number): void {
  const n = clamp01(neon);
  if (n <= 0.01) return;
  rect(ctx, 0, 0, PIX.w, PIX.h, PAL.npu, 0.3 * n);
  rect(ctx, 0, 0, PIX.w, PIX.h, PAL.ngd, 0.12 * n);
  rect(ctx, 0, 0, PIX.w, PIX.h, PAL.neo, 0.03 * n);

  // Skirting tube.
  const sy = wallH - skirtH;
  rect(ctx, 0, sy - 3, PIX.w, 1, PAL.neo, 0.07 * n);
  rect(ctx, 0, sy - 2, PIX.w, 1, PAL.neo, 0.14 * n);
  rect(ctx, 0, sy - 1, PIX.w, 1, PAL.neo, 0.3 * n);
  rect(ctx, 0, sy, PIX.w, 1, PAL.ne2, n);
  rect(ctx, 0, sy + 1, PIX.w, 1, PAL.neo, 0.75 * n);
  for (const [dy, a] of [
    [0, 0.26],
    [1, 0.16],
    [2, 0.1],
    [3, 0.05],
  ] as const) {
    rect(ctx, 0, wallH + dy, PIX.w, 1, PAL.neo, a * n);
  }
  // Ceiling cove.
  rect(ctx, 0, 2, PIX.w, 1, PAL.nec, 0.8 * n);
  rect(ctx, 0, 3, PIX.w, 1, PAL.nec, 0.22 * n);
  rect(ctx, 0, 4, PIX.w, 1, PAL.nec, 0.08 * n);
}

// ---------------------------------------------------------------- the roundtable's centrepiece

/**
 * A hologram over the roundtable — a projector puck and a slowly turning ring of light above it.
 * Always faintly on (the table is the room's hero), fully lit after hours. `cx`/`cy` is the table
 * top's centre.
 */
export function drawHolo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  strength: number,
): void {
  const s = clamp01(strength);
  const x = Math.round(cx);
  const y = Math.round(cy);
  // Puck.
  rect(ctx, x - 3, y, 7, 2, PAL.out);
  rect(ctx, x - 2, y, 5, 1, PAL.me3);
  rect(ctx, x - 1, y, 3, 1, PAL.nc2, 0.4 + 0.6 * s);
  if (s <= 0.01) return;
  // Beam.
  rect(ctx, x - 3, y - 10, 7, 10, PAL.nec, 0.1 * s);
  rect(ctx, x - 1, y - 10, 3, 10, PAL.nec, 0.16 * s);
  // A turning ring: eight points on an ellipse, lit by phase.
  const phase = t / 900;
  for (let i = 0; i < 12; i++) {
    const a = phase + (i / 12) * Math.PI * 2;
    const px = x + Math.round(Math.cos(a) * 8);
    const py = y - 13 + Math.round(Math.sin(a) * 3);
    const front = Math.sin(a) > 0;
    rect(ctx, px, py, 1, 1, front ? PAL.nc2 : PAL.nec, (front ? 0.95 : 0.5) * s);
  }
  // The core: a little globe.
  rect(ctx, x - 1, y - 16, 3, 7, PAL.nec, 0.6 * s);
  rect(ctx, x - 3, y - 15, 7, 5, PAL.nec, 0.6 * s);
  rect(ctx, x - 2, y - 13, 5, 1, PAL.nc2, 0.7 * s); // equator
  rect(ctx, x, y - 16, 1, 7, PAL.nc2, 0.5 * s); // meridian
  rect(ctx, x - 1, y - 15, 1, 1, PAL.wht, s);
}

// ---------------------------------------------------------------- preview

export const PREVIEW: PreviewItem[] = [
  { name: 'sign', w: SIGN.w + 4, h: SIGN.h + 4, draw: (c) => drawNeonSign(c, (SIGN.w + 4) / 2, SIGN.h + 2), bg: PAL.wal },
  {
    name: 'sign lit',
    w: SIGN.w + 4,
    h: SIGN.h + 4,
    draw: (c, t) => {
      drawNeonSign(c, (SIGN.w + 4) / 2, SIGN.h + 2);
      drawNeonSignGlow(c, (SIGN.w + 4) / 2, SIGN.h + 2, 1, t);
    },
    bg: PAL.ngd,
  },
  { name: 'arcade', w: 24, h: 38, draw: (c, t) => drawArcade(c, 12, 36, t), frames: 4, frameMs: 300 },
  { name: 'rack', w: 22, h: 38, draw: (c, t) => drawServerRack(c, 11, 36, t), frames: 4, frameMs: 300 },
  { name: 'books', w: 28, h: 34, draw: (c) => drawBookshelf(c, 14, 32) },
  { name: 'vending', w: 26, h: 38, draw: (c) => drawVending(c, 13, 36) },
];
