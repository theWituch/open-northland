import { PLAYER_COLOR_COUNT } from '@open-northland/content/catalog/roster';
import { PLAYER_COLOR_NAMES } from '@open-northland/data';
import { composePaletteSetup, defaultPaletteSetup, type PaletteSetup } from '../palette-setup.js';
import { selectRow } from '../panel/controls.js';
import { mountPaletteControls } from '../panel/palette-controls.js';
import type { EditorLook } from '../rules/looks.js';
import type { HumanColours } from '../rules/pack-rules.js';
import { differingIndices, highlightIndices } from '../team-highlight.js';
import { INDEX_PALETTE, type SpriteColours } from './composer.js';
import type { OpenSprite } from './open-sprite.js';
import type { PaletteShelf } from './palette-shelf.js';

/** The palette choice that composes a settler's colours, which no palette file is named. */
const SETTLER = 'settler';

const UNKNOWN: SpriteColours = {
  body: new Uint8Array(INDEX_PALETTE.length).fill(128),
  head: new Uint8Array(INDEX_PALETTE.length).fill(128),
  raw: INDEX_PALETTE,
};

/**
 * The palettes the open sprite shows in and the panel choosing them: one of the pack's, or for people
 * the colours the game composes of a base, a player colour, a random recipe and an armor tier.
 */
export class Colouring {
  colours: SpriteColours = UNKNOWN;
  /** The chosen palette for the address; null while it is the sprite's usual one. */
  chosen: string | null = null;
  private look: EditorLook | null = null;
  private setup: PaletteSetup | null = null;
  /** The player colour outlasts a change of library. */
  private player = 0;
  private team = false;
  private showSetup: ((setup: PaletteSetup) => void) | null = null;
  private loading = 0;

  constructor(
    private readonly parent: HTMLElement,
    private readonly shelf: PaletteShelf,
    private readonly humans: HumanColours | undefined,
    /** Hears of new colours, and of a palette that does not load. */
    private readonly changed: (problem?: string) => void,
  ) {}

  /** Show `sprite` in `palette`, or in its usual one when that is null or unknown. */
  open({ library, use, uses }: OpenSprite, palette: string | null): void {
    const look = use?.look ?? (use === null ? uses.find((one) => one.look !== undefined)?.look : undefined);
    this.look = this.humans === undefined ? null : (look ?? null);
    const settler = this.look !== null;
    const { first, guessed } = this.shelf.choices(library.path, use, uses);
    const usual = settler ? SETTLER : (first[0] ?? '');
    const known = palette !== null && (this.shelf.has(palette) || (palette === SETTLER && settler));
    const rest = this.shelf.names.filter((name) => !first.includes(name));
    const options = [
      ...(settler ? [{ value: SETTLER, label: 'settler colours' }] : []),
      ...first.map((name) => ({ value: name, label: guessed ? `${name} (a guess)` : `${name} ★` })),
      ...rest.map((name) => ({ value: name, label: name })),
    ];
    const value = known ? palette : usual;
    const row = selectRow('palette', options, value, (name) => this.choose(name, usual));
    this.parent.replaceChildren(row.row, this.setupBox);
    this.choose(value, usual);
  }

  private readonly setupBox = document.createElement('div');

  private choose(name: string, usual: string): void {
    this.chosen = name === usual ? null : name;
    const token = ++this.loading;
    this.setupBox.replaceChildren();
    this.showSetup = null;
    this.setup = null;
    if (name === SETTLER && this.look !== null && this.humans !== undefined) {
      this.setup = { ...defaultPaletteSetup(this.look.palette, this.look.female), player: this.player };
      this.showSetup = mountPaletteControls(
        this.setupBox,
        {
          bases: this.humans.bases,
          players: PLAYER_COLOR_NAMES,
          random: this.look.palette.random,
          armorTiers: this.humans.armorTiers,
        },
        this.setup,
        (setup) => this.change(setup, false),
      );
      this.recompose();
      return;
    }
    this.shelf.load(name).then(
      (palette) => {
        if (token !== this.loading) return;
        this.colours = { body: palette, head: palette, raw: INDEX_PALETTE };
        this.changed();
      },
      (err: unknown) => {
        if (token !== this.loading) return;
        this.colours = UNKNOWN;
        this.changed(err instanceof Error ? err.message : String(err));
      },
    );
  }

  get playerColour(): number {
    return this.player;
  }

  /** Nothing happens in a palette no player colours. */
  setPlayer(player: number): void {
    if (this.setup !== null) this.change({ ...this.setup, player: wrap(player, PLAYER_COLOR_COUNT) }, true);
  }

  stepRandom(step: number): void {
    if (this.setup === null || this.look === null) return;
    const recipes = [null, ...this.look.palette.random];
    const random = recipes[wrap(recipes.indexOf(this.setup.random) + step, recipes.length)] ?? null;
    this.change({ ...this.setup, random }, true);
  }

  /** Dim every entry no player colour changes. */
  highlightTeam(on: boolean): void {
    this.team = on;
    this.recompose();
  }

  private change(setup: PaletteSetup, show: boolean): void {
    this.setup = setup;
    this.player = setup.player;
    if (show) this.showSetup?.(setup);
    this.recompose();
  }

  private recompose(): void {
    const { setup, look, humans } = this;
    if (setup === null || look === null || humans === undefined) return;
    const composed = composePaletteSetup(humans.book, look.palette, setup);
    if (this.team) {
      const players = Array.from({ length: PLAYER_COLOR_COUNT }, (_, player) =>
        composePaletteSetup(humans.book, look.palette, { ...setup, player }),
      );
      const body = differingIndices(players.map((p) => p.body));
      const head = differingIndices(players.map((p) => p.head));
      this.colours = {
        body: highlightIndices(composed.body, body),
        head: highlightIndices(composed.head, head),
        raw: highlightIndices(
          INDEX_PALETTE,
          body.map((flag, index) => flag | (head[index] ?? 0)),
        ),
      };
    } else {
      this.colours = { body: composed.body, head: composed.head, raw: INDEX_PALETTE };
    }
    this.changed();
  }
}

export function wrap(value: number, length: number): number {
  return length === 0 ? 0 : ((value % length) + length) % length;
}
