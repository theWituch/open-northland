import type { HoverPixel } from '../panel/readout.js';
import { actionOf, type EditorAction, HELD_KEYS, type HeldView, heldOf } from '../shortcuts.js';
import { SpaceGesture } from '../space-gesture.js';
import { type PreviewChannel, WheelPreview } from '../wheel-preview.js';
import { WheelSteps } from '../wheel-steps.js';

const LEFT_BUTTON = 0;
const MIDDLE_BUTTON = 1;
/** `PointerEvent.buttons` bits of the left and middle buttons. */
const LEFT_BUTTONS_BIT = 1;
const MIDDLE_BUTTONS_BIT = 4;

/** What the pointer and the keys drive. Positions are CSS pixels of the canvas. */
export interface InputTarget {
  /** Start painting, picking or moving; true when the drag goes on. */
  press(x: number, y: number, keys: { alt: boolean; shift: boolean; ctrl: boolean }): boolean;
  drag(x: number, y: number): void;
  /** The drag ended, or something interrupts it. */
  release(): void;
  readonly dragging: boolean;
  hover(x: number, y: number): HoverPixel;
  showHover(at: HoverPixel | null): void;
  pan(dx: number, dy: number): void;
  zoom(steps: number, x: number, y: number): void;
  run(action: EditorAction): void;
  setHeld(view: HeldView, on: boolean): void;
  toggleRaw(): void;
  /** Play while the key is down. */
  setPlaying(on: boolean): void;
  previewed(channel: PreviewChannel): number;
  restore(channel: PreviewChannel, value: number): void;
  previewing(active: boolean): void;
}

/** Bind the pointer, the wheel and the keyboard. The returned function runs once a display frame. */
export function bindInput(canvas: HTMLCanvasElement, target: InputTarget): (nowMs: number) => void {
  let pan: { x: number; y: number } | null = null;
  const preview = new WheelPreview();
  const gesture = new SpaceGesture();
  const held = new Set<HeldView>();

  const endPreview = (key: string | null): void => {
    for (const { channel, origin } of preview.release(key)) target.restore(channel, origin);
    target.previewing(preview.active);
  };
  const keepPreview = (): boolean => {
    const kept = preview.keep();
    target.previewing(false);
    return kept;
  };
  const release = (): void => {
    pan = null;
    if (target.dragging) target.release();
  };
  const setHeld = (view: HeldView, on: boolean): void => {
    if (on) held.add(view);
    else held.delete(view);
    target.setHeld(view, on);
  };
  const applySpace = (effect: ReturnType<SpaceGesture['keyUp']>): void => {
    if (effect === 'toggle-view') target.toggleRaw();
    else if (effect !== null) target.setPlaying(effect === 'play-start');
  };

  canvas.addEventListener('mousedown', (event) => {
    // Stops the browser's autoscroll.
    if (event.button === MIDDLE_BUTTON) event.preventDefault();
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (event.button === MIDDLE_BUTTON) {
      pan = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    // A click during a wheel preview keeps it and paints nothing.
    if (event.button !== LEFT_BUTTON || keepPreview()) return;
    const keys = { alt: event.altKey, shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey };
    if (target.press(event.clientX, event.clientY, keys)) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    // A button released outside the window sends no pointerup here.
    const gone = pan === null ? LEFT_BUTTONS_BIT : MIDDLE_BUTTONS_BIT;
    if ((pan !== null || target.dragging) && (event.buttons & gone) === 0) release();
    // A modifier released outside the window sends no keyup here.
    if (!event.shiftKey) endPreview('Shift');
    if (!event.ctrlKey && !event.metaKey) endPreview('Control');
    if (pan !== null) {
      target.pan(event.clientX - pan.x, event.clientY - pan.y);
      pan = { x: event.clientX, y: event.clientY };
    }
    if (target.dragging) target.drag(event.clientX, event.clientY);
    target.showHover(target.hover(event.clientX, event.clientY));
  });
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('pointerleave', () => target.showHover(null));

  // Wheel: zoom; Shift previews the frame, Ctrl the player colour, until the modifier's release.
  const zoomWheel = new WheelSteps();
  const frameWheel = new WheelSteps();
  const playerWheel = new WheelSteps();
  const previewStep = (channel: PreviewChannel, step: number): void => {
    if (step === 0) return;
    preview.begin(channel, target.previewed(channel));
    target.run({ kind: channel, step });
    target.previewing(true);
  };
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        previewStep('player', playerWheel.take(event, event.timeStamp));
      } else if (event.shiftKey) {
        previewStep('frame', frameWheel.take(event, event.timeStamp, true));
      } else {
        const step = zoomWheel.take(event, event.timeStamp);
        if (step !== 0) target.zoom(-step, event.clientX, event.clientY);
      }
    },
    { passive: false },
  );

  window.addEventListener('keydown', (event) => {
    // A dialog asks something first.
    if (document.querySelector('dialog[open]') !== null) return;
    const action = actionOf(event);
    if (isTextField(event.target) && action?.kind !== 'save') return;
    if (event.code === 'Space') {
      // Keeps a focused button or select from activating.
      event.preventDefault();
      if (target.dragging) target.release();
      gesture.keyDown(performance.now(), event.repeat);
      return;
    }
    if ((event.code === 'Enter' || event.code === 'NumpadEnter') && keepPreview()) {
      event.preventDefault();
      return;
    }
    const view = heldOf(event);
    if (view !== null) {
      event.preventDefault();
      if (!held.has(view)) setHeld(view, true);
      return;
    }
    if (action === null) return;
    // Also keeps Enter from activating a focused button and Ctrl+S from saving the page.
    event.preventDefault();
    target.run(action);
  });
  // A release always lands, even in a text field focused while the key was down.
  window.addEventListener('keyup', (event) => {
    for (const view of held) if (HELD_KEYS[view] === event.code) setHeld(view, false);
    endPreview(event.key);
    if (event.code !== 'Space') return;
    if (!isTextField(event.target)) event.preventDefault();
    applySpace(gesture.keyUp(performance.now()));
  });
  window.addEventListener('blur', () => {
    release();
    for (const view of held) setHeld(view, false);
    endPreview(null);
    applySpace(gesture.blur(performance.now()));
  });
  return (nowMs) => applySpace(gesture.tick(nowMs));
}

function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement)
    return !['button', 'checkbox', 'radio', 'range', 'submit'].includes(target.type);
  return target instanceof HTMLElement && target.isContentEditable;
}
