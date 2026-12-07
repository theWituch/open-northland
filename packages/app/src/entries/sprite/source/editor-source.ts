import type { GalleryClip, HumanPaletteBook } from '@open-northland/render';
import type { EditableLayer } from '../editable-layer.js';
import type { EditorLook, EditorTribe } from './looks.js';

/** `served`: the generated content's human looks; `synthetic`: the project's own demo figure. */
export type EditorSourceKind = 'served' | 'synthetic';

/** What the editor paints: the looks to choose from, the palettes they compose and their atlases. */
export interface EditorSource {
  readonly kind: EditorSourceKind;
  readonly tribes: readonly EditorTribe[];
  /** The selection a URL without `tribe` or `look` opens. */
  readonly defaults: { readonly tribe: number; readonly look: number };
  readonly book: HumanPaletteBook;
  /** The base palette names and the armor tier count the palette section offers. */
  readonly bases: readonly string[];
  readonly armorTiers: number;
  looksOf(tribe: number): readonly EditorLook[];
  /** The indexed atlas stem a look's body or head `.bmd` paints. */
  stemOf(bmd: string): string;
  loadLayer(stem: string): Promise<EditableLayer | null>;
  /** The clips the game plays on `look`'s body, the head drawn from `head`. */
  clipsOf(look: EditorLook, body: EditableLayer, head: EditableLayer | null): GalleryClip[];
}

/** The `source=` the URL names; anything else opens the served content. */
export function parseSourceKind(params: URLSearchParams): EditorSourceKind {
  return params.get('source') === 'synthetic' ? 'synthetic' : 'served';
}
