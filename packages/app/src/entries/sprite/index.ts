import { el, mountMessage, PANEL_STYLE } from '@open-northland/client-shell/overlay';
import { VIKING_TRIBE } from '@open-northland/content/building-gfx/index';
import { JOB_CIVILIST } from '@open-northland/content/catalog/jobs';
import { INDEXED_CHARACTER_PALETTE } from '@open-northland/content/catalog/roster';
import { bodySequences } from '@open-northland/content/ir/joins';
import { loadIr } from '@open-northland/content/ir/load';
import { humanPaletteBook } from '@open-northland/content/sprite-sheet/human-palettes';
import { HumanPalettes, PLAYER_COLOR_NAMES } from '@open-northland/data';
import { diag } from '@open-northland/platform/log';
import {
  createWindowPixiApp,
  type EditorViewMode,
  frameBounds,
  registerEditablePageUploader,
  SpriteEditorView,
} from '@open-northland/render';
import { buildGalleryClips } from '../anim/cells.js';
import { characterStem } from '../anim/characters.js';
import { type EditorCamera, fitCamera, texelAt, zoomAt } from './camera.js';
import { EditSession } from './edit-session.js';
import { deleteFrameEdit, saveFrameEdit } from './edit-store.js';
import { type EditableLayer, loadEditableLayer } from './editable-layer.js';
import { type BandShade, pick, type ToolId } from './frame/tools.js';
import { composeFrame, type EditorLayers, layerOf, layerTexel, shownBobs, topTexel } from './frame-lookup.js';
import { indexViewPalette } from './index-palette.js';
import { editorTribes, tribeEditorLooks } from './looks.js';
import { composePaletteSetup, defaultPaletteSetup, type PaletteSetup } from './palette-setup.js';
import { section } from './panel/controls.js';
import { mountPaletteControls } from './panel/palette-controls.js';
import { type HoverTexel, mountReadout } from './panel/readout.js';
import { mountSelectors } from './panel/selectors.js';
import { type EditLayer, mountToolbar, TOOL_KEYS } from './panel/toolbar.js';
import {
  clampSelection,
  parseSelection,
  type SpriteSelection,
  stripLength,
  writeSelection,
} from './selection.js';
import { SpaceGesture } from './space-gesture.js';

/**
 * The `?sprite` entry: a developer editor that paints a human bob frame by palette band and shade in
 * the game's own palettes. Edits stay in this browser (IndexedDB); nothing the game reads is written.
 */

/** Playback holds each frame as long as the `?anim` gallery does: 8 frames of a 60 Hz display. */
const PLAY_FRAME_MS = (8 * 1000) / 60;
const PANEL_WIDTH_PX = 340;
const MIDDLE_BUTTON = 1;
/** `PointerEvent.buttons` bits of the left and middle buttons. */
const LEFT_BUTTONS_BIT = 1;
const MIDDLE_BUTTONS_BIT = 4;
const HELP = [
  'Space tap: colour / index view',
  'Space hold: play from this frame',
  'middle drag: pan · wheel: zoom',
  'Alt+click: pick · Shift+click recolour: whole band',
  '←/→ frame · ↑/↓ facing · Ctrl+Z/Y undo/redo',
].join('\n');

