import { el, PANEL_STYLE } from '@open-northland/client-shell/overlay';
import { figureLayerOf } from '@open-northland/data';
import { BOB_TYPE_EMPTY } from '@open-northland/formats/bmd/index';
import type { Figure } from '@open-northland/formats/figures';
import { type EditorCamera, fitCamera, texelAt, zoomAt } from '../camera.js';
import type { ClipFile } from '../document/clip-file.js';
import { EditSession, type FrameRef, type Restored } from '../document/edit-session.js';
import type { ClipPlace } from '../document/layer-pictures.js';
import { movedPicture, type Picture, type SecondByte } from '../document/picture.js';
import type { Brush, Channel } from '../document/tools.js';
import { bandOf, SHADES, shadeOf } from '../index-palette.js';
import type { PackFolder } from '../pack/pack-folder.js';
import { button, section, setPressed } from '../panel/controls.js';
import { mountFigureList } from '../panel/figure-list.js';
import { mountFrameSheet, type SheetCell } from '../panel/frame-sheet.js';
import { mountLayerList } from '../panel/layer-list.js';
import { type HoverPixel, mountReadout } from '../panel/readout.js';
import { mountSpritePanel } from '../panel/sprite-panel.js';
import { type EditorTool, mountToolbar } from '../panel/toolbar.js';
import type { ClipFrame } from '../rules/clips.js';
import type { PackRules } from '../rules/pack-rules.js';
import type { SpriteUse } from '../rules/uses.js';
import { type EditorAction, type HeldView, type SettingAction, SHORTCUT_HELP } from '../shortcuts.js';
import { appearsAt, type FrameLayer, layersAt, layersOf, type Progress } from '../view/layers.js';
import { type Box, boundsOf } from '../view/raster.js';
import { StageView } from '../view/stage.js';
import type { PreviewChannel } from '../wheel-preview.js';
import { Colouring, wrap } from './colouring.js';
import { compose, type DrawnLayer, INDEX_PALETTE, topPixel } from './composer.js';
import { type DiskNews, DiskSync } from './disk-sync.js';
import { groupFigures } from './figure-groups.js';
import { bindInput, type InputTarget } from './input.js';
import { LayerShelf } from './layer-shelf.js';
import { type FramePlace, type OpenSprite, openSprite, placeIn, stripAt } from './open-sprite.js';
import { PaletteShelf } from './palette-shelf.js';
import { Playback } from './playback.js';
import { type SpriteTarget, targetSearch } from './target-url.js';
import { Thumbnails } from './thumbnails.js';

const EDGE_PX = 12;
const LIST_WIDTH_PX = 270;
const TOOLS_WIDTH_PX = 320;
const SHEET_HEIGHT_PX = 96;
/** The view's part no panel covers. */
const LEFT_PX = LIST_WIDTH_PX + EDGE_PX * 2;
const RIGHT_PX = TOOLS_WIDTH_PX + EDGE_PX * 2;
/** What the camera fits when a frame has no pixels. */
const EMPTY_BOX: Box = { x: -16, y: -32, width: 32, height: 32 };

export interface Pack {
  readonly folder: PackFolder;
  readonly rules: PackRules;
  /** By the figure's folder. */
  readonly uses: ReadonlyMap<string, readonly SpriteUse[]>;
  readonly figures: readonly Figure<string>[];
  readonly loosePalettes: readonly string[];
}

/** The open pack on screen: the figure list, the canvas, the panels and what they change. */
export class Workspace implements InputTarget {
  private readonly session = new EditSession();
  private readonly shelf: LayerShelf;
  private readonly disk: DiskSync;
  private readonly stage: StageView;
  private readonly colouring: Colouring;
  private readonly playback = new Playback();
  private readonly meanings = new Map<string, SecondByte>();
  private readonly thumbnails = new Thumbnails();

  private sprite: OpenSprite | null = null;
  private place: FramePlace = { clip: 0, dir: 0, frame: 0 };
  /** The id of the layer painted. */
  private target = 'body';
  private readonly hidden = new Set<string>();
  private progress: Progress = null;
  private camera: EditorCamera = { zoom: 1, x: 0, y: 0 };

