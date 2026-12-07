import { HumanPaletteBook } from '@open-northland/render';
import { editableLayerFrom, type IndexedSheet } from '../../editable-layer.js';
import type { EditorSource } from '../editor-source.js';
import type { EditorLook } from '../looks.js';
import { DEMO_CLIPS, DEMO_HEADS, demoSheets } from './figure.js';
import { DEMO_BASES, DEMO_RANDOM, demoHumanPalettes } from './palettes.js';

const DEMO_TRIBE = 1;
const BODY_BMD = 'demo_body';
const headBmd = (head: string): string => `demo_head_${head}`;
/** Kept edits of the demo atlases are keyed apart from every served stem. */
const STEM_PREFIX = 'synthetic/';

const DEMO_LOOKS: readonly EditorLook[] = [
  look(1, 'demo worker', false, DEMO_RANDOM),
  look(2, 'demo woman', true, ['demo_red', 'demo_blond']),
  look(3, 'demo soldier', false, []),
];

function look(job: number, name: string, female: boolean, random: readonly string[]): EditorLook {
  return {
    job,
    jobs: [job],
    label: `${name} ${job} · ${BODY_BMD}`,
    bodyBmd: BODY_BMD,
    headBmds: DEMO_HEADS.map(headBmd),
    palette: { body: DEMO_BASES[0], head: DEMO_BASES[0], random },
    female,
  };
}

/**
 * The project's own demo figure and palettes, with no original material: the editor's content where
 * none is served, and the one its documentation screenshots show (`?sprite&source=synthetic`).
 */
export function syntheticEditorSource(): EditorSource {
  const lane = demoHumanPalettes();
  const sheets = demoSheets();
  const byStem = new Map<string, IndexedSheet>([[`${STEM_PREFIX}${BODY_BMD}`, sheets.body]]);
  for (const head of DEMO_HEADS) byStem.set(`${STEM_PREFIX}${headBmd(head)}`, sheets.heads[head]);
  return {
    kind: 'synthetic',
    tribes: [{ id: DEMO_TRIBE, label: 'demo tribe' }],
    defaults: { tribe: DEMO_TRIBE, look: 1 },
    book: new HumanPaletteBook(lane, DEMO_BASES[0]),
    bases: [...DEMO_BASES],
    armorTiers: lane.armorRecipes.length,
    looksOf: (tribe) => (tribe === DEMO_TRIBE ? DEMO_LOOKS : []),
    stemOf: (bmd) => `${STEM_PREFIX}${bmd}`,
    loadLayer: async (stem) => {
      const sheet = byStem.get(stem);
      return sheet === undefined ? null : editableLayerFrom(stem, sheet);
    },
    clipsOf: () => [...DEMO_CLIPS],
  };
}
