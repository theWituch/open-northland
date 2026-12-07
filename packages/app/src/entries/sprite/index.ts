import { el, mountMessage, PANEL_STYLE } from '@open-northland/client-shell/overlay';
import { PLAYER_COLOR_COUNT } from '@open-northland/content/catalog/roster';
import { loadIr } from '@open-northland/content/ir/load';
import { PLAYER_COLOR_NAMES } from '@open-northland/data';
import { diag } from '@open-northland/platform/log';
import {
  createWindowPixiApp,
  type EditorViewMode,
  frameBounds,
  registerEditablePageUploader,
  SpriteEditorView,
} from '@open-northland/render';
import { type EditorCamera, fitCamera, texelAt, zoomAt } from './camera.js';
import { EditSession } from './edit-session.js';
import { deleteFrameEdit, saveFrameEdit } from './edit-store.js';
import type { EditableLayer } from './editable-layer.js';
import { type BandShade, pick, type ToolId } from './frame/tools.js';
import { composeFrame, type EditorLayers, layerOf, layerTexel, shownBobs, topTexel } from './frame-lookup.js';
import { indexViewPalette, SHADES } from './index-palette.js';
import { composePaletteSetup, defaultPaletteSetup, type PaletteSetup } from './palette-setup.js';
import { section } from './panel/controls.js';
import { mountPaletteControls } from './panel/palette-controls.js';
import { type HoverTexel, mountReadout } from './panel/readout.js';
import { mountSelectors } from './panel/selectors.js';
import { type EditLayer, mountToolbar } from './panel/toolbar.js';
import {
  clampSelection,
  clipBobs,
  parseSelection,
  type SpriteSelection,
  stripLength,
  writeSelection,
} from './selection.js';
import { actionOf, type EditorAction, HELD_KEYS, type HeldView, heldOf, SHORTCUT_HELP } from './shortcuts.js';
import { type EditorSource, parseSourceKind } from './source/editor-source.js';
import { servedEditorSource } from './source/served.js';
import { syntheticEditorSource } from './source/synthetic/index.js';
import { SpaceGesture } from './space-gesture.js';
import { differingIndices, highlightIndices } from './team-highlight.js';
import { WheelPreview } from './wheel-preview.js';
import { WheelSteps } from './wheel-steps.js';

/**
 * The `?sprite` entry: a developer editor that paints a human bob frame by palette band and shade in
 * the game's own palettes. Edits stay in this browser (IndexedDB); nothing the game reads is written.
 */

/** Playback holds each frame as long as the `?anim` gallery does: 8 frames of a 60 Hz display. */
const PLAY_FRAME_MS = (8 * 1000) / 60;
/** Playback speeds the speed keys step through; 1 is the gallery's. */
const PLAY_SPEEDS: readonly number[] = [0.25, 0.5, 1, 2, 4];
const NORMAL_SPEED_AT = PLAY_SPEEDS.indexOf(1);
const PANEL_WIDTH_PX = 340;
const MIDDLE_BUTTON = 1;
/** `PointerEvent.buttons` bits of the left and middle buttons. */
const LEFT_BUTTONS_BIT = 1;
const MIDDLE_BUTTONS_BIT = 4;

