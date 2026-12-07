import type { BobAtlasFrame } from '@open-northland/data';
import type { GalleryClip } from '@open-northland/render';
import type { IndexedSheet } from '../../editable-layer.js';
import { FULL_COVERAGE, TEXEL_BYTES } from '../../frame/buffer.js';
import { paletteIndex, SHADES } from '../../index-palette.js';
import { DEMO_BAND } from './palettes.js';

/**
 * The demo mannequin, drawn by code: a body sheet and two head sheets in the layout the game's human
 * bobs use, so every editor function works on it. Walk bobs 0..31 are 8 facings of 4 frames, facing
 * order the `CR_Hum_Body` blocks' (`0 SW, 1 W, 2 NW, 3 NE, 4 E, 5 SE, 6 S, 7 N`); wave bobs 32..37 are
 * one facing of 6 frames. A head bob shares its body bob's id.
 */

const WALK_DIRS = 8;
const WALK_FRAMES = 4;
const WAVE_FRAMES = 6;
const WAVE_START = WALK_DIRS * WALK_FRAMES;
const BOB_COUNT = WAVE_START + WAVE_FRAMES;

export const DEMO_CLIPS: readonly GalleryClip[] = [
  { label: 'walk', start: 0, length: WAVE_START, dirs: WALK_DIRS },
  { label: 'wave', start: WAVE_START, length: WAVE_FRAMES, dirs: 1 },
];

export type DemoHead = 'short' | 'bearded';
export const DEMO_HEADS: readonly DemoHead[] = ['short', 'bearded'];

/** Screen x direction of each facing, and whether it shows the back. */
const FACING_X: readonly number[] = [-1, -1, -1, 1, 1, 1, 0, 0];
const FACING_BACK: readonly boolean[] = [false, false, true, true, false, false, false, true];
/** Half the torso's width at a facing: broad from the front or back, narrow from the side. */
const TORSO_HALF: readonly number[] = [4, 3, 4, 4, 3, 4, 5, 5];

const BODY_WIDTH = 24;
const BODY_HEIGHT = 34;
/** Rows above the shoulders a wave frame keeps for the raised arm. */
const WAVE_HEADROOM = 10;
const HEAD_SIZE = 16;
/** Rows of the head that overlap the body's shoulders. */
const NECK_OVERLAP = 2;
const PAGE_COLUMNS = 8;
/** An outline texel's coverage: the silhouette's anti-aliased edge. */
const EDGE_COVERAGE = 140;
const OUTLINE_SHADE = 3;
const EYE_SHADE = 1;
const WALK_BOUNCE: readonly number[] = [0, 1, 0, 1];
const ARM_SWING: readonly number[] = [0, 1, 0, -1];
const LEG_SWING: readonly number[] = [0, 2, 0, -2];
const WAVE_RAISE: readonly number[] = [0, 3, 6, 9, 6, 3];

interface Pose {
  readonly dir: number;
  /** Walk frame, 0..3; a wave frame's raise when `wave` is set. */
  readonly step: number;
  readonly wave: boolean;
}

function poseOf(bob: number): Pose {
  if (bob >= WAVE_START) return { dir: 6, step: bob - WAVE_START, wave: true };
  return { dir: Math.floor(bob / WALK_FRAMES), step: bob % WALK_FRAMES, wave: false };
}

/** One frame's texels, palette index and coverage, before it is packed onto a page. */
class FramePainter {
  readonly index: Uint8Array;
  readonly coverage: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.index = new Uint8Array(width * height);
    this.coverage = new Uint8Array(width * height);
  }

  set(x: number, y: number, band: number, shade: number, coverage = FULL_COVERAGE): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const at = y * this.width + x;
    this.index[at] = paletteIndex(band, Math.min(SHADES - 1, Math.max(0, Math.round(shade))));
    this.coverage[at] = coverage;
  }

  covered(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return (this.coverage[y * this.width + x] ?? 0) > 0;
  }

  /** A box lit from the upper left: brightest at its left top, darkest at its right bottom. */
  box(x0: number, y0: number, x1: number, y1: number, band: number): void {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) this.set(x, y, band, litShade(x0, y0, x1, y1, x, y));
    }
  }

  /** Every transparent texel touching the silhouette becomes its soft dark edge. */
  outline(): void {
    const edge: number[] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.covered(x, y)) continue;
        if (
          this.covered(x - 1, y) ||
          this.covered(x + 1, y) ||
          this.covered(x, y - 1) ||
          this.covered(x, y + 1)
        )
          edge.push(x, y);
      }
    }
    for (let i = 0; i < edge.length; i += 2)
      this.set(edge[i] ?? 0, edge[i + 1] ?? 0, DEMO_BAND.outline, OUTLINE_SHADE, EDGE_COVERAGE);
  }
}