  private tool: EditorTool = 'pencil';
  private channel: Channel = 'colour';
  private brush: Brush = { band: 10, shade: 8, second: 255 };
  /** The brush X swaps in. */
  private alternate: Brush = { band: 0, shade: 8, second: 255 };
  private size = 1;
  private raw = false;
  private onion = false;
  private shadows = true;
  private ghosts = false;
  private savedShown = false;
  private savedHeld = false;
  private wheelPreview = false;
  /** Where a move began and how far it got, in native pixels. */
  private moving: { x: number; y: number; dx: number; dy: number; wholeClip: boolean } | null = null;
  private stale = true;
  /** Counts the figures asked for: the last one wins. */
  private opening = 0;

  private readonly list: ReturnType<typeof mountFigureList>;
  private readonly showSprite: ReturnType<typeof mountSpritePanel>;
  private readonly showLayers: ReturnType<typeof mountLayerList>;
  private readonly showToolbar: ReturnType<typeof mountToolbar>;
  private readonly readout: ReturnType<typeof mountReadout>;
  private readonly sheet: ReturnType<typeof mountFrameSheet>;
  private readonly saveButton: HTMLButtonElement;
  private readonly message: HTMLElement;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly pack: Pack,
  ) {
    this.shelf = new LayerShelf(pack.folder);
    this.disk = new DiskSync(pack.folder, this.shelf, () => this.release());
    this.stage = new StageView(canvas);

    const left = el(
      'div',
      `${PANEL_STYLE};left:${EDGE_PX}px;right:auto;width:${LIST_WIDTH_PX}px;bottom:${EDGE_PX}px;display:flex;flex-direction:column`,
    );
    left.dataset.part = 'figure-panel';
    left.append(
      el('div', 'font-weight:700;font-size:15px;margin-bottom:6px', `Sprite editor · ${pack.folder.name}`),
    );
    const listBox = el('div', 'flex:1;min-height:0;display:flex;flex-direction:column');
    const readoutBox = el('div', 'margin-top:8px;min-height:80px');
    readoutBox.dataset.part = 'readout';
    this.message = el('div', 'margin-top:8px;overflow-wrap:anywhere;max-height:30vh;overflow-y:auto');
    this.message.setAttribute('role', 'status');
    this.message.dataset.part = 'message';
    this.saveButton = button('save', () => void this.save(), 'save every changed clip (Ctrl+S)');
    this.saveButton.style.marginTop = '8px';
    left.append(listBox, readoutBox, this.saveButton, this.message);
    this.list = mountFigureList(
      listBox,
      groupFigures(pack.figures, pack.uses),
      (folder) => void this.open(folder),
    );

    const right = el(
      'div',
      `${PANEL_STYLE};width:${TOOLS_WIDTH_PX}px;max-height:calc(100vh - ${EDGE_PX * 2}px);overflow-y:auto`,
    );
    const spriteBox = el('div', '');
    const paletteBox = el('div', '');
    const layerBox = el('div', '');
    const toolBox = el('div', '');
    const help = el('div', 'margin-top:8px;opacity:0.75;white-space:pre-wrap;font-size:11px', SHORTCUT_HELP);
    help.hidden = true;
    help.dataset.part = 'help';
    const helpButton = button('? shortcuts', () => {
      help.hidden = !help.hidden;
      setPressed(helpButton, !help.hidden);
    });
    right.append(
      section('Frame', spriteBox),
      section('Layers', layerBox),
      section('Palette', paletteBox),
      section('Tools', toolBox),
      helpButton,
      help,
    );
    document.body.append(left, right);

    this.colouring = new Colouring(
      paletteBox,
      new PaletteShelf(pack.folder, pack.rules, pack.loosePalettes),
      pack.rules.humans,
      (problem) => {
        if (problem !== undefined) this.say(problem, true);
        this.refresh();
        this.writeAddress();
      },
    );
    this.showSprite = mountSpritePanel(spriteBox, {
      onUse: (key) => this.reopen({ use: { key }, head: null }),
      onHead: (head) => this.reopen({ head, at: this.shownAt }),
      onPlace: (place) => this.goTo(place),
      onStep: (step) => this.run({ kind: 'frame', step }),
      onFrame: (frame) => this.goToFrame(frame),
    });
    this.showLayers = mountLayerList(layerBox, {
      onTarget: (id) => this.pickLayer(id),
      onHide: (id) => {
        if (!this.hidden.delete(id)) this.hidden.add(id);
        this.refresh();
      },
      onProgress: (progress) => {
        this.progress = progress;
        this.refresh();
      },
    });
    this.showToolbar = mountToolbar(toolBox, {
      onTool: (tool) => this.run({ kind: 'tool', tool }),
      onChannel: (channel) => this.setChannel(channel),
      onBrush: (brush) => {
        this.brush = brush;
        this.refresh();
      },
      onSize: (size) => {
        this.size = size;
        this.refresh();
      },
      onMeaning: (meaning) => {
        const layer = this.targetLayer;
        if (layer !== undefined) this.meanings.set(layer.pictures.path, meaning);
        this.refresh();
      },
      onUndo: () => this.run({ kind: 'undo' }),
      onRedo: () => this.run({ kind: 'redo' }),
      onOnion: () => this.run({ kind: 'onion' }),
      onShadows: () => this.run({ kind: 'shadows' }),
      onGhosts: () => this.run({ kind: 'ghosts' }),
      onSaved: () => this.run({ kind: 'saved' }),
      onNewFrame: () =>
        this.edit(() => {
          const layer = this.targetLayer;
          if (layer !== undefined) this.session.fillSlot(layer);
        }),
      onRevertFrame: () =>
        this.edit(() => {
          const layer = this.targetLayer;
          if (layer !== undefined) this.session.revert([layer]);
        }),
      onRevertClip: () =>
        this.edit(() => {
          const layer = this.targetLayer;
          if (layer === undefined) return;
          const { pictures } = layer;
          const file = pictures.fileOf(layer.bob);
          const mine = pictures.changedBobs.filter((bob) => pictures.fileOf(bob) === file);
          this.session.revert(mine.map((bob) => ({ pictures, bob })));
        }),
    });
    this.readout = mountReadout(readoutBox);
    this.sheet = mountFrameSheet(document.body, { left: LEFT_PX, right: RIGHT_PX }, (frame) =>
      this.goTo({ ...this.place, frame }),
    );

    const tick = bindInput(canvas, this);
    window.addEventListener('resize', () => this.refresh());
    window.addEventListener('focus', () => void this.takeUpDisk());
    window.addEventListener('beforeunload', (event) => {
      this.release();
      if (this.shelf.dirty.length > 0) event.preventDefault();
    });
    const loop = (): void => {
      const now = performance.now();
      tick(now);
      if (this.stale || this.playback.playing) this.draw(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    this.refresh();
  }

  /** Read-only, for the documentation screenshots to find the drawn frame on screen. */
  get probe(): { readonly camera: EditorCamera; readonly frame: Box | null } {
    return { camera: this.camera, frame: this.sprite === null ? null : boundsOf(this.drawn(0).map(boxOf)) };
  }

  /** Show a figure. Without more, in its usual use at the first frame. */
  async open(folder: string, wanted: Partial<SpriteTarget> = {}, keepCamera = false): Promise<void> {
    this.release();
    const token = ++this.opening;
    const { rules, uses, figures } = this.pack;
    const figure = figures.find((one) => one.folder === folder);
    if (figure === undefined) return this.say(`The pack has no figure ${folder}.`, true);
    let sprite: OpenSprite;
    try {
      sprite = await openSprite(
        this.shelf,
        rules,
        figure,
        uses.get(folder) ?? [],
        wanted.use ?? 'usual',
        wanted.head ?? null,
        this.meanings,
      );
    } catch (err) {
      if (token === this.opening) this.say(`${folder} did not open: ${messageOf(err)}`, true);
      return;
    }
    if (token !== this.opening) return;
    if (this.sprite?.figure !== figure) this.target = 'body';
    this.sprite = sprite;
    this.progress = null;
    this.hidden.clear();
    const bob = wanted.at === undefined ? undefined : (sprite.sources.body.bobAt(wanted.at) ?? undefined);
    this.place = placeIn(sprite.clips, { clip: wanted.clip ?? 0, dir: wanted.dir ?? 0, frame: 0 }, bob);
    this.colouring.open(sprite, wanted.palette ?? null);
    this.list.select(folder);
    const { problems } = rules;
    const notes = problems.length > 0 ? [`Some rules could not be read:\n${problems.join('\n')}`] : [];
    notes.push(...sprite.missing.map((one) => `Not shown: ${one}`));
    if (typeof wanted.use === 'object' && wanted.use.key !== null && sprite.use === null)
      notes.push(`Nothing uses it as "${wanted.use.key}"; its own clips show.`);
    this.say(notes.join('\n'), notes.length > 0);
    this.refresh();
    if (bob !== undefined && this.shownBob !== bob) this.goToBob(bob);
    if (!keepCamera) this.fit();
    this.writeAddress();
    // It may have been opened before, and rewritten since.
    void this.takeUpDisk();
  }

  // What shows.

  private get frame(): ClipFrame | undefined {
    return this.sprite === null ? undefined : stripAt(this.sprite.clips, this.place)[this.place.frame];
  }

  private get shownBob(): number | undefined {
    return this.frame?.bob;
  }

  /** Where the shown frame lies in the figure. */
  private get shownAt(): ClipPlace | undefined {
    return this.placeOf(this.shownBob) ?? undefined;
  }

  private placeOf(bob: number | undefined): ClipPlace | null {
    return bob === undefined ? null : (this.sprite?.sources.body.placeOf(bob) ?? null);
  }

  private layersOf(frame: ClipFrame | undefined): readonly FrameLayer[] {
    return this.sprite === null || frame === undefined ? [] : layersOf(this.sprite.sources, frame);
  }

  private get targetLayer(): FrameLayer | undefined {
    return this.layersOf(this.frame).find(({ id }) => id === this.target);
  }

  private get showsSaved(): boolean {
    return this.savedShown || this.savedHeld;
  }

  /** The layers drawn of the frame `offset` steps on, bottom first. */
  private drawn(offset: number): DrawnLayer[] {
    if (this.sprite === null) return [];
    const strip = stripAt(this.sprite.clips, this.place);
    const frame = strip[wrap(this.place.frame + offset, strip.length)];
    return layersAt(this.layersOf(frame), this.progress).flatMap((layer): DrawnLayer[] => {
      if (this.hidden.has(layer.id) || (isShadow(layer) && !this.shadows)) return [];
      const picture = this.showsSaved
        ? layer.pictures.savedPicture(layer.bob)
        : this.session.picture(layer.pictures, layer.bob);
      if (picture === null) return [];
      const { moving } = this;
      const moves = moving !== null && layer.id === this.target && offset === 0;
      return [{ layer, picture: moves ? movedPicture(picture, moving.dx, moving.dy) : picture }];
    });
  }

  private draw(nowMs: number): void {
    this.stale = false;
    const { playing } = this.playback;
    const step = this.playback.stepAt(nowMs);
    const drawn = this.drawn(step);
    const onion =
      this.onion && !playing
        ? [-1, 1].flatMap((offset) => this.drawn(offset)).filter(({ layer }) => !isShadow(layer))
        : [];
    const raster = compose(drawn, onion, {
      colours: this.colouring.colours,
      raw: this.raw,
      bySecond: this.channel === 'second',
      ghosts: this.ghosts,
      progress: this.progress,
    });
    const target = drawn.find(({ layer }) => layer.id === this.target);
    this.stage.draw(this.camera, {
      raster,
      frame: playing || target === undefined ? null : target.picture,
    });
    this.readout.status({
      raw: this.raw,
      playing,
      speed: this.playback.speed,
      zoom: this.camera.zoom,
      box: describeBox(target?.picture),
      previewing: this.wheelPreview,
    });
  }

  /** Show the state in every panel and draw the canvas anew. */
  private refresh(): void {
    this.stale = true;
    const layers = this.layersOf(this.frame);
    const target = this.targetLayer;
    const picture = target === undefined ? null : this.session.picture(target.pictures, target.bob);
    const { colours } = this.colouring;
    const dirty = this.shelf.dirty;
    this.list.mark(new Set(this.pack.figures.filter(hasOneOf(dirty)).map(({ folder }) => folder)));
    this.saveButton.disabled = dirty.length === 0 || this.disk.busy;
    this.saveButton.textContent =
      dirty.length === 0
        ? 'nothing to save'
        : `save ${dirty.length} changed clip file${dirty.length === 1 ? '' : 's'}`;
    this.showLayers({
      layers,
      drawn: new Set(this.drawn(0).map(({ layer }) => layer.id)),
      hidden: this.hidden,
      target: this.target,
      progress: this.progress,
      builds: layers.some(({ stage, meaning }) => stage !== undefined || meaning === 'time'),
    });
    this.showToolbar({
      tool: this.tool,
      channel: this.channel,
      brush: this.brush,
      size: this.size,
      meaning: picture?.second === undefined ? null : (target?.meaning ?? null),
      meaningOpen: target !== undefined && (this.sprite?.uses.length ?? 0) === 0,
      onion: this.onion,
      shadows: this.shadows,
      ghosts: this.ghosts,
      saved: this.savedShown,
      canUndo: this.session.history.canUndo,
      canRedo: this.session.history.canRedo,
      locked: target?.pictures.fileOf(target.bob)?.readOnly
        ? 'This clip only shows: it holds time-mask frames the editor cannot write.'
        : null,
      empty: picture?.type === BOB_TYPE_EMPTY,
      swatches:
        this.raw && this.channel === 'colour'
          ? INDEX_PALETTE
          : target?.role === 'head'
            ? colours.head
            : colours.body,
    });
    const { sprite } = this;
    if (sprite === null) return;
    this.showSprite(sprite, this.place, this.shownAt ?? null);
    const strip = stripAt(sprite.clips, this.place);
    this.sheet.show(strip.length, this.place.frame, (at) => this.cell(strip[at]));
  }

  private cell(frame: ClipFrame | undefined): SheetCell {
    const layers = layersAt(this.layersOf(frame), null).filter((layer) => !isShadow(layer));
    const drawn = layers.flatMap((layer): DrawnLayer[] => {
      const picture = layer.pictures.picture(layer.bob);
      return picture === null ? [] : [{ layer, picture }];
    });
    return {
      label: String(this.placeOf(frame?.bob)?.frame ?? ''),
      picture: this.thumbnails.of(drawn, this.colouring.colours),
      changed: this.layersOf(frame).some(({ pictures, bob }) => pictures.changed(bob)),
    };
  }

  say(text: string, warn = false): void {
    this.message.textContent = text;
    this.message.style.whiteSpace = 'pre-wrap';
    this.message.style.color = warn ? '#ffd24a' : 'inherit';
  }

  private fit(): void {
    const width = this.stage.width - LEFT_PX - RIGHT_PX;
    const height = this.stage.height - SHEET_HEIGHT_PX;
    const box = boundsOf(this.drawn(0).map(boxOf)) ?? EMPTY_BOX;
    const fitted = fitCamera(box, Math.max(1, width), Math.max(1, height));
    this.camera = { ...fitted, x: fitted.x + LEFT_PX };
    this.stale = true;
  }

  // Where it shows.

  private goTo(place: FramePlace): void {
    if (this.sprite === null) return;
    this.release();
    this.place = placeIn(this.sprite.clips, place);
    this.refresh();
    this.writeAddress();
  }

  /** Go to a frame of the clip file the shown frame lies in. */
  private goToFrame(frame: number): void {
    const { sprite, shownAt } = this;
    if (sprite === null || shownAt === undefined) return;
    const bob = sprite.sources.body.bobAt({ clip: shownAt.clip, frame });
    if (bob !== null) {
      this.goToBob(bob);
      return;
    }
    const length = sprite.figure.clips.find(({ name }) => name === shownAt.clip)?.length ?? 0;
    this.say(`${shownAt.clip} has no frame ${frame}; its frames go from 0 to ${length - 1}.`, true);
    this.refresh();
  }

  /** Go to a bob of the figure: in the clip shown, in another of them, or among the figure's own clips. */
  private goToBob(bob: number): void {
    const { sprite } = this;
    if (sprite === null) return;
    const found = sprite.clips.flatMap(({ strips }, clip) =>
      strips.flatMap((strip, dir) => {
        const frame = strip.findIndex((one) => one.bob === bob);
        return frame < 0 ? [] : [{ clip, dir, frame }];
      }),
    );
    const near = found.find(({ clip, dir }) => clip === this.place.clip && dir === this.place.dir);
    const place = near ?? found[0];
    if (place !== undefined) this.goTo(place);
    else if (sprite.use !== null)
      this.reopen({ use: { key: null }, at: sprite.sources.body.placeOf(bob) ?? undefined });
  }

  /** Open the same figure another way, keeping the rest. */
  private reopen(change: Partial<SpriteTarget>): void {
    const { sprite } = this;
    if (sprite === null) return;
    const now = {
      use: { key: sprite.use?.key ?? null },
      head: sprite.head,
      ...('use' in change ? {} : { clip: this.place.clip, dir: this.place.dir }),
    };
    void this.open(sprite.figure.folder, { ...now, ...change }, 'at' in change);
  }

  private writeAddress(): void {
    const { sprite, place } = this;
    if (sprite === null) return;
    const usual = sprite.uses[0]?.key ?? null;
    const search = targetSearch({
      figure: sprite.figure.folder,
      use: (sprite.use?.key ?? null) === usual ? 'usual' : { key: sprite.use?.key ?? null },
      head: sprite.head === (sprite.heads[0] ?? null) ? null : sprite.head,
      clip: place.clip,
      dir: place.dir,
      at: this.shownAt,
      palette: this.colouring.chosen,
    });
    window.history.replaceState(null, '', search);
  }

  // Changes.

  private edit(change: () => void): void {
    if (this.disk.busy) return;
    change();
    this.refresh();
  }

  private pickLayer(id: string): void {
    const layer = this.layersOf(this.frame).find((one) => one.id === id);
    if (layer === undefined) return;
    this.release();
    this.target = id;
    this.hidden.delete(id);
    if (isShadow(layer)) this.shadows = true;
    // The layer comes into view: a stage at the end of its window.
    if (layer.stage !== undefined) this.progress = layer.stage.toPct;
    else if (this.layersOf(this.frame).some(({ stage }) => stage !== undefined)) this.progress = null;
    this.refresh();
  }

  private setChannel(channel: Channel): void {
    this.channel = channel;
    // Second bytes are painted by their own colours.
    this.raw = channel === 'second';
    this.refresh();
  }

  /** The frames an edit of the painted layer changes: the shown one, or every one of the clip. */
  private targets(wholeClip: boolean): FrameRef[] {
    if (!wholeClip) return this.targetLayer === undefined ? [] : [this.targetLayer];
    const strips = this.sprite?.clips[this.place.clip]?.strips ?? [];
    return strips.flat().flatMap((frame) => this.layersOf(frame).filter(({ id }) => id === this.target));
  }

  private async save(): Promise<void> {
    this.release();
    const saving = this.disk.save();
    this.refresh();
    this.report(await saving);
  }

  /** Something else, such as the pack tool, may have rewritten files while the page was away. */
  private async takeUpDisk(): Promise<void> {
    if (this.sprite === null) return;
    const { body, head, shadow } = this.sprite.sources;
    this.report(await this.disk.takeUp([body, head, shadow].flatMap((layer) => layer?.files ?? [])));
  }

  private report(news: DiskNews | null): void {
    if (news === null) return;
    this.say(news.text, news.warn);
    this.refresh();
  }

  /** Undo or redo, and go to what it changed unless some of it shows. */
  private travel(step: () => Restored): void {
    if (this.disk.busy) return;
    const { frames, passed } = step();
    const tell = (): void => {
      if (passed > 0)
        this.say(`${passed} frame(s) of this step stay: the file has other pictures there now.`, true);
    };
    tell();
    this.refresh();
    const changed = (layer: FrameLayer): boolean =>
      frames.some(({ pictures, bob }) => pictures === layer.pictures && bob === layer.bob);
    const [first] = frames;
    if (first === undefined || this.layersOf(this.frame).some(changed)) return;
    const places = (this.sprite?.clips ?? []).flatMap(({ strips }, clip) =>
      strips.map((strip, dir) => ({
        clip,
        dir,
        frame: strip.findIndex((frame) => this.layersOf(frame).some(changed)),
      })),
    );
    const place = places.find(({ frame }) => frame >= 0);
    if (place !== undefined) this.goTo(place);
    else void this.openChanged(first).then(tell);
  }

  /** Show a changed frame of any figure, its layer the one painted. */
  private async openChanged({ pictures, bob }: Restored['frames'][number]): Promise<void> {
    const figure = figureLayerOf(pictures.path)?.figure ?? '';
    const head = pictures.layer.startsWith('head_') ? pictures.layer : null;
    await this.open(figure, { use: { key: null }, head, at: pictures.placeOf(bob) ?? undefined });
    this.pickLayer(head === null ? pictures.layer : 'head');
  }

  // Input.

  get dragging(): boolean {
    return this.session.stroking || this.moving !== null;
  }

  press(sx: number, sy: number, keys: { alt: boolean; shift: boolean; ctrl: boolean }): boolean {
    if (this.playback.playing) return false;
    const { x, y } = texelAt(this.camera, sx, sy);
    if (keys.alt || this.tool === 'eyedropper') {
      this.pick(x, y, keys.alt);
      return false;
    }
    const layer = this.targetLayer;
    if (layer === undefined || this.disk.busy) return false;
    if (this.showsSaved) {
      this.say('The frame last saved shows; press U to go back to painting.', true);
      return false;
    }
    if (!this.drawn(0).some((one) => one.layer.id === this.target)) {
      this.say(`The layer "${layer.label}" is hidden; show it to change it.`, true);
      return false;
    }
    if (layer.pictures.fileOf(layer.bob)?.readOnly) return false;
    const picture = this.session.picture(layer.pictures, layer.bob);
    if (picture === null || picture.type === BOB_TYPE_EMPTY) {
      this.say(`This slot is empty. "new frame here" makes a frame to paint.`, true);
      return false;
    }
    if (this.tool === 'move') {
      this.moving = { x, y, dx: 0, dy: 0, wholeClip: keys.ctrl };
      return true;
    }
    if (this.tool === 'recolour' && keys.shift) {
      const top = topPixel([{ layer, picture }], this.progress, x, y);
      if (top !== null)
        this.edit(() =>
          this.session.recolourBand(this.targets(keys.ctrl), bandOf(top.index), this.brush.band),
        );
      return false;
    }
    const { tool, channel, brush, size } = this;
    const painting = channel === 'second' && picture.second === undefined ? 'colour' : channel;
    const started = this.session.beginStroke(layer, x, y, { tool, channel: painting, brush, size });
    this.stale = true;
    return started;
  }

  drag(sx: number, sy: number): void {
    const { x, y } = texelAt(this.camera, sx, sy);
    if (this.moving !== null) {
      this.moving = { ...this.moving, dx: x - this.moving.x, dy: y - this.moving.y };
    } else {
      this.session.strokeTo(x, y);
    }
    this.stale = true;
  }

  release(): void {
    const { moving } = this;
    if (!this.dragging) return;
    this.moving = null;
    this.session.endStroke();
    if (moving !== null) this.session.move(this.targets(moving.wholeClip), moving.dx, moving.dy);
    this.refresh();
  }

  /** Take the brush from the pixel at `(x, y)`; `layerToo` also paints the layer it lies in. */
  private pick(x: number, y: number, layerToo: boolean): void {
    const top = topPixel(this.drawn(0), this.progress, x, y);
    if (top === null) return;
    const { brush } = this;
    if (this.channel === 'second') this.brush = { ...brush, second: top.second?.value ?? brush.second };
    else this.brush = { ...brush, band: bandOf(top.index), shade: shadeOf(top.index) };
    if (layerToo) this.target = top.layer.id;
    this.refresh();
  }

  hover(sx: number, sy: number): HoverPixel {
    const at = texelAt(this.camera, sx, sy);
    const step = this.playback.stepAt(performance.now());
    const top = topPixel(this.drawn(step), this.progress, at.x, at.y);
    if (top === null) return at;
    const { layer, index, second } = top;
    return {
      ...at,
      pixel: {
        layer: layer.label,
        index,
        ...(second === undefined ? {} : { second: { ...second, appearsAt: appearsAt(layer, second.value) } }),
      },
    };
  }

  showHover(at: HoverPixel | null): void {
    this.readout.hover(at);
  }

  pan(dx: number, dy: number): void {
    this.camera = { ...this.camera, x: this.camera.x + dx, y: this.camera.y + dy };
    this.stale = true;
  }

  zoom(steps: number, x: number, y: number): void {
    this.camera = zoomAt(this.camera, steps, x, y);
    this.stale = true;
  }

  toggleRaw(): void {
    this.raw = !this.raw;
    this.refresh();
  }

  setPlaying(on: boolean): void {
    this.playback.setHeld(on, performance.now());
    this.stale = true;
  }

  setHeld(view: HeldView, on: boolean): void {
    this.release();
    if (view === 'team') this.colouring.highlightTeam(on);
    else this.savedHeld = on;
    this.stale = true;
  }

  previewed(channel: PreviewChannel): number {
    return channel === 'frame' ? this.place.frame : this.colouring.playerColour;
  }

  restore(channel: PreviewChannel, value: number): void {
    if (channel === 'frame') this.goTo({ ...this.place, frame: value });
    else this.colouring.setPlayer(value);
  }

  previewing(active: boolean): void {
    if (this.wheelPreview !== active) this.stale = true;
    this.wheelPreview = active;
  }

  run(action: EditorAction): void {
    const { sprite, place } = this;
    const strip = sprite === null ? [] : stripAt(sprite.clips, place);
    const now = performance.now();
    switch (action.kind) {
      case 'frame':
        this.goTo({ ...place, frame: wrap(place.frame + action.step, strip.length) });
        return;
      case 'frame-edge':
        this.goTo({ ...place, frame: action.to === 'first' ? 0 : strip.length - 1 });
        return;
      case 'facing': {
        const facings = sprite?.clips[place.clip]?.strips.length ?? 0;
        this.goTo({ ...place, dir: wrap(place.dir + action.step, facings) });
        return;
      }
      case 'nudge':
        if (this.tool === 'move' && !this.showsSaved && !this.playback.playing)
          this.edit(() => this.session.move(this.targets(false), action.dx, action.dy));
        return;
      case 'player':
        this.colouring.setPlayer(this.colouring.playerColour + action.step);
        return;
      case 'player-set':
        this.colouring.setPlayer(action.player);
        return;
      case 'random':
        this.colouring.stepRandom(action.step);
        return;
      case 'fit':
        this.fit();
        return;
      case 'loop':
        this.release();
        this.playback.toggleLoop(now);
        this.stale = true;
        return;
      case 'speed':
        this.playback.changeSpeed(action.step, now);
        this.stale = true;
        return;
      case 'target': {
        const ids = this.layersOf(this.frame).map(({ id }) => id);
        const next = ids[wrap(ids.indexOf(this.target) + 1, ids.length)];
        if (next !== undefined) this.pickLayer(next);
        return;
      }
      case 'channel':
        this.setChannel(this.channel === 'colour' ? 'second' : 'colour');
        return;
      case 'grid':
        this.sheet.toggleGrid();
        return;
      case 'filter':
        this.list.focusFilter();
        return;
      case 'undo':
        this.travel(() => this.session.undo());
        return;
      case 'redo':
        this.travel(() => this.session.redo());
        return;
      case 'save':
        void this.save();
        return;
      default:
        this.release();
        this.toggle(action);
        this.refresh();
    }
  }

  private toggle(action: SettingAction): void {
    switch (action.kind) {
      case 'tool':
        this.tool = action.tool;
        return;
      case 'shade':
        this.brush = {
          ...this.brush,
          shade: Math.min(SHADES - 1, Math.max(0, this.brush.shade + action.step)),
        };
        return;
      case 'swap-brush':
        [this.brush, this.alternate] = [this.alternate, this.brush];
        return;
      case 'onion':
        this.onion = !this.onion;
        return;
      case 'shadows':
        this.shadows = !this.shadows;
        return;
      case 'ghosts':
        this.ghosts = !this.ghosts;
        return;
      case 'saved':
        this.savedShown = !this.savedShown;
    }
  }
}

const boxOf = ({ picture }: DrawnLayer): Box => picture;
const isShadow = ({ role }: FrameLayer): boolean => role === 'shadow';
/** Whether a figure's clips hold one of `files`. */
const hasOneOf = (files: readonly ClipFile[]): ((figure: Figure<string>) => boolean) => {
  const paths = new Set(files.map(({ path }) => path));
  return ({ clips }) => clips.some(({ byLayer }) => [...byLayer.values()].some((path) => paths.has(path)));
};
const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function describeBox(picture: Picture | undefined): string {
  if (picture === undefined) return 'no layer painted';
  if (picture.type === BOB_TYPE_EMPTY) return 'empty slot';
  return `${picture.width} × ${picture.height} px at (${picture.x}, ${picture.y}) from the anchor`;
}
