import { el } from '@open-northland/client-shell/overlay';
import type { SecondByte } from '../document/picture.js';
import { bandOf, shadeOf } from '../index-palette.js';

/** What the pointer is over, counted from the anchor. */
export interface HoverPixel {
  readonly x: number;
  readonly y: number;
  /** The topmost drawn pixel there. */
  readonly pixel?: {
    readonly layer: string;
    readonly index: number;
    readonly second?: { readonly value: number; readonly meaning: SecondByte; readonly appearsAt: number };
  };
}

export interface StatusState {
  readonly raw: boolean;
  readonly playing: boolean;
  /** Playback speed, 1 the animation gallery's. */
  readonly speed: number;
  readonly zoom: number;
  /** The painted frame's size and offset from the anchor. */
  readonly box: string;
  /** A modifier-held wheel change shows and returns on release. */
  readonly previewing: boolean;
}

/** The hover readout and status line; the returned functions update them. */
export function mountReadout(parent: HTMLElement): {
  readonly hover: (at: HoverPixel | null) => void;
  readonly status: (state: StatusState) => void;
} {
  const hoverLine = el('div', 'white-space:pre-wrap');
  const statusLine = el('div', 'opacity:0.75;white-space:pre-wrap');
  hoverLine.dataset.part = 'hover';
  statusLine.dataset.part = 'status';
  parent.append(hoverLine, statusLine);
  return {
    hover: (at) => {
      hoverLine.textContent = describePixel(at);
    },
    status: ({ raw, playing, speed, zoom, box, previewing }) => {
      const pace = speed === 1 ? '' : ` at ${speed}x`;
      const keep = previewing ? '\npreview: click or Enter keeps it' : '';
      const text = `${raw ? 'index' : 'colour'} view · ${playing ? 'playing' : 'editing'}${pace} · ${zoom}x zoom\n${box}${keep}`;
      if (statusLine.textContent !== text) statusLine.textContent = text;
    },
  };
}

export function describePixel(at: HoverPixel | null): string {
  if (at === null) return '—';
  const { x, y, pixel } = at;
  if (pixel === undefined) return `(${x}, ${y}) nothing drawn`;
  const { layer, index, second } = pixel;
  const byte =
    second === undefined
      ? ''
      : second.meaning === 'alpha'
        ? ` alpha ${second.value}`
        : ` time ${second.value}, appears at ${second.appearsAt}%`;
  return `(${x}, ${y}) ${layer}: band ${bandOf(index)} shade ${shadeOf(index)} index ${index}${byte}`;
}