export async function renderSpriteEditor(canvas: HTMLCanvasElement, params: URLSearchParams): Promise<void> {
  const { source, notice } = await openSource(params);
  const urlSelection = parseSelection(params, source.defaults);
  const tribe = source.tribes.find((t) => t.id === urlSelection.tribe) ?? source.tribes[0];
  const looks = tribe === undefined ? [] : source.looksOf(tribe.id);
  // A look keyed by any of its jobs opens; an unknown one falls to the tribe's first look.
  const look = looks.find((l) => l.jobs.includes(urlSelection.look)) ?? looks[0];
  if (tribe === undefined || look === undefined) {
    mountMessage('Sprite editor', 'No look to edit.');
    return;
  }
  // Held as consts so the panel's functions see them narrowed.
  const paletteBook = source.book;
  const lookPalette = look.palette;
  const requested = { ...urlSelection, tribe: tribe.id, look: look.job };
  const bodyStem = source.stemOf(look.bodyBmd);
  const headStems = look.headBmds.map((h) => source.stemOf(h));
  const headStem = headStems[Math.min(requested.head, Math.max(0, headStems.length - 1))];
  const [body, head] = await Promise.all([
    source.loadLayer(bodyStem),
    headStem === undefined ? Promise.resolve(null) : source.loadLayer(headStem),
  ]);
  if (body === null) {
    mountMessage(
      'Sprite editor',
      `The indexed atlas ${bodyStem} is not served. Run \`npm run build:content\`.`,
    );
    return;
  }
  const clips = source.clipsOf(look, body, head);
  if (clips.length === 0) {
    mountMessage('Sprite editor', `No [bobseq] table covers ${look.bodyBmd}.`);
    return;
  }
  let selection = clampSelection(requested, headStems.length, clips);
  /** The URL names what shows, the demo figure included, so a reload or a shared link returns to it. */
  const writeUrl = (search: URLSearchParams, shown: SpriteSelection): void => {
    writeSelection(search, shown);
    if (source.kind === 'synthetic') search.set('source', 'synthetic');
  };
  const openedSearch = new URLSearchParams(window.location.search);
  writeUrl(openedSearch, selection);
  window.history.replaceState(null, '', `?${openedSearch.toString()}`);

  registerEditablePageUploader();
  const app = await createWindowPixiApp(canvas);
  const view = new SpriteEditorView(app, 2);
  const indexPalette = indexViewPalette();
  let setup = defaultPaletteSetup(look.palette, look.female);
  let composed = composePaletteSetup(paletteBook, look.palette, setup);

  let writes = Promise.resolve();
  const layers: EditableLayer[] = head === null ? [body] : [body, head];
  const session = new EditSession(layers, (stem, bob, bytes) => {
    const buffer = layers.find((l) => l.stem === stem)?.buffer(bob);
    writes = writes
      .then(() =>
        bytes === null || buffer === null || buffer === undefined
          ? deleteFrameEdit(stem, bob)
          : saveFrameEdit({ stem, bob, width: buffer.width, height: buffer.height, bytes }),
      )
      .catch((err: unknown) => diag.warn('sprite-editor', `could not keep the edit of ${stem} #${bob}`, err));
  });

  let mode: EditorViewMode = 'colour';
  let tool: ToolId = 'pencil';
  let brush: BandShade = { band: 10, shade: 8 };
  /** The brush X swaps in. */
  let alternate: BandShade = { band: 0, shade: 8 };
  let target: EditLayer = 'body';
  let onion = false;
  let unedited = false;
  let playStartMs = 0;
  let looping = false;
  let speedAt = NORMAL_SPEED_AT;
  const gesture = new SpaceGesture();
  const held = new Set<HeldView>();
  const playing = (): boolean => gesture.playing || looping;
  /** Painting stops while the served frame shows. */
  const showsServed = (): boolean => unedited || held.has('served');

  const editorLayers: EditorLayers = { body, head };
  const bobsAt = (offset = 0) => shownBobs(clips, selection, offset);
  const composeAt = (offset: number) => composeFrame(editorLayers, bobsAt(offset), showsServed());

  const fittedCamera = (): EditorCamera =>
    fitCamera(
      frameBounds(composeAt(0)) ?? { x: -16, y: -48, width: 32, height: 48 },
      app.screen.width - PANEL_WIDTH_PX,
      app.screen.height,
    );
  let camera = fittedCamera();

  // Panel.
  const panel = el(
    'div',
    `${PANEL_STYLE};width:${PANEL_WIDTH_PX - 20}px;max-height:calc(100vh - 24px);overflow-y:auto`,
  );
  panel.append(el('div', 'font-weight:700;font-size:15px', 'Sprite editor'));
  if (notice !== null) panel.append(el('div', 'margin-top:4px;opacity:0.75;white-space:pre-wrap', notice));
  const selectorBox = el('div', '');
  const showSelection = mountSelectors(
    selectorBox,
    {
      tribes: source.tribes.map((t) => ({ value: String(t.id), label: `${t.id} ${t.label}` })),
      looks: looks.map((l) => ({ value: String(l.job), label: l.label })),
      heads: look.headBmds.map((h, i) => ({ value: String(i), label: h })),
      clips,
    },
    selection,
    {
      onReload: (next) => {
        const search = new URLSearchParams(window.location.search);
        writeUrl(search, next);
        session.endStroke();
        // The queued edits land before the page goes.
        void writes.then(() => {
          window.location.search = search.toString();
        });
      },
      onSelect: (next) => select(next),
    },
  );
  const paletteBox = el('div', '');
  const showPalette = mountPaletteControls(
    paletteBox,
    {
      bases: source.bases,
      players: PLAYER_COLOR_NAMES,
      random: look.palette.random,
      armorTiers: source.armorTiers,
    },
    setup,
    (next) => changeSetup(next, false),
  );
  const randomChoices: readonly (string | null)[] = [null, ...look.palette.random];
  const toolBox = el('div', '');
  const showToolbar = mountToolbar(toolBox, {
    onTool: (t) => {
      tool = t;
      refreshPanel();
    },
    onBrush: (b) => {
      brush = b;
      refreshPanel();
    },
    onTarget: (t) => {
      if (layerOf(editorLayers, t) !== null) target = t;
      refreshPanel();
    },
    onUndo: () => edit(() => session.undo()),
    onRedo: () => edit(() => session.redo()),
    onOnion: () => {
      onion = !onion;
      refreshPanel();
    },
    onUnedited: toggleUnedited,
    onResetFrame: () =>
      edit(() => {
        const bobs = bobsAt();
        if (bobs === null) return;
        session.resetFrames([
          { layer: body, bob: bobs.body },
          ...(head === null ? [] : [{ layer: head, bob: bobs.head }]),
        ]);
      }),
    onResetAll: resetAll,
  });
  const readoutBox = el('div', '');
  readoutBox.dataset.part = 'readout';
  const help = el('div', 'margin-top:8px;opacity:0.6;white-space:pre-wrap;font-size:11px', SHORTCUT_HELP);
  help.dataset.part = 'help';
  const readout = mountReadout(readoutBox);
  panel.append(
    section('Frame', selectorBox),
    section('Palette', paletteBox),
    section('Tools', toolBox),
    readoutBox,
    help,
  );
  document.body.append(panel);

  function refreshPanel(): void {
    showToolbar({
      tool,
      brush,
      target,
      onion,
      unedited,
      canUndo: session.history.canUndo,
      canRedo: session.history.canRedo,
      swatches: mode === 'index' ? indexPalette : target === 'body' ? composed.body : composed.head,
    });
  }

  /** `show` also updates the selectors, for a change made by key or wheel. */
  function changeSetup(next: PaletteSetup, show: boolean): void {
    setup = next;
    if (show) showPalette(setup);
    composed = composePaletteSetup(paletteBook, lookPalette, setup);
    applyPalettes();
    refreshPanel();
  }

  /** While C is held, every palette entry no player colour changes draws dim grey. */
  function applyPalettes(): void {
    if (!held.has('team')) {
      view.setPalettes(composed.body, composed.head, indexPalette);
      return;
    }
    const players = Array.from({ length: PLAYER_COLOR_COUNT }, (_, player) =>
      composePaletteSetup(paletteBook, lookPalette, { ...setup, player }),
    );
    const body = differingIndices(players.map((p) => p.body));
    const head = differingIndices(players.map((p) => p.head));
    const either = body.map((b, i) => b | (head[i] ?? 0));
    view.setPalettes(
      highlightIndices(composed.body, body),
      highlightIndices(composed.head, head),
      highlightIndices(indexPalette, either),
    );
  }

  function select(next: SpriteSelection): void {
    edit(() => session.endStroke());
    selection = clampSelection(next, headStems.length, clips);
    showSelection(selection);
    const search = new URLSearchParams(window.location.search);
    writeUrl(search, selection);
    window.history.replaceState(null, '', `?${search.toString()}`);
  }

  function edit(change: () => void): void {
    change();
    refreshPanel();
  }

  function toggleUnedited(): void {
    edit(() => session.endStroke());
    unedited = !unedited;
    refreshPanel();
  }

  /** Discard every kept edit of the loaded atlases. */
  function resetAll(): void {
    session.endStroke();
    session.resetFrames(
      layers.flatMap((layer) => [...layer.atlas.frames.keys()].map((bob) => ({ layer, bob }))),
    );
    session.history.clear();
    refreshPanel();
  }

  // Pointer: paint with the left button, pan with the middle one.
  let pan: { x: number; y: number } | null = null;
  const topAt = (sx: number, sy: number) =>
    topTexel(editorLayers, bobsAt(playing() ? playStep() : 0), texelAt(camera, sx, sy), showsServed());
  const hoverAt = (sx: number, sy: number): HoverTexel => {
    const at = texelAt(camera, sx, sy);
    const top = topAt(sx, sy);
    return top === null
      ? { ...at, layer: null, index: 0, coverage: 0 }
      : {
          ...at,
          layer: top.which,
          index: top.buffer.index(top.x, top.y),
          coverage: top.buffer.coverage(top.x, top.y),
        };
  };
  const targetAt = (sx: number, sy: number) =>
    layerTexel(editorLayers, target, bobsAt(), texelAt(camera, sx, sy));

  canvas.addEventListener('mousedown', (event) => {
    if (event.button === MIDDLE_BUTTON) event.preventDefault();
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button === MIDDLE_BUTTON) {
      pan = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    // A click during a wheel preview keeps it and paints nothing.
    if (preview.keep()) {
      refreshPanel();
      return;
    }
    if (playing() || showsServed()) return;
    if (event.altKey || tool === 'eyedropper') {
      const top = topAt(event.clientX, event.clientY);
      const picked = top === null ? null : pick(top.buffer, top.x, top.y);
      if (top !== null && picked !== null) {
        brush = picked;
        target = top.which;
      }
      refreshPanel();
      return;
    }
    const texel = targetAt(event.clientX, event.clientY);
    if (texel === null) return;
    const { layer, bob, x, y } = texel;
    if (tool === 'recolour' && event.shiftKey) {
      const from = pick(texel.buffer, x, y);
      const clip = clips[selection.clip];
      // Ctrl widens the frame's band to every frame and facing of the clip, still one undo step.
      const bobs =
        (event.ctrlKey || event.metaKey) && clip !== undefined ? clipBobs(clip)[texel.which] : [bob];
      if (from !== null) edit(() => session.recolourBand(layer, bobs, from.band, brush.band));
      return;
    }
    if (session.beginStroke(layer, bob, x, y, tool, brush)) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    // A button released outside the window sends no pointerup here.
    if (
      (pan !== null && (event.buttons & MIDDLE_BUTTONS_BIT) === 0) ||
      (session.stroking && (event.buttons & LEFT_BUTTONS_BIT) === 0)
    )
      release();
    // A modifier released outside the window sends no keyup here.
    if (!event.shiftKey) endPreview('Shift');
    if (!event.ctrlKey && !event.metaKey) endPreview('Control');
    if (pan !== null) {
      camera = { ...camera, x: camera.x + event.clientX - pan.x, y: camera.y + event.clientY - pan.y };
      pan = { x: event.clientX, y: event.clientY };
    }
    readout.hover(hoverAt(event.clientX, event.clientY));
    if (session.stroking) {
      const texel = targetAt(event.clientX, event.clientY);
      if (texel !== null) session.strokeTo(texel.x, texel.y, tool, brush);
    }
  });
  const release = (): void => {
    pan = null;
    if (session.stroking) edit(() => session.endStroke());
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);
  window.addEventListener('blur', release);
  canvas.addEventListener('pointerleave', () => readout.hover(null));
  // Wheel: zoom; Shift previews the frame, Ctrl the player colour, until the modifier's release.
  const preview = new WheelPreview();
  const zoomWheel = new WheelSteps();
  const frameWheel = new WheelSteps();
  const playerWheel = new WheelSteps();
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const step = playerWheel.take(event, event.timeStamp);
        if (step === 0) return;
        preview.begin('player', setup.player);
        run({ kind: 'player', step });
      } else if (event.shiftKey) {
        const step = frameWheel.take(event, event.timeStamp, true);
        if (step === 0) return;
        preview.begin('frame', selection.frame);
        run({ kind: 'frame', step });
      } else {
        const step = zoomWheel.take(event, event.timeStamp);
        if (step !== 0) camera = zoomAt(camera, -step, event.clientX, event.clientY);
      }
    },
    { passive: false },
  );

  // Keyboard: the Space gesture, the held views and the shortcut table.
  window.addEventListener('keydown', (event) => {
    if (isTextField(event.target)) return;
    if (event.code === 'Space') {
      // Keeps a focused button or select from activating.
      event.preventDefault();
      edit(() => session.endStroke());
      gesture.keyDown(performance.now(), event.repeat);
      return;
    }
    if ((event.code === 'Enter' || event.code === 'NumpadEnter') && preview.keep()) {
      event.preventDefault();
      refreshPanel();
      return;
    }
    const view = heldOf(event);
    if (view !== null) {
      event.preventDefault();
      if (!held.has(view)) setHeld(view, true);
      return;
    }
    const action = actionOf(event);
    if (action === null) return;
    // Also keeps Enter from activating a focused button and Ctrl+S from saving the page.
    event.preventDefault();
    run(action);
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
    for (const view of held) setHeld(view, false);
    endPreview(null);
    applySpace(gesture.blur(performance.now()));
  });

  /** Return what the wheel previewed under the released modifier (null: every one). */
  function endPreview(key: string | null): void {
    for (const { channel, origin } of preview.release(key)) {
      if (channel === 'frame') select({ ...selection, frame: origin });
      else changeSetup({ ...setup, player: origin }, true);
    }
  }

  function setHeld(view: HeldView, on: boolean): void {
    if (on) held.add(view);
    else held.delete(view);
    if (view === 'team') applyPalettes();
    else edit(() => session.endStroke());
  }

  function run(action: EditorAction): void {
    const clip = clips[selection.clip];
    switch (action.kind) {
      case 'frame':
        if (clip === undefined) return;
        select({ ...selection, frame: wrap(selection.frame + action.step, stripLength(clip)) });
        return;
      case 'frame-edge':
        if (clip === undefined) return;
        select({ ...selection, frame: action.to === 'first' ? 0 : stripLength(clip) - 1 });
        return;
      case 'facing':
        if (clip === undefined) return;
        select({ ...selection, dir: wrap(selection.dir + action.step, clip.dirs) });
        return;
      case 'player':
        changeSetup({ ...setup, player: wrap(setup.player + action.step, PLAYER_COLOR_COUNT) }, true);
        return;
      case 'player-set':
        if (action.player < PLAYER_COLOR_COUNT) changeSetup({ ...setup, player: action.player }, true);
        return;
      case 'random': {
        const at = randomChoices.indexOf(setup.random);
        const random = randomChoices[wrap(at + action.step, randomChoices.length)] ?? null;
        changeSetup({ ...setup, random }, true);
        return;
      }
      case 'shade':
        brush = { ...brush, shade: Math.min(SHADES - 1, Math.max(0, brush.shade + action.step)) };
        refreshPanel();
        return;
      case 'swap-brush':
        [brush, alternate] = [alternate, brush];
        refreshPanel();
        return;
      case 'target':
        if (head !== null) target = target === 'body' ? 'head' : 'body';
        refreshPanel();
        return;
      case 'fit':
        camera = fittedCamera();
        return;
      case 'loop':
        looping = !looping;
        if (looping) {
          edit(() => session.endStroke());
          playStartMs = performance.now();
        }
        return;
      case 'speed': {
        // The shown step stays put when the speed changes mid-play.
        const step = playStep();
        speedAt = Math.min(PLAY_SPEEDS.length - 1, Math.max(0, speedAt + action.step));
        playStartMs = performance.now() - step * playFrameMs();
        return;
      }
      case 'onion':
        onion = !onion;
        refreshPanel();
        return;
      case 'unedited':
        toggleUnedited();
        return;
      case 'tool':
        tool = action.tool;
        refreshPanel();
        return;
      case 'undo':
        edit(() => session.undo());
        return;
      case 'redo':
        edit(() => session.redo());
        return;
      case 'keep':
        // Edits are kept as they land; Ctrl+S only stops the browser's page save.
        return;
    }
  }

  function applySpace(effect: ReturnType<SpaceGesture['keyUp']>): void {
    if (effect === 'toggle-view') {
      mode = mode === 'colour' ? 'index' : 'colour';
      refreshPanel();
    } else if (effect === 'play-start' && !looping) {
      playStartMs = performance.now();
    }
  }

  function playFrameMs(): number {
    return PLAY_FRAME_MS / (PLAY_SPEEDS[speedAt] ?? 1);
  }

  function playStep(): number {
    return Math.floor((performance.now() - playStartMs) / playFrameMs());
  }

  applyPalettes();
  refreshPanel();
  const frame = (): void => {
    applySpace(gesture.tick(performance.now()));
    for (const { stem, rect } of session.takeWritten()) {
      layers.find((l) => l.stem === stem)?.working.markWritten(rect.x, rect.y, rect.width, rect.height);
    }
    const isPlaying = playing();
    const step = isPlaying ? playStep() : 0;
    view.setMode(mode);
    view.setCamera(camera.zoom, camera.x, camera.y);
    view.show(composeAt(step), onion && !isPlaying ? [composeAt(-1), composeAt(1)] : []);
    view.render();
    readout.status({
      mode,
      playing: isPlaying,
      speed: PLAY_SPEEDS[speedAt] ?? 1,
      zoom: camera.zoom,
      previewing: preview.active,
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // Read-only, for the documentation screenshots to find the drawn frame on screen.
  window.__spriteEditor = {
    camera: () => camera,
    frameBounds: () => {
      const bounds = frameBounds(composeAt(0));
      return bounds === null
        ? null
        : { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
    },
  };
}

declare global {
  interface Window {
    __spriteEditor?: {
      readonly camera: () => EditorCamera;
      /** The shown frame's native rectangle from the feet anchor. */
      readonly frameBounds: () => { x: number; y: number; width: number; height: number } | null;
    };
  }
}

/**
 * The source the URL names; the served content falls back to the demo figure, with a notice saying
 * why, when it carries no human looks.
 */
async function openSource(
  params: URLSearchParams,
): Promise<{ readonly source: EditorSource; readonly notice: string | null }> {
  if (parseSourceKind(params) === 'synthetic')
    return { source: syntheticEditorSource(), notice: 'demo figure (source=synthetic)' };
  const served = servedEditorSource(await loadIr());
  if (!('unavailable' in served)) return { source: served, notice: null };
  return {
    source: syntheticEditorSource(),
    notice: `${served.unavailable} Showing the demo figure; run \`npm run build:content\` and open ?sprite for the game's looks.`,
  };
}

function wrap(value: number, length: number): number {
  return ((value % length) + length) % length;
}

function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement)
    return !['button', 'checkbox', 'radio', 'range', 'submit'].includes(target.type);
  return target instanceof HTMLElement && target.isContentEditable;
}
