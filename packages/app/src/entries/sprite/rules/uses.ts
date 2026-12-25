import { bodySequences } from '@open-northland/content/ir/joins';
import type { BobSeqRow, ContentIr } from '@open-northland/content/ir/rows';
import { baseOnlyHouseRecords } from '@open-northland/formats/graphics-bindings';
import {
  extractBuildingBobs,
  extractBuildingDoors,
  extractBuildingOverlays,
  extractConstructionLayers,
  extractLandscapeGfx,
  extractParticles,
  extractRawFrameAtomics,
  extractRawFrameGaits,
  extractVehicleGraphicsBindings,
  extractVehicles,
  type SourceRef,
} from '@open-northland/formats/ini';
import type { LibraryDocument } from '../document/library-document.js';
import {
  atlasOf,
  type ClipFrame,
  clipOf,
  type SpriteClip,
  sequenceClips,
  wholeLibraryClip,
} from './clips.js';
import { type EditorLook, editorTribes, tribeEditorLooks } from './looks.js';
import type { PackRules } from './pack-rules.js';

/** What the rules draw a library for; also the heading it is listed under. */
export type UseKind = 'people' | 'creatures' | 'vehicles' | 'buildings' | 'landscape' | 'effects' | 'other';

/** The open libraries a use's clips are cut from. */
export interface UseLibraries {
  readonly body: LibraryDocument;
  readonly head: LibraryDocument | null;
}

/** One way the rules draw a library. Libraries are named by {@link libraryKey}. */
export interface SpriteUse {
  /** Unique within the library, and stable while the rule keeps its name: the URL holds it. */
  readonly key: string;
  readonly label: string;
  readonly kind: UseKind;
  readonly body: string;
  readonly heads: readonly string[];
  readonly shadow?: string;
  /** The palettes the rule names, its usual one first. A settler's are composed from its look instead. */
  readonly palettes: readonly string[];
  readonly look?: EditorLook;
  clips(libraries: UseLibraries): SpriteClip[];
}

/** A library's path as rules compare it. */
export const libraryKey = (path: string): string => path.toLowerCase();

const RULES: SourceRef = { file: 'pack', layer: 'mod' };
/** Looks and sequences name a library by its bare file name. */
const stemOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.bmd$/, '');

/** Every use the rules make, by the library it draws; heads and shadows count as drawn. */
export function spriteUses(rules: PackRules): ReadonlyMap<string, readonly SpriteUse[]> {
  const uses = new Map<string, SpriteUse[]>();
  const add = (use: SpriteUse): void => {
    const shadow = use.shadow === undefined ? [] : [use.shadow];
    for (const library of new Set([use.body, ...use.heads, ...shadow])) {
      const held = uses.get(library) ?? [];
      const same = held.filter(({ key }) => key === use.key || key.startsWith(`${use.key}~`)).length;
      held.push(same === 0 ? use : { ...use, key: `${use.key}~${same + 1}` });
      uses.set(library, held);
    }
  };
  for (const use of peopleUses(rules.ir, rules.ir)) add(use);
  for (const use of peopleUses({ ...rules.ir, jobGraphics: rules.replacedLooks }, rules.ir)) {
    // Only what no living look shows is worth another entry.
    if ([use.body, ...use.heads].some((library) => !uses.has(library))) {
      add({ ...use, key: `replaced-${use.key}`, label: `${use.label} (replaced)` });
    }
  }
  for (const use of creatureUses(rules)) add(use);
  for (const use of vehicleUses(rules)) add(use);
  for (const use of buildingUses(rules)) add(use);
  for (const use of landscapeUses(rules)) add(use);
  for (const use of effectUses(rules)) add(use);
  for (const use of remainingUses(rules, uses)) add(use);
  return uses;
}

/** The looks of `looks`, their clips joined over all of `ir`. */
function peopleUses(looks: ContentIr, ir: ContentIr): SpriteUse[] {
  const paths = new Map<string, string>();
  const shadows = new Map<string, string>();
  for (const row of looks.jobGraphics ?? []) {
    for (const path of [row.body, ...row.heads]) paths.set(stemOf(path), path);
    if (row.shadowBody !== undefined) shadows.set(stemOf(row.body), row.shadowBody);
  }
  const pathOf = (stem: string): string[] => {
    const path = paths.get(stem);
    return path === undefined ? [] : [path];
  };
  return editorTribes(looks).flatMap((tribe) =>
    tribeEditorLooks(looks, tribe.id).flatMap((look): SpriteUse[] => {
      const [body] = pathOf(look.bodyBmd);
      if (body === undefined) return [];
      const shadow = shadows.get(look.bodyBmd);
      return [
        {
          key: `look-${tribe.id}-${look.job}`,
          label: `${tribe.label} · ${look.label}`,
          kind: 'people',
          body,
          heads: look.headBmds.flatMap(pathOf),
          ...(shadow === undefined ? {} : { shadow }),
          palettes: [look.palette.body],
          look,
          clips: ({ body: library, head }) =>
            sequenceClips([...bodySequences(ir, look.bodyBmd, atlasOf(library)).values()], head),
        },
      ];
    }),
  );
}

