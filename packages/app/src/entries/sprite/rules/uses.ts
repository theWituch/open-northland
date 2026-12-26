import { sequencesFor } from '@open-northland/content/ir/joins';
import type { BobSeqRow, ContentIr } from '@open-northland/content/ir/rows';
import { figureLayerOf, figureLayerRef } from '@open-northland/data';
import {
  extractBuildingBobs,
  extractBuildingDoors,
  extractBuildingOverlays,
  extractConstructionLayers,
  extractLandscapeGfx,
  extractParticles,
  extractVehicleGraphicsBindings,
  extractVehicles,
  type SourceRef,
} from '@open-northland/formats/ini';
import type { LayerPictures } from '../document/layer-pictures.js';
import { type ClipFrame, clipOf, type SpriteClip, sequenceClips } from './clips.js';
import { type EditorLook, editorTribes, tribeEditorLooks } from './looks.js';
import type { PackRules } from './pack-rules.js';

/** What a rule draws a figure as. */
export type UseKind = 'people' | 'creatures' | 'vehicles' | 'buildings' | 'landscape' | 'effects' | 'other';

/** The open layers a use's clips are cut from. */
export interface UseLayers {
  readonly body: LayerPictures;
  readonly head: LayerPictures | null;
}

/** One way the rules draw a figure. */
export interface SpriteUse {
  /** Unique within the figure, and stable while the rule keeps its name: the URL holds it. */
  readonly key: string;
  readonly label: string;
  readonly kind: UseKind;
  /** The figure's folder below `sprites/`. */
  readonly figure: string;
  /** Its layers drawn as heads, the usual one first. */
  readonly heads: readonly string[];
  /** Whether the rule draws the figure's shadow, where it has one. */
  readonly shadow: boolean;
  /** The palettes the rule names, its usual one first. A settler's are composed from its look instead. */
  readonly palettes: readonly string[];
  readonly look?: EditorLook;
  /** Absent for a use that names no clips. */
  readonly clips?: (layers: UseLayers) => SpriteClip[];
}

const RULES: SourceRef = { file: 'pack', layer: 'mod' };
/** The figure a rule's body reference stands for. */
const figureOf = (bmd: string): string => figureLayerOf(bmd)?.figure ?? bmd;

/** Every use the rules make, by the figure it draws. */
export function spriteUses(rules: PackRules): ReadonlyMap<string, readonly SpriteUse[]> {
  const uses = new Map<string, SpriteUse[]>();
  const add = (use: SpriteUse): void => {
    const held = uses.get(use.figure) ?? [];
    const same = held.filter(({ key }) => key === use.key || key.startsWith(`${use.key}~`)).length;
    held.push(same === 0 ? use : { ...use, key: `${use.key}~${same + 1}` });
    uses.set(use.figure, held);
  };
  for (const use of peopleUses(rules.ir)) add(use);
  for (const use of creatureUses(rules)) add(use);
  for (const use of vehicleUses(rules)) add(use);
  for (const use of buildingUses(rules)) add(use);
  for (const use of landscapeUses(rules)) add(use);
  for (const use of effectUses(rules)) add(use);
  for (const use of remainingUses(rules, uses)) add(use);
  return uses;
}

function peopleUses(ir: ContentIr): SpriteUse[] {
  return editorTribes(ir).flatMap((tribe) =>
    tribeEditorLooks(ir, tribe.id).map((look) => ({
      key: `look-${tribe.id}-${look.job}`,
      label: `${tribe.label} · ${look.label}`,
      kind: 'people' as const,
      figure: look.figure,
      heads: look.heads,
      shadow: true,
      palettes: [look.palette.body],
      look,
      clips: ({ head }: UseLayers) => sequenceClips(sequencesOf(ir, look.figure), head),
    })),
  );
}

function sequencesOf(ir: ContentIr, figure: string): readonly BobSeqRow[] {
  return [...sequencesFor(ir, figureLayerRef(figure, 'body')).values()];
}

