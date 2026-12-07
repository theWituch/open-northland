import { VIKING_TRIBE } from '@open-northland/content/building-gfx/index';
import { JOB_CIVILIST } from '@open-northland/content/catalog/jobs';
import { INDEXED_CHARACTER_PALETTE } from '@open-northland/content/catalog/roster';
import { bodySequences } from '@open-northland/content/ir/joins';
import type { ContentIr } from '@open-northland/content/ir/rows';
import { humanPaletteBook } from '@open-northland/content/sprite-sheet/human-palettes';
import { HumanPalettes } from '@open-northland/data';
import { buildGalleryClips } from '../../anim/cells.js';
import { characterStem } from '../../anim/characters.js';
import { loadEditableLayer } from '../editable-layer.js';
import type { EditorSource } from './editor-source.js';
import { editorTribes, tribeEditorLooks } from './looks.js';

/**
 * The generated content's human looks, or why it cannot serve the editor: no human palettes or no
 * human `[jobbasegraphics]` record.
 */
export function servedEditorSource(ir: ContentIr | null): EditorSource | { readonly unavailable: string } {
  const book = humanPaletteBook(ir);
  const lane = HumanPalettes.safeParse(ir?.humanPalettes);
  if (book === undefined || !lane.success) return { unavailable: 'No human palette data is served.' };
  const tribes = editorTribes(ir);
  if (tribes.length === 0) return { unavailable: 'No human [jobbasegraphics] look is served.' };
  return {
    kind: 'served',
    tribes,
    defaults: { tribe: VIKING_TRIBE, look: JOB_CIVILIST },
    book,
    bases: Object.keys(lane.data.bases),
    armorTiers: lane.data.armorRecipes.length,
    looksOf: (tribe) => tribeEditorLooks(ir, tribe),
    stemOf: (bmd) => characterStem(bmd, INDEXED_CHARACTER_PALETTE),
    loadLayer: loadEditableLayer,
    // The body's own [bobseq] table, or the one covering its frames.
    clipsOf: (look, body, head) =>
      buildGalleryClips([...bodySequences(ir, look.bodyBmd, body.atlas).values()], head?.atlas),
  };
}
