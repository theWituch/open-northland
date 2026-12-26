import { figureLayerRef } from '@open-northland/data';
import type { LandscapeGfxRow } from '../../src/ir/rows.js';

/**
 * Build a synthetic `[GfxLandscape]` IR row for the render-binding tests: the body of `figure` recoloured by
 * `palette`, with the given per-state frame lists. The one place these tests describe a decoded landscape
 * record, so a change to {@link LandscapeGfxRow} or the stem convention lands here.
 */
export function landscapeRow(
  index: number,
  logicType: number,
  palette: string,
  frames: LandscapeGfxRow['frames'],
  figure = 'objects/ground',
  editName?: string,
): LandscapeGfxRow {
  return {
    index,
    logicType,
    bmd: figureLayerRef(figure, 'body'),
    paletteName: palette,
    ...(frames !== undefined ? { frames } : {}),
    ...(editName !== undefined ? { editName } : {}),
  };
}
