import type { EditorCamera } from '../camera.js';
import type { Box, Raster } from './raster.js';

const BACKDROP = '#4b5147';
const CHECKER = '#545b50';
const CHECKER_NATIVE_PX = 8;
const ANCHOR_COLOUR = '#ffd24a';
const ANCHOR_ARM_PX = 9;
const FRAME_BOX_COLOUR = 'rgba(255,255,255,0.35)';
const GRID_COLOUR = 'rgba(0,0,0,0.22)';
/** From this zoom on, lines part the native pixels. */
const GRID_FROM_ZOOM = 12;

export interface StageScene {
  readonly raster: Raster | null;
  /** The painted frame's box. */
  readonly frame: Box | null;
}

/** The editor's canvas: one raster magnified without smoothing over a checkered ground. */
export class StageView {
  private readonly context: CanvasRenderingContext2D;
  private readonly buffer = document.createElement('canvas');
  private uploaded: Raster | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('the browser gives no 2D canvas');
    this.context = context;
  }

  /** The view's size in CSS pixels, which the camera counts in. */
  get width(): number {
    return this.canvas.clientWidth;
  }

  get height(): number {
    return this.canvas.clientHeight;
  }

  draw(camera: EditorCamera, { raster, frame }: StageScene): void {
    const { context, canvas, width, height } = this;
    const ratio = window.devicePixelRatio;
    const deviceWidth = Math.round(width * ratio);
    const deviceHeight = Math.round(height * ratio);
    if (canvas.width !== deviceWidth || canvas.height !== deviceHeight) {
      canvas.width = deviceWidth;
      canvas.height = deviceHeight;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.ground(camera);
    context.imageSmoothingEnabled = false;
    const { zoom } = camera;
    if (raster !== null && raster.width > 0 && raster.height > 0) {
      this.upload(raster);
      context.drawImage(
        this.buffer,
        camera.x + raster.x * zoom,
        camera.y + raster.y * zoom,
        raster.width * zoom,
        raster.height * zoom,
      );
    }
    if (frame !== null && frame.width > 0) {
      if (zoom >= GRID_FROM_ZOOM) this.grid(camera, frame);
      context.strokeStyle = FRAME_BOX_COLOUR;
      context.lineWidth = 1;
      context.strokeRect(
        camera.x + frame.x * zoom - 0.5,
        camera.y + frame.y * zoom - 0.5,
        frame.width * zoom + 1,
        frame.height * zoom + 1,
      );
    }
    this.anchor(camera);
  }

  private upload(raster: Raster): void {
    if (this.uploaded === raster) return;
    this.uploaded = raster;
    putRaster(this.buffer, raster);
  }

  private ground(camera: EditorCamera): void {
    const { context, width, height } = this;
    context.fillStyle = BACKDROP;
    context.fillRect(0, 0, width, height);
    context.fillStyle = CHECKER;
    // Zoomed out the squares keep a size the eye can part.
    const side = CHECKER_NATIVE_PX * Math.max(2, camera.zoom);
    const column0 = Math.floor(-camera.x / side);
    const row0 = Math.floor(-camera.y / side);
    for (let row = row0; camera.y + row * side < height; row++) {
      for (let column = column0; camera.x + column * side < width; column++) {
        if ((row + column) % 2 === 0) {
          context.fillRect(camera.x + column * side, camera.y + row * side, side, side);
        }
      }
    }
  }

  private grid(camera: EditorCamera, frame: Box): void {
    const { context, width, height } = this;
    const { zoom } = camera;
    const left = Math.max(0, camera.x + frame.x * zoom);
    const right = Math.min(width, camera.x + (frame.x + frame.width) * zoom);
    const top = Math.max(0, camera.y + frame.y * zoom);
    const bottom = Math.min(height, camera.y + (frame.y + frame.height) * zoom);
    context.beginPath();
    for (let x = frame.x; x <= frame.x + frame.width; x++) {
      const at = camera.x + x * zoom + 0.5;
      if (at < 0 || at > width) continue;
      context.moveTo(at, top);
      context.lineTo(at, bottom);
    }
    for (let y = frame.y; y <= frame.y + frame.height; y++) {
      const at = camera.y + y * zoom + 0.5;
      if (at < 0 || at > height) continue;
      context.moveTo(left, at);
      context.lineTo(right, at);
    }
    context.strokeStyle = GRID_COLOUR;
    context.lineWidth = 1;
    context.stroke();
  }

  /** The point the game stands the picture on: the corner between the native pixels around (0, 0). */
  private anchor({ x, y }: EditorCamera): void {
    const { context } = this;
    context.beginPath();
    context.moveTo(x - ANCHOR_ARM_PX, y);
    context.lineTo(x + ANCHOR_ARM_PX, y);
    context.moveTo(x, y - ANCHOR_ARM_PX);
    context.lineTo(x, y + ANCHOR_ARM_PX);
    context.strokeStyle = ANCHOR_COLOUR;
    context.lineWidth = 1.5;
    context.stroke();
  }
}

/** Make `canvas` hold exactly the raster, pixel for pixel. */
export function putRaster(canvas: HTMLCanvasElement, { width, height, rgba }: Raster): void {
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')?.putImageData(new ImageData(rgba, width, height), 0, 0);
}
