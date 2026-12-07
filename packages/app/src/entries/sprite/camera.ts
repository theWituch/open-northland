/** The editor's magnification: whole screen px per native px, so every texel draws as an even square. */
export const ZOOM_LEVELS: readonly number[] = [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64];

/** Where the feet anchor sits on screen and how many screen px a native px takes. */
export interface EditorCamera {
  readonly zoom: number;
  readonly x: number;
  readonly y: number;
}

/** The frame fills at most this share of the view's height when the editor opens. */
const FIT_SHARE = 0.75;

/**
 * The camera that centres `bounds` (native px from the feet anchor) in a `width x height` view at the
 * largest zoom level that fits it.
 */
export function fitCamera(
  bounds: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  width: number,
  height: number,
): EditorCamera {
  const fits = (z: number): boolean =>
    bounds.width * z <= width * FIT_SHARE && bounds.height * z <= height * FIT_SHARE;
  const zoom = [...ZOOM_LEVELS].reverse().find(fits) ?? ZOOM_LEVELS[0] ?? 1;
  return {
    zoom,
    x: Math.round(width / 2 - (bounds.x + bounds.width / 2) * zoom),
    y: Math.round(height / 2 - (bounds.y + bounds.height / 2) * zoom),
  };
}

/** One zoom level in or out (`steps` of ±1), keeping the native point under `(sx, sy)` in place. */
export function zoomAt(camera: EditorCamera, steps: number, sx: number, sy: number): EditorCamera {
  const at = ZOOM_LEVELS.indexOf(camera.zoom);
  const next = ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, Math.max(0, Math.max(at, 0) + steps))];
  if (next === undefined || next === camera.zoom) return camera;
  const ratio = next / camera.zoom;
  return {
    zoom: next,
    x: Math.round(sx - (sx - camera.x) * ratio),
    y: Math.round(sy - (sy - camera.y) * ratio),
  };
}

/** The native texel under screen point `(sx, sy)`, relative to the feet anchor. */
export function texelAt(
  camera: EditorCamera,
  sx: number,
  sy: number,
): { readonly x: number; readonly y: number } {
  return { x: Math.floor((sx - camera.x) / camera.zoom), y: Math.floor((sy - camera.y) / camera.zoom) };
}
