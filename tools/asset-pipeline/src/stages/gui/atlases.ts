import { bobSetName, figureLayerRef, GUI_BUBBLES_FIGURE, GUI_WINDOW_FIGURE } from '@open-northland/data';
import type { Bmd } from '@open-northland/formats/bmd/index';
import { errorMessage } from '../../errors.js';
import { reportMissing } from '../../report.js';
import type { SourceRoots } from '../../roots.js';
import { composeLayer, readFigures } from '../clip-sprites.js';
import { type BobAtlasCatalog, emitIndexedAndPreviewAtlas } from '../content-tree.js';

/** The GUI bob sheets to atlas, each with the palette its RGBA preview is coloured through. */
interface GuiAtlasSource {
  readonly figure: string;
  readonly previewPalette: string;
}

/**
 * The GUI bob sheets. By visual check the window sheet is drawn mostly through `iconsleft` (its order icons
 * use `context`), so that is its best single preview palette; the bubble sheet uses `gui_bubbles`.
 */
const GUI_ATLASES: readonly GuiAtlasSource[] = [
  { figure: GUI_WINDOW_FIGURE, previewPalette: 'iconsleft' },
  { figure: GUI_BUBBLES_FIGURE, previewPalette: 'gui_bubbles' },
];

export interface GuiAtlasResult {
  readonly stem: string;
  /** `loadLayer` stem for the recolourable indexed atlas (`<stem>.indexed`). */
  readonly indexedStem: string;
  /** `loadLayer` stem for the default-coloured RGBA preview (`<stem>.<previewPalette>`). */
  readonly previewStem: string;
  readonly previewPalette: string;
  readonly frames: number;
}

/**
 * Decodes each GUI bob sheet into an indexed atlas plus an RGBA preview atlas under `bobs/`, taking the
 * preview colours from `paletteByName`. A missing sheet or preview palette skips that sheet only.
 */
export async function convertGuiAtlases(
  roots: SourceRoots,
  bobAtlases: BobAtlasCatalog,
  paletteByName: ReadonlyMap<string, Uint8Array>,
): Promise<GuiAtlasResult[]> {
  const done: GuiAtlasResult[] = [];
  const figures = new Map((await readFigures(roots, ['interface'])).map((figure) => [figure.folder, figure]));
  for (const src of GUI_ATLASES) {
    const stem = bobSetName(figureLayerRef(src.figure, 'body'));
    const figure = figures.get(src.figure);
    if (figure === undefined) {
      reportMissing('gui', stem, 'the pack has no such figure');
      continue;
    }
    const bmd: Bmd = composeLayer(figure, 'body');
    const preview = paletteByName.get(src.previewPalette);
    if (preview === undefined) {
      reportMissing('gui', stem, `preview palette "${src.previewPalette}" unavailable`);
      continue;
    }
    let indexedStem: string;
    let previewStem: string;
    let frames: number;
    try {
      ({ indexedStem, previewStem, frames } = await emitIndexedAndPreviewAtlas(
        bobAtlases,
        stem,
        bmd,
        src.previewPalette,
        preview,
      ));
    } catch (err) {
      reportMissing('gui', stem, errorMessage(err));
      continue;
    }
    done.push({
      stem,
      indexedStem,
      previewStem,
      previewPalette: src.previewPalette,
      frames,
    });
  }
  return done;
}
