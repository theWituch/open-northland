import { readFile } from 'node:fs/promises';
import { figureLayerRef } from '@open-northland/data';
import { iniBytesToSections, type RuleProp, type RuleSection } from '@open-northland/formats/ini';
import { resolveSourceFile, type SourceRoots } from '../roots.js';
import { type Figure, readFigures } from './clip-sprites.js';

/** The folders of `sprites/` whose figures the tables of houses, landscape objects and particles draw. */
const DRAWN_KINDS = ['buildings', 'effects', 'interface', 'objects'] as const;

/** A clip name that draws nothing. */
const NOTHING = '';

interface ClipRange {
  readonly start: number;
  readonly length: number;
}

interface DrawnFigure {
  readonly folder: string;
  readonly castsShadow: boolean;
  readonly clips: ReadonlyMap<string, ClipRange>;
  /** The number of frames in each of its bob sets: an id past them, which draws nothing. */
  readonly length: number;
}

function drawnFigure({ folder, layers, clips }: Figure): DrawnFigure {
  const ranges = new Map<string, ClipRange>();
  let start = 0;
  for (const { name, length } of clips) {
    ranges.set(name, { start, length });
    start += length;
  }
  return { folder, castsShadow: layers.includes('shadow'), clips: ranges, length: start };
}

/** Where the clip names of a line start, by its key. A `list` line names one clip and may pick its frames after it. */
const CLIP_VALUES: ReadonlyMap<
  string,
  { readonly at: number; readonly list?: true; readonly shadowAt?: number }
> = new Map([
  ['GfxBobId', { at: 1 }],
  ['GfxBobConstructionLayer', { at: 2, shadowAt: 3 }],
  ['Gfxdoorbobid', { at: 2 }],
  ['GfxOverlay', { at: 6, list: true }],
  ['GfxFrames', { at: 1, list: true }],
  ['GfxChimneyPoint', { at: 0 }],
  ['gfxframes', { at: 1, list: true }],
]);

/** A `GfxOverlay` line of any other type names no clip. */
const ANIMATED_OVERLAY_TYPE = '4';

/** The key naming the bob sets of a record, by its section in lower case, where only a body is drawn. */
const BODY_KEYS: ReadonlyMap<string, string> = new Map([
  ['gfxchimneys', 'GfxBobLib'],
  ['particel', 'bobmanager'],
]);

/** The lines of one record from its `figure` line on, with the figure's bob sets and frame numbers in them. */
function numbered(figure: DrawnFigure, props: readonly RuleProp[], bodyKey: string | undefined): RuleProp[] {
  const rangeOf = (name: string): ClipRange => {
    const range = figure.clips.get(name);
    if (range === undefined) throw new Error(`rules: ${figure.folder} has no clip "${name}"`);
    return range;
  };
  const firstOf = (name: string): string => String(name === NOTHING ? figure.length : rangeOf(name).start);
  const framesOf = (name: string, picked: readonly string[]): string[] => {
    if (name === NOTHING) return [String(figure.length)];
    const { start, length } = rangeOf(name);
    const frames = picked.length > 0 ? picked.map(Number) : Array.from({ length }, (_, i) => i);
    return frames.map((frame) => {
      if (!(frame >= 0 && frame < length))
        throw new Error(`rules: ${figure.folder}/${name} has no frame ${frame}`);
      return String(start + frame);
    });
  };
  const shadow = figure.castsShadow && !props.some((p) => p.key === 'noshadow');
  return props.flatMap((p): RuleProp[] => {
    if (p.key === 'noshadow') return [];
    if (p.key === 'figure') {
      const layers = shadow && bodyKey === undefined ? ['body', 'shadow'] : ['body'];
      const values = layers.map((layer) => figureLayerRef(figure.folder, layer));
      return [{ key: bodyKey ?? 'GfxBobLibs', values }];
    }
    const place = CLIP_VALUES.get(p.key);
    if (place === undefined || (p.key === 'GfxOverlay' && p.values[1] !== ANIMATED_OVERLAY_TYPE)) return [p];
    const { at, list, shadowAt } = place;
    const name = p.values[at] ?? NOTHING;
    if (list)
      return [{ ...p, values: [...p.values.slice(0, at), ...framesOf(name, p.values.slice(at + 1))] }];
    const values = [...p.values];
    values[at] = firstOf(name);
    if (shadowAt !== undefined) {
      const cast = p.values[shadowAt] ?? NOTHING;
      values[shadowAt] = cast === NOTHING ? '-1' : firstOf(cast);
    }
    return [{ ...p, values }];
  });
}

/** Turns the figure and clip names of `sections` into bob sets and the frame numbers the extractors read. */
export function withFrameNumbers(
  sections: readonly RuleSection[],
  figures: ReadonlyMap<string, DrawnFigure>,
): RuleSection[] {
  return sections.map((section) => {
    const records: RuleProp[][] = [[]];
    for (const p of section.props) {
      if (p.key === 'EditName') records.push([]);
      records.at(-1)?.push(p);
    }
    const props = records.flatMap((record) => {
      const folder = record.find((p) => p.key === 'figure')?.values[0];
      if (folder === undefined) return record;
      const figure = figures.get(folder);
      if (figure === undefined) throw new Error(`rules: no sprites of ${folder}`);
      return numbered(figure, record, BODY_KEYS.get(section.name.toLowerCase()));
    });
    return { ...section, props };
  });
}

/** The figures of one pack, read once: several stages read the same tables. */
const figuresOf = new WeakMap<SourceRoots, Promise<ReadonlyMap<string, DrawnFigure>>>();

/** Every figure a drawn table can name, by its folder. */
function readDrawnFigures(roots: SourceRoots): Promise<ReadonlyMap<string, DrawnFigure>> {
  const known = figuresOf.get(roots);
  if (known !== undefined) return known;
  const figures = readFigures(roots, DRAWN_KINDS).then(
    (found) => new Map(found.map((figure) => [figure.folder, drawnFigure(figure)])),
  );
  figuresOf.set(roots, figures);
  return figures;
}

/** The sections of a table of houses, landscape objects or particles with frame numbers; undefined where it is absent. */
export async function readDrawnTable(
  roots: SourceRoots,
  relPath: string,
): Promise<RuleSection[] | undefined> {
  const path = await resolveSourceFile(roots, relPath);
  if (path === undefined) return undefined;
  return withFrameNumbers(iniBytesToSections(await readFile(path)), await readDrawnFigures(roots));
}