function sequencesOf(ir: ContentIr, body: string): readonly BobSeqRow[] {
  const file = `${stemOf(body)}.bmd`;
  return (ir.bobSequences ?? []).filter((set) => set.imagelib === file).flatMap((set) => set.sequences ?? []);
}

function creatureUses({ tables, bindings, ir }: PackRules): SpriteUse[] {
  const animals = new Set(
    (tables.animals ?? []).flatMap((sec) => sec.props.flatMap((p) => p.values)).map(stemOfRule),
  );
  const seen = new Set<string>();
  const uses: SpriteUse[] = [];
  for (const { bmd, shadowBmd, paletteName } of bindings.bindings) {
    if (!animals.has(stemOf(bmd)) || seen.has(`${bmd} ${paletteName}`)) continue;
    seen.add(`${bmd} ${paletteName}`);
    uses.push({
      key: `creature-${paletteName}`,
      label: paletteName,
      kind: 'creatures',
      body: bmd,
      heads: [],
      ...(shadowBmd === undefined ? {} : { shadow: shadowBmd }),
      palettes: [paletteName],
      clips: () => sequenceClips(sequencesOf(ir, bmd), null),
    });
  }
  return uses;
}

/** A path as a rule spells it, back slashes and capitals included. */
const stemOfRule = (value: string): string => stemOf(value.replaceAll('\\', '/').toLowerCase());

function vehicleUses({ tables, vehicles, animations, ir }: PackRules): SpriteUse[] {
  const types = new Map(extractVehicles(vehicles, RULES).map((v) => [v.typeId, v]));
  const tribes = new Map((ir.tribes ?? []).map((t) => [t.typeId, t.name ?? t.id]));
  const raw = [
    ...extractRawFrameAtomics(animations).map((row) => ({ ...row, label: `action ${row.action}` })),
    ...extractRawFrameGaits(animations).map((row) => ({ ...row, label: `ride, good ${row.goodType}` })),
  ];
  const seen = new Set<string>();
  return [
    ...extractVehicleGraphicsBindings(tables.vehicles ?? []),
    ...extractVehicleGraphicsBindings(tables.baseVehicles ?? []),
  ].flatMap(({ tribeId, vehicleType, bmd, shadowBmd, paletteName }): SpriteUse[] => {
    const key = `vehicle-${tribeId}-${vehicleType}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const type = types.get(vehicleType);
    const own = raw.filter((row) => row.tribe === tribeId && row.job === type?.jobId);
    return [
      {
        key,
        label: `${tribes.get(tribeId) ?? `tribe ${tribeId}`} · ${type?.id ?? `vehicle ${vehicleType}`}`,
        kind: 'vehicles',
        body: bmd,
        heads: [],
        ...(shadowBmd === undefined ? {} : { shadow: shadowBmd }),
        palettes: [paletteName],
        clips: ({ body }) => [
          ...own.flatMap((row) => clipOf(row.label, row.dirFrames, body)),
          ...sequenceClips(sequencesOf(ir, bmd), null),
        ],
      },
    ];
  });
}

function buildingUses({ tables }: PackRules): SpriteUse[] {
  const houses = tables.houses ?? [];
  const sections = [...houses, ...baseOnlyHouseRecords(tables.baseHouses ?? [], houses)];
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
        key: `house-${editName ?? stemOf(bmd)}`,
        label: editName ?? stemOf(bmd),
        kind: 'buildings',
        body: bmd,
        heads: [],
        ...(shadowBmd === undefined ? {} : { shadow: shadowBmd }),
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
              body: bmd,
              heads: [],
              ...(shadowBmd === undefined ? {} : { shadow: shadowBmd }),
              palettes: paletteName === undefined ? [] : [paletteName],
              clips: ({ body }: UseLibraries) =>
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
              body: bmd,
              heads: [],
              palettes: paletteName === undefined ? [] : [paletteName],
              clips: ({ body }: UseLibraries) =>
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

/** The palettes something draws a library in without a record of its own: the engine itself, or a settler
 *  changing jobs. Such a library shows by id. */
function remainingUses(
  { bindings }: PackRules,
  uses: ReadonlyMap<string, readonly SpriteUse[]>,
): SpriteUse[] {
  const seen = new Set<string>();
  return bindings.bindings.flatMap(({ bmd, shadowBmd, paletteName }): SpriteUse[] => {
    const known = uses.get(bmd)?.some((use) => use.palettes.includes(paletteName)) === true;
    // A settler's library is drawn in palettes composed from its looks, which name no other here.
    const composed = uses.get(bmd)?.some((use) => use.look !== undefined) === true;
    if (known || composed || seen.has(`${bmd} ${paletteName}`)) return [];
    seen.add(`${bmd} ${paletteName}`);
    return [
      {
        key: `palette-${paletteName}`,
        label: `in ${paletteName}`,
        kind: 'other',
        body: bmd,
        heads: [],
        ...(shadowBmd === undefined ? {} : { shadow: shadowBmd }),
        palettes: [paletteName],
        clips: ({ body }) => [wholeLibraryClip(body)],
      },
    ];
  });
}
