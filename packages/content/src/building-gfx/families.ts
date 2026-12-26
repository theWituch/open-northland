/**
 * The tree atlas bound to the `resource` kind: the trees in the `tree_yew01` palette of the
 * `[GfxLandscape] "yew 01"` record. It lives in its own frame-id space, so it binds as a per-kind layer.
 * {@link TREE_BOB} is the first frame of {@link TREE_CLIP}, a full-grown yew anchored at its base.
 */
export const TREE_ATLAS = 'objects/trees/body.tree_yew01';
export const TREE_CLIP = 'yew_01/state_3';
export const TREE_BOB = 405;

/** The default building atlas kept as its bob set and palette; {@link HOUSE_ATLAS} is the served stem. */
const HOUSE_BOB_SET = 'buildings/viking/home/body';
const HOUSE_PALETTE = 'house01';

/**
 * The building atlas bound to the `building` kind: the viking home in the `house01` palette. Like the tree
 * it lives in its own frame-id space, so it binds as a per-kind layer. {@link HOUSE_BOB} is the frame of
 * {@link HOUSE_CLIP}, serving only as the render-side default for a look without art.
 */
export const HOUSE_ATLAS = `${HOUSE_BOB_SET}.${HOUSE_PALETTE}`;
export const HOUSE_CLIP = 'level_2/finished';
export const HOUSE_BOB = 7;
/**
 * Render scale for the building kind - native, because the tile pitch is calibrated to the art. Decoded bob
 * sizes differ a lot (well 63×88, home 299×340), so a uniform scale keeps their real relative proportions.
 */
export const BUILDING_SCALE = 1;

/** The `LogicTribeType` of the default building family's skin, and the sheet's base tribe (viking 1). */
export const VIKING_TRIBE = 1;

export const DEFAULT_BUILDING_FAMILY = { bobSet: HOUSE_BOB_SET, paletteName: HOUSE_PALETTE } as const;
