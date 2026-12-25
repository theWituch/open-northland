// Screen rectangles of the captures.

/** The smallest rectangle holding every one of `rects`, grown by `pad` px. */
export function union(rects, pad = 0) {
  const x0 = Math.min(...rects.map((r) => r.x)) - pad;
  const y0 = Math.min(...rects.map((r) => r.y)) - pad;
  const x1 = Math.max(...rects.map((r) => r.x + r.width)) + pad;
  const y1 = Math.max(...rects.map((r) => r.y + r.height)) + pad;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** `rect` in the coordinates of a capture of `within`. */
export function relative(rect, within) {
  return {
    x: rect.x - Math.floor(within.x),
    y: rect.y - Math.floor(within.y),
    width: rect.width,
    height: rect.height,
  };
}