function creatureUses({ bindings, ir }: PackRules): SpriteUse[] {
  const seen = new Set<string>();
  return bindings.bindings.flatMap(({ bmd, shadowBmd, paletteName }): SpriteUse[] => {
    const figure = figureOf(bmd);
    if (!figure.startsWith('animals/') || seen.has(`${bmd} ${paletteName}`)) return [];
    seen.add(`${bmd} ${paletteName}`);
    return [
      {
        key: `creature-${paletteName}`,
        label: paletteName,
        kind: 'creatures',
        figure,
        heads: [],
        shadow: shadowBmd !== undefined,
        palettes: [paletteName],
        clips: () => sequenceClips(sequencesOf(ir, figure), null),
      },
    ];
  });
}

function vehicleUses({ tables, vehicles, ir }: PackRules): SpriteUse[] {
  const types = new Map(extractVehicles(vehicles, RULES).map((v) => [v.typeId, v]));
  const tribes = new Map((ir.tribes ?? []).map((t) => [t.typeId, t.name ?? t.id]));
  const seen = new Set<string>();
  return extractVehicleGraphicsBindings(tables.vehicles ?? []).flatMap(
    ({ tribeId, vehicleType, bmd, shadowBmd, paletteName }): SpriteUse[] => {
      const key = `vehicle-${tribeId}-${vehicleType}`;
      if (seen.has(key)) return [];
      seen.add(key);
      const figure = figureOf(bmd);
      return [
        {
          key,
          label: `${tribes.get(tribeId) ?? `tribe ${tribeId}`} · ${types.get(vehicleType)?.id ?? `vehicle ${vehicleType}`}`,
          kind: 'vehicles',
          figure,
          heads: [],
          shadow: shadowBmd !== undefined,
          palettes: [paletteName],
          clips: () => sequenceClips(sequencesOf(ir, figure), null),
        },
      ];
    },
  );
}

function buildingUses({ tables }: PackRules): SpriteUse[] {
  const sections = [...(tables.houses ?? []), ...(tables.mapHouses ?? [])];
  const layers = extractConstructionLayers(sections, RULES);
  const doors = extractBuildingDoors(sections, RULES);
  const overlays = extractBuildingOverlays(sections, RULES);
  const records = new Map<string, ReturnType<typeof extractBuildingBobs>>();
  for (const row of extractBuildingBobs(sections, RULES)) {
    const key = `${row.bmd} ${row.editName ?? ''}`;
    records.set(key, [...(records.get(key) ?? []), row]);
  }
  return [...records.values()].flatMap((rows): SpriteUse[] => {
    const [first] = rows;
    if (first === undefined) return [];
    const { bmd, shadowBmd, editName } = first;
    const palettes = [...new Set(rows.map((row) => row.paletteName))];
    // Each skin repeats the record's rows; the first stands for all.
    const mine = <Row extends { bmd: string; editName?: string | undefined; paletteName: string }>(
      all: readonly Row[],
    ) =>
      all.filter(
        (row) => row.bmd === bmd && row.editName === editName && row.paletteName === first.paletteName,
      );
    const clips = mine(rows)
      .sort((a, b) => a.level - b.level)
      .flatMap(({ level, bobId }): SpriteClip[] => {
        const at = <Row extends { level: number }>(all: readonly Row[]) =>
          all.filter((row) => row.level === level);
        const stages = at(mine(layers))
          .filter((layer) => !layer.upgrade)
          .sort((a, b) => a.stackIdx - b.stackIdx)
          .map(({ bobId: bob, shadowBobId, fromPct, toPct }) => ({
            bob,
            ...(shadowBobId === undefined ? {} : { shadowBob: shadowBobId }),
            fromPct,
            toPct,
          }));
        const stand: ClipFrame = { bob: bobId, ...(stages.length === 0 ? {} : { stages }) };
        const name = `level ${level}`;
        return [
          { label: name, strips: [[stand]] },
          ...at(mine(layers))
            .filter((layer) => layer.upgrade)
            .map((layer) => ({
              label: `${name} upgrade ${layer.stackIdx + 1}`,
              strips: [[{ bob: layer.bobId }]],
            })),
          ...at(mine(doors)).map((door) => ({ label: `${name} open door`, strips: [[{ bob: door.bobId }]] })),
          ...at(mine(overlays)).map((overlay) => ({
            label: `${name} ${overlay.state === 0 ? 'idle' : 'working'}`,
            strips: [overlay.frames.map((bob) => ({ bob }))],
          })),
        ];
      });
    return [
      {
        key: `house-${editName ?? figureOf(bmd)}`,
        label: editName ?? figureOf(bmd),
        kind: 'buildings',
        figure: figureOf(bmd),
        heads: [],
        shadow: shadowBmd !== undefined,
        palettes,
        clips: () => clips,
      },
    ];
  });
}