function litShade(x0: number, y0: number, x1: number, y1: number, x: number, y: number): number {
  const u = x1 === x0 ? 0 : (x - x0) / (x1 - x0);
  const v = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
  return 13 - 6 * u - 3 * v;
}

/** A frame's texels and where it draws from the feet anchor. */
interface PaintedFrame {
  readonly painter: FramePainter;
  readonly offsetX: number;
  readonly offsetY: number;
}

function paintBody(pose: Pose): PaintedFrame {
  const top = pose.wave ? WAVE_HEADROOM : 0;
  const p = new FramePainter(BODY_WIDTH, BODY_HEIGHT + top);
  const cx = BODY_WIDTH / 2;
  const half = TORSO_HALF[pose.dir] ?? 4;
  const side = FACING_X[pose.dir] ?? 0;
  const walk = pose.wave ? 0 : pose.step;
  // Legs and boots.
  const legTop = top + 19;
  const bootTop = top + 30;
  const bottom = top + 32;
  if (side === 0 || half > 3) {
    const lift = [0, 2, 0, 0][walk] ?? 0;
    const otherLift = [0, 0, 0, 2][walk] ?? 0;
    p.box(cx - 4, legTop, cx - 1, bootTop - 1 - lift, DEMO_BAND.trousers);
    p.box(cx - 4, bootTop - lift, cx - 1, bottom - lift, DEMO_BAND.boots);
    p.box(cx, legTop, cx + 3, bootTop - 1 - otherLift, DEMO_BAND.trousers);
    p.box(cx, bootTop - otherLift, cx + 3, bottom - otherLift, DEMO_BAND.boots);
  } else {
    const swing = LEG_SWING[walk] ?? 0;
    for (const s of [-swing, swing]) {
      p.box(cx - 2 + s, legTop, cx + 1 + s, bootTop - 1, DEMO_BAND.trousers);
      p.box(cx - 2 + s + side, bootTop, cx + 1 + s + side, bottom, DEMO_BAND.boots);
    }
  }
  // Neck, torso and belt.
  p.box(cx - 1, top + 1, cx, top + 2, DEMO_BAND.skin);
  p.box(cx - half, top + 3, cx + half - 1, top + 16, DEMO_BAND.team);
  p.box(cx - half, top + 17, cx + half - 1, top + 18, DEMO_BAND.belt);
  // Arms: two beside the torso from the front or back, the near one over it from the side.
  const swing = ARM_SWING[walk] ?? 0;
  if (side === 0 || half > 3) {
    paintArm(p, cx - half - 2, top, swing, 0);
    const raise = pose.wave ? (WAVE_RAISE[pose.step] ?? 0) : 0;
    // A raised arm swings outward, so its hand clears the head drawn over the body.
    const reach = Math.floor(raise / 3);
    paintArm(p, cx + half + reach, top, -swing, raise);
    if (reach > 0) p.box(cx + half, top + 3, cx + half + reach, top + 5, DEMO_BAND.team);
  } else {
    paintArm(p, cx - 1 + swing * side, top, 0, 0);
  }
  p.outline();
  const bounce = WALK_BOUNCE[walk] ?? 0;
  return { painter: p, offsetX: -cx, offsetY: -(BODY_HEIGHT + top) - bounce };
}

/** A two-texel-wide arm from the shoulder at `top + 3`: sleeve, then the hand; `raise` lifts it. */
function paintArm(p: FramePainter, x: number, top: number, swing: number, raise: number): void {
  const shoulder = top + 3 + swing;
  if (raise >= 6) {
    const hand = shoulder - raise;
    p.box(x, hand, x + 1, hand + 2, DEMO_BAND.skin);
    p.box(x, hand + 3, x + 1, shoulder + 5, DEMO_BAND.team);
    return;
  }
  const end = shoulder + 11 - raise;
  p.box(x, shoulder, x + 1, end - 3, DEMO_BAND.team);
  p.box(x, end - 2, x + 1, end, DEMO_BAND.skin);
}