export async function renderSpriteEditor(canvas: HTMLCanvasElement, params: URLSearchParams): Promise<void> {
  const ir = await loadIr();
  const book = humanPaletteBook(ir);
  const lane = HumanPalettes.safeParse(ir?.humanPalettes);
  if (book === undefined || !lane.success) {
    mountMessage('Sprite editor', 'No human palette data is served. Run `npm run build:content`.');
    return;
  }
  const tribes = editorTribes(ir);
  const urlSelection = parseSelection(params, { tribe: VIKING_TRIBE, look: JOB_CIVILIST });
  const tribe = tribes.find((t) => t.id === urlSelection.tribe) ?? tribes[0];
  const looks = tribe === undefined ? [] : tribeEditorLooks(ir, tribe.id);
  // A look keyed by any of its jobs opens; an unknown one falls to the tribe's first look.
  const look = looks.find((l) => l.jobs.includes(urlSelection.look)) ?? looks[0];
  if (tribe === undefined || look === undefined) {
    mountMessage('Sprite editor', 'No human [jobbasegraphics] look is served. Run `npm run build:content`.');
    return;
  }
  const requested = { ...urlSelection, tribe: tribe.id, look: look.job };
  const bodyStem = characterStem(look.bodyBmd, INDEXED_CHARACTER_PALETTE);
  const headStems = look.headBmds.map((h) => characterStem(h, INDEXED_CHARACTER_PALETTE));
  const headStem = headStems[Math.min(requested.head, Math.max(0, headStems.length - 1))];
  const [body, head] = await Promise.all([
    loadEditableLayer(bodyStem),
    headStem === undefined ? Promise.resolve(null) : loadEditableLayer(headStem),
  ]);
  if (body === null) {
    mountMessage(
      'Sprite editor',
      `The indexed atlas ${bodyStem} is not served. Run \`npm run build:content\`.`,
    );
    return;
  }
  // The clips the game plays on this body: its own [bobseq] table or the one covering its frames.
  const clips = buildGalleryClips([...bodySequences(ir, look.bodyBmd, body.atlas).values()], head?.atlas);
  if (clips.length === 0) {
    mountMessage('Sprite editor', `No [bobseq] table covers ${look.bodyBmd}.`);
    return;
  }
  let selection = clampSelection(requested, headStems.length, clips);
  // The URL names what opened, so a reload or a shared link returns to it.
  const openedSearch = new URLSearchParams(window.location.search);
  writeSelection(openedSearch, selection);
  window.history.replaceState(null, '', `?${openedSearch.toString()}`);

  registerEditablePageUploader();
  const app = await createWindowPixiApp(canvas);
  const view = new SpriteEditorView(app, 2);
  const indexPalette = indexViewPalette();
  let setup = defaultPaletteSetup(look.palette, look.female);
  let composed = composePaletteSetup(book, look.palette, setup);
  view.setPalettes(composed.body, composed.head, indexPalette);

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
  let target: EditLayer = 'body';
  let onion = false;
  let unedited = false;
  let playStartMs = 0;
  const gesture = new SpaceGesture();

  const editorLayers: EditorLayers = { body, head };
  const bobsAt = (offset = 0) => shownBobs(clips, selection, offset);
  const composeAt = (offset: number) => composeFrame(editorLayers, bobsAt(offset), unedited);

  const firstBounds = frameBounds(composeAt(0));
  let camera: EditorCamera = fitCamera(
    firstBounds ?? { x: -16, y: -48, width: 32, height: 48 },
    app.screen.width - PANEL_WIDTH_PX,
    app.screen.height,
  );

  // Panel.
  const panel = el(
    'div',
    `${PANEL_STYLE};width:${PANEL_WIDTH_PX - 20}px;max-height:calc(100vh - 24px);overflow-y:auto`,
  );
  panel.append(el('div', 'font-weight:700;font-size:15px', 'Sprite editor'));
  const selectorBox = el('div', '');
  const showSelection = mountSelectors(
    selectorBox,
    {
      tribes: tribes.map((t) => ({ value: String(t.id), label: `${t.id} ${t.label}` })),
      looks: looks.map((l) => ({ value: String(l.job), label: l.label })),
      heads: look.headBmds.map((h, i) => ({ value: String(i), label: h })),
      clips,
    },
    selection,
    {
      onReload: (next) => {
        const search = new URLSearchParams(window.location.search);
        writeSelection(search, next);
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
  mountPaletteControls(
    paletteBox,
    {
      bases: Object.keys(lane.data.bases),
      players: PLAYER_COLOR_NAMES,
      random: look.palette.random,
      armorTiers: lane.data.armorRecipes.length,
    },
    setup,
    (next: PaletteSetup) => {
      setup = next;
      composed = composePaletteSetup(book, look.palette, setup);
      view.setPalettes(composed.body, composed.head, indexPalette);
      refreshPanel();
    },
  );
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
        session.resetFrame(body, bobs.body);
        if (head !== null) session.resetFrame(head, bobs.head);
      }),
    onResetAll: resetAll,
  });
  const readoutBox = el('div', '');
  const readout = mountReadout(readoutBox);
  panel.append(
    section('Frame', selectorBox),
    section('Palette', paletteBox),
    section('Tools', toolBox),
    readoutBox,
    el('div', 'margin-top:8px;opacity:0.6;white-space:pre-wrap;font-size:11px', HELP),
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

  function select(next: SpriteSelection): void {
    edit(() => session.endStroke());
    selection = clampSelection(next, headStems.length, clips);
    showSelection(selection);
    const search = new URLSearchParams(window.location.search);
    writeSelection(search, selection);
    window.history.replaceState(null, '', `?${search.toString()}`);
  }

  function edit(change: () => void): void {
    change();
    refreshPanel();
  }

  /** Painting stops while the served frame shows. */
  function toggleUnedited(): void {
    edit(() => session.endStroke());
    unedited = !unedited;
    refreshPanel();
  }

  /** Discard every kept edit of the loaded atlases. */
  function resetAll(): void {
    session.endStroke();
    for (const layer of layers) for (const bob of layer.atlas.frames.keys()) session.resetFrame(layer, bob);
    session.history.clear();
    refreshPanel();
  }

  // Pointer: paint with the left button, pan with the middle one.
  let pan: { x: number; y: number } | null = null;
  const topAt = (sx: number, sy: number) =>
    topTexel(editorLayers, bobsAt(gesture.playing ? playStep() : 0), texelAt(camera, sx, sy), unedited);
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
    if (event.button !== 0 || gesture.playing || unedited) return;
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
      if (from !== null) edit(() => session.recolourBand(layer, bob, from.band, brush.band));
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
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (event.deltaY === 0) return;
      camera = zoomAt(camera, event.deltaY < 0 ? 1 : -1, event.clientX, event.clientY);
    },
    { passive: false },
  );

  // Keyboard: the Space gesture, tool keys, frame stepping, undo and redo.
  window.addEventListener('keydown', (event) => {
    if (isTextField(event.target)) return;
    if (event.code === 'Space') {
      // Keeps a focused button or select from activating.
      event.preventDefault();
      edit(() => session.endStroke());
      gesture.keyDown(performance.now(), event.repeat);
      return;
    }
    const ctrl = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (ctrl && (key === 'z' || key === 'y')) {
      event.preventDefault();
      edit(() => (key === 'y' || event.shiftKey ? session.redo() : session.undo()));
      return;
    }
    if (ctrl || event.altKey) return;
    const clip = clips[selection.clip];
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && clip !== undefined) {
      event.preventDefault();
      const length = stripLength(clip);
      select({
        ...selection,
        frame: (selection.frame + (event.key === 'ArrowLeft' ? -1 : 1) + length) % length,
      });
    } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && clip !== undefined) {
      event.preventDefault();
      const dir = (selection.dir + (event.key === 'ArrowUp' ? 1 : -1) + clip.dirs) % clip.dirs;
      select({ ...selection, dir });
    } else if (key === 'o') {
      onion = !onion;
      refreshPanel();
    } else if (key === 'u') {
      toggleUnedited();
    } else {
      const bound = TOOL_KEYS.find((t) => t.key === key);
      if (bound !== undefined) {
        tool = bound.tool;
        refreshPanel();
      }
    }
  });
  window.addEventListener('keyup', (event) => {
    if (event.code !== 'Space' || isTextField(event.target)) return;
    event.preventDefault();
    applySpace(gesture.keyUp(performance.now()));
  });
  window.addEventListener('blur', () => applySpace(gesture.blur(performance.now())));

  function applySpace(effect: ReturnType<SpaceGesture['keyUp']>): void {
    if (effect === 'toggle-view') {
      mode = mode === 'colour' ? 'index' : 'colour';
      refreshPanel();
    } else if (effect === 'play-start') {
      playStartMs = performance.now();
    }
  }

  function playStep(): number {
    return Math.floor((performance.now() - playStartMs) / PLAY_FRAME_MS);
  }

  refreshPanel();
  const frame = (): void => {
    applySpace(gesture.tick(performance.now()));
    for (const { stem, rect } of session.takeWritten()) {
      layers.find((l) => l.stem === stem)?.working.markWritten(rect.x, rect.y, rect.width, rect.height);
    }
    const playing = gesture.playing;
    const step = playing ? playStep() : 0;
    view.setMode(mode);
    view.setCamera(camera.zoom, camera.x, camera.y);
    view.show(composeAt(step), onion && !playing ? [composeAt(-1), composeAt(1)] : []);
    view.render();
    readout.status({ mode, playing, zoom: camera.zoom });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement)
    return !['button', 'checkbox', 'radio', 'range', 'submit'].includes(target.type);
  return target instanceof HTMLElement && target.isContentEditable;
}