function landscapeUses({ tables }: PackRules): SpriteUse[] {
  // The editor needs no transitions, whose dangling names fail the whole table.
  const sections = (tables.landscapes ?? []).map((sec) => ({
    ...sec,
    props: sec.props.filter((p) => p.key !== 'GfxTransition'),
  }));
  return extractLandscapeGfx(sections, RULES).flatMap(
    ({ bmd, shadowBmd, paletteName, editName, index, frames }) =>
      bmd === undefined
        ? []
        : [
            {
              key: `landscape-${editName ?? index}`,
              label: editName ?? `landscape ${index}`,
              kind: 'landscape' as const,
              figure: figureOf(bmd),
              heads: [],
              shadow: shadowBmd !== undefined,
              palettes: paletteName === undefined ? [] : [paletteName],
              clips: ({ body }: UseLayers) =>
                frames.flatMap(({ state, bobIds }) => clipOf(`state ${state}`, [bobIds], body)),
            },
          ],
  );
}

function effectUses({ tables }: PackRules): SpriteUse[] {
  return extractParticles(tables.particles ?? [], RULES).flatMap(
    ({ bmd, paletteName, name, frames, valencyIsDirection }) =>
      bmd === undefined
        ? []
        : [
            {
              key: `effect-${name}`,
              label: name,
              kind: 'effects' as const,
              figure: figureOf(bmd),
              heads: [],
              shadow: false,
              palettes: paletteName === undefined ? [] : [paletteName],
              clips: ({ body }: UseLayers) =>
                valencyIsDirection
                  ? clipOf(
                      'flight',
                      frames.map((row) => row.bobIds),
                      body,
                    )
                  : frames.flatMap(({ valency, bobIds }) => clipOf(`state ${valency}`, [bobIds], body)),
            },
          ],
  );
}

/** The palettes something draws a figure in without a record of its own: the engine itself, or a settler
 *  changing jobs. Such a use names no clips. */
function remainingUses(
  { bindings }: PackRules,
  uses: ReadonlyMap<string, readonly SpriteUse[]>,
): SpriteUse[] {
  const seen = new Set<string>();
  return bindings.bindings.flatMap(({ bmd, shadowBmd, paletteName }): SpriteUse[] => {
    const figure = figureOf(bmd);
    const own = uses.get(figure) ?? [];
    // A settler's figure is drawn in palettes composed from its looks, which name no other here.
    const known = own.some((use) => use.look !== undefined || use.palettes.includes(paletteName));
    if (known || seen.has(`${figure} ${paletteName}`)) return [];
    seen.add(`${figure} ${paletteName}`);
    return [
      {
        key: `palette-${paletteName}`,
        label: `in ${paletteName}`,
        kind: 'other',
        figure,
        heads: [],
        shadow: shadowBmd !== undefined,
        palettes: [paletteName],
      },
    ];
  });
}
