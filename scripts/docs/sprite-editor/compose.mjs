// Puts captures together for the guides: highlight frames, numbered markers and captioned rows.
import sharp from 'sharp';

const HIGHLIGHT = '#ffb02e';
const BACKGROUND = '#14100c';
const CAPTION = '#e8dcc8';
const CAPTION_PX = 14;
const CAPTION_ROW = 26;
const GAP = 16;
const HIGHLIGHT_PAD = 3;
const MARKER_RADIUS = 13;

const escapeXml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function sizeOf(png) {
  const { width, height } = await sharp(png).metadata();
  return { width, height };
}

/**
 * `png` with a frame around each of `rects` (in its own pixels); a rect with `label` also gets a
 * numbered marker at its top-left corner.
 */
export async function highlight(png, rects) {
  const { width, height } = await sizeOf(png);
  const shapes = rects.map((r) => {
    const x = Math.round(r.x - HIGHLIGHT_PAD);
    const y = Math.round(r.y - HIGHLIGHT_PAD);
    const frame = `<rect x="${x}" y="${y}" width="${Math.round(r.width + 2 * HIGHLIGHT_PAD)}" height="${Math.round(r.height + 2 * HIGHLIGHT_PAD)}" rx="4" fill="none" stroke="${HIGHLIGHT}" stroke-width="3"/>`;
    if (r.label === undefined) return frame;
    // Left of the frame's top corner, off the section title the frame holds.
    const cx = Math.max(MARKER_RADIUS, x - MARKER_RADIUS - 2);
    const cy = Math.max(MARKER_RADIUS, y + MARKER_RADIUS);
    return `${frame}<circle cx="${cx}" cy="${cy}" r="${MARKER_RADIUS}" fill="${HIGHLIGHT}"/><text x="${cx}" y="${cy + 5}" font-family="sans-serif" font-size="15" font-weight="700" text-anchor="middle" fill="#000">${escapeXml(String(r.label))}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes.join('')}</svg>`;
  return sharp(png)
    .composite([{ input: Buffer.from(svg) }])
    .png()
    .toBuffer();
}

/** `items` ({ png, caption }) side by side on the panel's background, each caption under its image. */
export async function row(items) {
  const sizes = await Promise.all(items.map((item) => sizeOf(item.png)));
  const captioned = items.some((item) => item.caption !== undefined);
  const width = sizes.reduce((sum, s) => sum + s.width, 0) + GAP * (items.length + 1);
  const imageHeight = Math.max(...sizes.map((s) => s.height));
  const height = imageHeight + GAP * 2 + (captioned ? CAPTION_ROW : 0);
  let x = GAP;
  const layers = [];
  const texts = [];
  items.forEach((item, i) => {
    const size = sizes[i];
    layers.push({ input: item.png, left: x, top: GAP });
    if (item.caption !== undefined) {
      texts.push(
        `<text x="${x + size.width / 2}" y="${GAP + imageHeight + CAPTION_ROW - 6}" font-family="monospace" font-size="${CAPTION_PX}" text-anchor="middle" fill="${CAPTION}">${escapeXml(item.caption)}</text>`,
      );
    }
    x += size.width + GAP;
  });
  if (texts.length > 0) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${texts.join('')}</svg>`;
    layers.push({ input: Buffer.from(svg), left: 0, top: 0 });
  }
  return sharp({ create: { width, height, channels: 3, background: BACKGROUND } })
    .composite(layers)
    .png()
    .toBuffer();
}

/** `pngs` one under another, left-aligned, on the panel's background. */
export async function stack(pngs) {
  const sizes = await Promise.all(pngs.map(sizeOf));
  const width = Math.max(...sizes.map((s) => s.width)) + GAP * 2;
  const height = sizes.reduce((sum, s) => sum + s.height, 0) + GAP * (pngs.length + 1);
  let y = GAP;
  const layers = pngs.map((png, i) => {
    const layer = { input: png, left: GAP, top: y };
    y += sizes[i].height + GAP;
    return layer;
  });
  return sharp({ create: { width, height, channels: 3, background: BACKGROUND } })
    .composite(layers)
    .png()
    .toBuffer();
}

/** `png` scaled to `width` px, keeping its aspect. */
export function scaled(png, width) {
  return sharp(png).resize({ width, kernel: 'lanczos3' }).png().toBuffer();
}

/** `png` at half size, each output pixel the mean of a 2x2 block: a 12x texel stays a sharp 6x square,
 *  and the canvas's one-pixel texel grid fades instead of dropping out in stripes. */
export async function half(png) {
  const { width } = await sizeOf(png);
  return sharp(png)
    .resize({ width: Math.round(width / 2), kernel: 'linear' })
    .png()
    .toBuffer();
}

/** The committed form: lossless WebP, so pixel art keeps every texel. */
export function webp(png) {
  return sharp(png).webp({ lossless: true, effort: 6 }).toBuffer();
}
