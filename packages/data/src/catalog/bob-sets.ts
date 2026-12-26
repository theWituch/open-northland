/** The source folder of sprites kept as one file per clip and layer. */
export const CLIP_SPRITES_DIR = 'sprites';

/**
 * The name of the bob set a `.bmd` reference stands for, which the stems of its served atlases start with: the
 * path below `sprites/` for a figure's layer (`people/frank/man/body`), the file name for a library.
 */
export function bobSetName(bmd: string): string {
  const name = bmd.replace(/\.bmd$/i, '');
  return name.startsWith(`${CLIP_SPRITES_DIR}/`)
    ? name.slice(CLIP_SPRITES_DIR.length + 1)
    : name.slice(name.lastIndexOf('/') + 1);
}

/** Whether a bob set, or a served atlas stem, is a human body or head, as opposed to an animal or a vehicle. */
export function isHumanBobSet(name: string): boolean {
  return name.startsWith('people/');
}

/** The reference of one layer of a figure (`people/frank/man`): `body`, `shadow` or `head_<name>`. */
export function figureLayerRef(figure: string, layer: string): string {
  return `${CLIP_SPRITES_DIR}/${figure}/${layer}.bmd`;
}

/** The figure and layer {@link figureLayerRef} made `ref` of; undefined for the reference of a library file. */
export function figureLayerOf(ref: string): { readonly figure: string; readonly layer: string } | undefined {
  if (!isFigureLayer(ref)) return undefined;
  const name = bobSetName(ref);
  const cut = name.lastIndexOf('/');
  return { figure: name.slice(0, cut), layer: name.slice(cut + 1) };
}

/** The good piles, one grey bob set recoloured per good. */
export const GOODS_BMD = figureLayerRef('objects/goods', 'body');

/** The signs, flags and markers a player's colour paints. */
export const SIGNS_BMD = figureLayerRef('objects/signs', 'body');

/** The signpost a scout sets up, chosen by the engine and named by no rule. */
export const SIGNPOST_FIGURE = 'objects/signpost';

/** The fish of a swarm, chosen by the engine and named by no rule. */
export const FISH_FIGURE = 'animals/fish';

/** The pieces and icons of the interface. */
export const GUI_WINDOW_FIGURE = 'interface/window';

/** The icons over a settler's head. */
export const GUI_BUBBLES_FIGURE = 'interface/bubbles';

/** The viking homes, which the game also draws in {@link VIKING_HOME_ADDED_PALETTES}. */
export const VIKING_HOME_FIGURE = 'buildings/viking/home';

/** The palettes the game adds to the homes' own, which no rule pairs with them. */
export const VIKING_HOME_ADDED_PALETTES: readonly string[] = ['house02'];

/** Whether a `.bmd` reference names a layer of a figure rather than a library file. */
export function isFigureLayer(bmd: string | undefined): bmd is string {
  return bmd?.startsWith(`${CLIP_SPRITES_DIR}/`) ?? false;
}
