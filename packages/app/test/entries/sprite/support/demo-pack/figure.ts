import { BOB_TYPE_1BIT } from '@open-northland/formats/bmd/index';
import type { Picture } from '../../../../../src/entries/sprite/document/picture.js';
import { type Cell, picture } from '../clip.js';
import { DEMO_BAND } from './colours.js';
import { FramePainter } from './frame-painter.js';

/**
 * The demo mannequin, drawn by code: a body and two heads in the layout of the game's human figures. Walk bobs 0..31 are 8 facings of 4 frames, facing
 * order the `CR_Hum_Body` blocks' (`0 SW, 1 W, 2 NW, 3 NE, 4 E, 5 SE, 6 S, 7 N`); wave bobs 32..37 are
 * one facing of 6 frames. A head bob shares its body bob's id.
 */

const WALK_DIRS = 8;
const WALK_FRAMES = 4;
const WAVE_FRAMES = 6;
const WAVE_START = WALK_DIRS * WALK_FRAMES;

/** One layer of the figure by its clips. */
export function demoClips(pictures: readonly Picture[]): Record<'walk' | 'wave', readonly Picture[]> {
  return { walk: pictures.slice(0, WAVE_START), wave: pictures.slice(WAVE_START) };
}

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
const EYE_SHADE = 1;
const WALK_BOUNCE: readonly number[] = [0, 1, 0, 1];
const ARM_SWING: readonly number[] = [0, 1, 0, -1];
const LEG_SWING: readonly number[] = [0, 3, 0, -3];
const WAVE_RAISE: readonly number[] = [0, 3, 6, 9, 6, 3];

interface Pose {
  readonly dir: number;
  /** Walk frame, 0..3; a wave frame's raise when `wave` is set. */
  readonly step: number;
  readonly wave: boolean;
}

const POSES: readonly Pose[] = Array.from({ length: WAVE_START + WAVE_FRAMES }, (_, bob) => poseOf(bob));

function poseOf(bob: number): Pose {
  if (bob >= WAVE_START) return { dir: 6, step: bob - WAVE_START, wave: true };
  return { dir: Math.floor(bob / WALK_FRAMES), step: bob % WALK_FRAMES, wave: false };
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
      p.box(cx - 1 + s, legTop, cx + 1 + s, bootTop - 1, DEMO_BAND.trousers);
      p.box(cx - 1 + s + side, bootTop, cx + 1 + s + side, bottom, DEMO_BAND.boots);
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

/** The demo body's pictures by bob id. */
export function demoBody(): Picture[] {
  return POSES.map((pose) => pictureOf(paintBody(pose)));
}

/** The pictures of one head by bob id. */
export function demoHead(head: DemoHead): Picture[] {
  return POSES.map((pose) => pictureOf(paintHead(pose, head, paintBody(pose))));
}

/** The body's flattened silhouette on the ground beside its feet. */
export function demoBodyShadow(): Picture[] {
  return demoBody().map((body) => {
    const height = Math.ceil(body.height / 3);
    const cells: Cell[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < body.width; x++) {
        cells.push(body.drawn[y * 3 * body.width + x] === 0 ? null : [255, 0]);
      }
    }
    return picture(BOB_TYPE_1BIT, body.x + 6, -height, body.width, cells);
  });
}

function pictureOf({ painter, offsetX, offsetY }: PaintedFrame): Picture {
  return painter.picture(offsetX, offsetY);
}
