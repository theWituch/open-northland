import { el } from '@open-northland/client-shell/overlay';
import { bandOf, shadeOf } from '../index-palette.js';
import type { EditLayer } from './toolbar.js';

/** What the pointer is over: a texel of a layer, or empty canvas at a native position. */
export interface HoverTexel {
  readonly x: number;
  readonly y: number;
  readonly layer: EditLayer | null;
  readonly index: number;
  readonly coverage: number;
}

export interface StatusState {
  readonly mode: 'colour' | 'index';
  readonly playing: boolean;
  readonly zoom: number;
}

/** The hover readout and status line; the returned functions update them. */
export function mountReadout(parent: HTMLElement): {
  readonly hover: (texel: HoverTexel | null) => void;
  readonly status: (state: StatusState) => void;
} {
  const hoverLine = el('div', 'margin-top:8px;white-space:pre-wrap');
  const statusLine = el('div', 'opacity:0.75');
  parent.append(hoverLine, statusLine);
  let shownStatus = '';
  return {
    hover: (texel) => {
      hoverLine.textContent = describeTexel(texel);
    },
    status: ({ mode, playing, zoom }) => {
      const text = `${mode} view · ${playing ? 'playing' : 'editing'} · ${zoom}x`;
      if (text === shownStatus) return;
      shownStatus = text;
      statusLine.textContent = text;
    },
  };
}

export function describeTexel(texel: HoverTexel | null): string {
  if (texel === null) return '—';
  const at = `(${texel.x}, ${texel.y})`;
  if (texel.layer === null || texel.coverage === 0) return `${at} transparent`;
  const { index } = texel;
  return `${at} ${texel.layer} band ${bandOf(index)} shade ${shadeOf(index)} index ${index} coverage ${texel.coverage}`;
}
