import { bobSetName, figureLayerRef, SIGNPOST_FIGURE } from '@open-northland/data';
import { playerPaletteAtlasStem } from './ir/joins.js';

const GUIDEPOST_BOB_SET = bobSetName(figureLayerRef(SIGNPOST_FIGURE, 'body'));

/** The scout's guidepost atlases: bobs 0..17 the direction board in ~20° angular steps around the post top
 *  (the clip `board`), bob 18 the post (`post`). Each owner draws its own `player_NN` bake, baked rather than
 *  indexed+LUT so the bob's graded edge alpha survives; the `bridge01` bake is the single-colour
 *  fallback. */
export const GUIDEPOST_ATLAS_BAKED = `${GUIDEPOST_BOB_SET}.bridge01`;
export const guidepostPlayerAtlas = (player: number): string =>
  playerPaletteAtlasStem(GUIDEPOST_BOB_SET, player);
export const GUIDEPOST_POST_BOB = 18;
export const GUIDEPOST_BOARD_BOBS: readonly number[] = Array.from({ length: 18 }, (_, i) => i);
