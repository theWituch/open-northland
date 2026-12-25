import { el } from '@open-northland/client-shell/overlay';

const CELL_PX = 64;
const LABEL_PX = 12;
const PAD_PX = 3;
const MAX_ENLARGED = 2;
const CELL_COLOUR = '#4b5147';
const SELECTED_COLOUR = '#ffd24a';
const CHANGED_COLOUR = '#ffd24a';
const LABEL_COLOUR = '#e8dcc8';

export interface SheetCell {
  readonly label: string;
  /** The frame's picture at its own size, or null for an empty slot. */
  readonly picture: HTMLCanvasElement | null;
  readonly changed: boolean;
}

export interface FrameSheet {
  /** Show `count` frames, `cell` giving one when it comes into view. */
  show(count: number, selected: number, cell: (at: number) => SheetCell): void;
  /** Redraw the cells in view: their pictures changed. */
  refresh(): void;
  /** Spread the frames over the canvas, or fold them back; picking one folds them too. */
  toggleGrid(): void;
}

/**
 * The frames beside the shown one, as a strip under the canvas or a grid over it. One canvas draws the
 * cells in view, so a library of thousands costs no more than a small one.
 */
export function mountFrameSheet(
  parent: HTMLElement,
  place: { readonly left: number; readonly right: number },
  onSelect: (at: number) => void,
): FrameSheet {
  const box = el('div', '');
  box.dataset.part = 'frame-sheet';
  const spacer = el('div', 'position:relative');
  const canvas = el('canvas', 'position:sticky;left:0;top:0;display:block;cursor:pointer');
  spacer.append(canvas);
  box.append(spacer);
  parent.append(box);

  let grid = false;
  let count = 0;
  let selected = 0;
  let cellAt: ((at: number) => SheetCell) | null = null;
  let queued = false;

  const columns = (): number =>
    grid ? Math.max(1, Math.floor(box.clientWidth / CELL_PX)) : Math.max(1, count);

  const layOut = (): void => {
    const edge = `position:fixed;left:${place.left}px;right:${place.right}px;bottom:12px;box-sizing:border-box;background:rgba(20,16,12,0.98);border:1px solid #5a4a36;border-radius:8px;z-index:40;`;
    box.style.cssText = grid
      ? `${edge}top:12px;overflow-x:hidden;overflow-y:auto`
      : `${edge}height:${CELL_PX + 18}px;overflow-x:auto;overflow-y:hidden`;
    spacer.style.width = grid ? '100%' : `${count * CELL_PX}px`;
    spacer.style.height = `${grid ? Math.ceil(count / columns()) * CELL_PX : CELL_PX}px`;
    canvas.style.width = `${box.clientWidth}px`;
    canvas.style.height = `${grid ? box.clientHeight : CELL_PX}px`;
  };

  const draw = (): void => {
    queued = false;
    const context = canvas.getContext('2d');
    if (context === null || cellAt === null) return;
    const width = box.clientWidth;
    const height = grid ? box.clientHeight : CELL_PX;
    const ratio = window.devicePixelRatio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const across = columns();
    const firstRow = Math.floor(box.scrollTop / CELL_PX);
    const lastRow = Math.floor((box.scrollTop + height) / CELL_PX);
    const firstColumn = Math.floor(box.scrollLeft / CELL_PX);
    const lastColumn = Math.min(across - 1, Math.floor((box.scrollLeft + width) / CELL_PX));
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        const at = row * across + column;
        if (at >= count) return;
        drawCell(
          context,
          column * CELL_PX - box.scrollLeft,
          row * CELL_PX - box.scrollTop,
          cellAt(at),
          at === selected,
        );
      }
    }
  };

  const refresh = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };

  const reveal = (): void => {
    const across = columns();
    const left = (selected % across) * CELL_PX;
    const top = Math.floor(selected / across) * CELL_PX;
    if (left < box.scrollLeft || left + CELL_PX > box.scrollLeft + box.clientWidth)
      box.scrollLeft = left - (box.clientWidth - CELL_PX) / 2;
    if (top < box.scrollTop || top + CELL_PX > box.scrollTop + box.clientHeight)
      box.scrollTop = top - (box.clientHeight - CELL_PX) / 2;
  };

  const relay = (): void => {
    layOut();
    reveal();
    refresh();
  };

  function toggleGrid(): void {
    grid = !grid;
    relay();
  }

  box.addEventListener('scroll', refresh);
  box.addEventListener(
    'wheel',
    (event) => {
      if (grid || event.deltaY === 0) return;
      event.preventDefault();
      box.scrollLeft += event.deltaY;
    },
    { passive: false },
  );
  canvas.addEventListener('click', (event) => {
    const column = Math.floor((event.offsetX + box.scrollLeft) / CELL_PX);
    const at = Math.floor((event.offsetY + box.scrollTop) / CELL_PX) * columns() + column;
    if (column < columns() && at < count) {
      if (grid) toggleGrid();
      onSelect(at);
    }
  });
  window.addEventListener('resize', relay);
  layOut();
  return {
    show: (nextCount, nextSelected, cell) => {
      const moved = nextCount !== count || nextSelected !== selected;
      count = nextCount;
      selected = nextSelected;
      cellAt = cell;
      if (moved) relay();
      else refresh();
    },
    refresh,
    toggleGrid,
  };
}

function drawCell(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  { label, picture, changed }: SheetCell,
  selected: boolean,
): void {
  const side = CELL_PX - PAD_PX * 2;
  context.fillStyle = CELL_COLOUR;
  context.fillRect(x + PAD_PX, y + PAD_PX, side, side);
  if (picture !== null && picture.width > 0 && picture.height > 0) {
    const room = side - LABEL_PX;
    const fit = Math.min(side / picture.width, room / picture.height);
    // Whole steps keep small pictures sharp.
    const scale = fit < 1 ? fit : Math.min(MAX_ENLARGED, Math.floor(fit));
    context.imageSmoothingEnabled = scale < 1;
    const width = picture.width * scale;
    const height = picture.height * scale;
    context.drawImage(
      picture,
      x + PAD_PX + (side - width) / 2,
      y + PAD_PX + (room - height) / 2,
      width,
      height,
    );
  }
  context.fillStyle = LABEL_COLOUR;
  context.font = '10px ui-monospace,monospace';
  context.textAlign = 'center';
  context.fillText(label, x + CELL_PX / 2, y + CELL_PX - PAD_PX - 3);
  if (changed) {
    context.fillStyle = CHANGED_COLOUR;
    context.fillRect(x + PAD_PX + 2, y + PAD_PX + 2, 6, 6);
  }
  if (selected) {
    context.strokeStyle = SELECTED_COLOUR;
    context.lineWidth = 2;
    context.strokeRect(x + PAD_PX, y + PAD_PX, side, side);
  }
}