function paintHead(pose: Pose, head: DemoHead, body: PaintedFrame): PaintedFrame {
  const p = new FramePainter(HEAD_SIZE, HEAD_SIZE);
  const c = HEAD_SIZE / 2;
  const radius = 6;
  const side = FACING_X[pose.dir] ?? 0;
  const back = FACING_BACK[pose.dir] ?? false;
  for (let y = 0; y < HEAD_SIZE; y++) {
    for (let x = 0; x < HEAD_SIZE; x++) {
      const dx = x - c;
      const dy = y - c;
      if (dx * dx + dy * dy > radius * radius + 0.5) continue;
      const shade = 13 - 4 * ((dx + radius) / (2 * radius)) - 3 * ((dy + radius) / (2 * radius));
      // Hair: the crown, the whole back, and the back half seen from the side.
      const hair = back || y <= c - 3 || (side !== 0 && dx * side < -1 && y <= c + 2);
      const beard = head === 'bearded' && !back && y >= c + 2 && Math.abs(dx - side * 2) <= 3;
      p.set(x, y, hair || beard ? DEMO_BAND.hair : DEMO_BAND.skin, shade);
    }
  }
  if (!back) {
    // Seen from the side one eye shows, near the face's edge; diagonally both, turned aside.
    const profile = side !== 0 && (TORSO_HALF[pose.dir] ?? 4) <= 3;
    const eyes = profile ? [c + side * 3] : [c - 2 + side, c + 2 + side];
    for (const x of eyes) p.set(x, c, DEMO_BAND.outline, EYE_SHADE);
  }
  p.outline();
  const shoulders = body.offsetY + (pose.wave ? WAVE_HEADROOM : 0);
  return { painter: p, offsetX: -c, offsetY: shoulders - HEAD_SIZE + NECK_OVERLAP };
}

/** Pack `frames`, bob id order, one grid cell each, onto one indexed page. */
function packSheet(frames: readonly PaintedFrame[], cellWidth: number, cellHeight: number): IndexedSheet {
  const rows = Math.ceil(frames.length / PAGE_COLUMNS);
  const width = PAGE_COLUMNS * cellWidth;
  const height = rows * cellHeight;
  const bytes = new Uint8Array(width * height * TEXEL_BYTES);
  const placed: BobAtlasFrame[] = frames.map(({ painter, offsetX, offsetY }, bobId) => {
    const x = (bobId % PAGE_COLUMNS) * cellWidth;
    const y = Math.floor(bobId / PAGE_COLUMNS) * cellHeight;
    for (let fy = 0; fy < painter.height; fy++) {
      for (let fx = 0; fx < painter.width; fx++) {
        const from = fy * painter.width + fx;
        const to = ((y + fy) * width + x + fx) * TEXEL_BYTES;
        bytes[to] = painter.index[from] ?? 0;
        bytes[to + 1] = painter.coverage[from] ?? 0;
      }
    }
    return { bobId, rect: { x, y, width: painter.width, height: painter.height }, offsetX, offsetY };
  });
  return { width, height, frames: placed, bytes };
}

/** The demo body sheet and one sheet per {@link DEMO_HEADS} look. */
export function demoSheets(): {
  readonly body: IndexedSheet;
  readonly heads: Readonly<Record<DemoHead, IndexedSheet>>;
} {
  const poses = Array.from({ length: BOB_COUNT }, (_, bob) => poseOf(bob));
  const bodies = poses.map(paintBody);
  const headSheet = (head: DemoHead): IndexedSheet =>
    packSheet(
      poses.map((pose, bob) => {
        const body = bodies[bob];
        if (body === undefined) throw new Error(`demo figure: no body bob ${bob}`);
        return paintHead(pose, head, body);
      }),
      HEAD_SIZE,
      HEAD_SIZE,
    );
  return {
    body: packSheet(bodies, BODY_WIDTH, BODY_HEIGHT + WAVE_HEADROOM),
    heads: { short: headSheet('short'), bearded: headSheet('bearded') },
  };
}
