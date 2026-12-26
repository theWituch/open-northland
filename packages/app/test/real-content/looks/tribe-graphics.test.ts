import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { bindLookArt, lookPages, lookRows, lookSources } from '@open-northland/content/building-gfx/index';
import type { WorldTribes } from '@open-northland/content/catalog/civilizations';
import { servedShadowStem } from '@open-northland/content/ir/joins';
import type { ContentIr } from '@open-northland/content/ir/rows';
import {
  ADULT_CHARACTER_BY_JOB,
  CHARACTER_SPEC_ENTRIES,
  HERO_LOOK_JOBS,
  tribeLooks,
} from '@open-northland/content/settler-gfx/index';
import { defaultLook, figureLayerRef } from '@open-northland/data';
import { describe, expect, it } from 'vitest';
import {
  contentDir,
  hasRealIr,
  loadContentUnderTest,
  rawIrUnderTest,
  servedAtlasExists,
} from '../helpers.js';

/**
 * Pins that every civilization the content describes can actually be drawn: each one resolves a body and
 * heads for every character look, and every building page its bobs name is decoded on disk. Without this
 * a tribe silently falls back to the viking art it was supposed to replace.
 */

/** The `TRIBE_TYPE_HUMAN_*` civilizations of `logicdefines.inc`: viking, frank, byzantine, saracen,
 *  egypt. Viking leads, as the base tribe of a world fielding them all. */
const CIVILIZATIONS: WorldTribes = [1, 2, 3, 4, 7];

/** The viking home and farm `[GfxHouse]` `LogicType`s. */
const VIKING_HOME = 6;
const VIKING_FARM = 12;

/** The byzantine homes of the first three tiers, which the terracotta variant draws as its own line. */
const HOME_TIER_1 = 3;
const HOME_TIER_2 = 4;
const HOME_TIER_3 = 5;

/** The building sets of the civilizations, by their content ids. */
const NATION_SETS = ['viking', 'frank', 'byzantine', 'saracen', 'egypt'];

/** The recolourable atlas variant the human palette LUT is read through - what the game loads. */
const INDEXED = 'indexed';

function bobsDir(): string {
  return resolve(contentDir(), 'bobs');
}

/** The one figure drawn without a shadow, Santa. */
const SHADOWLESS_FIGURE = 'people/frank/santa';

describe.runIf(hasRealIr())('every civilization is drawable', () => {
  it('extracts a [jobbasegraphics] record for each civilization', () => {
    const ir = rawIrUnderTest() as ContentIr;
    for (const tribe of CIVILIZATIONS) {
      const rows = (ir.jobGraphics ?? []).filter((r) => r.tribe === tribe);
      expect(rows.length, `tribe ${tribe} has no jobGraphics rows`).toBeGreaterThan(0);
    }
  });

  it('resolves a decoded body for every character look of every civilization', () => {
    const ir = rawIrUnderTest() as ContentIr;
    if (!existsSync(bobsDir())) return;
    for (const tribe of CIVILIZATIONS) {
      const looks = tribeLooks(ir, tribe);
      for (const [specId] of CHARACTER_SPEC_ENTRIES) {
        const chain = looks.get(specId) ?? [];
        expect(chain.length, `tribe ${tribe} look '${specId}' resolves no record`).toBeGreaterThan(0);
        // The loader takes the first look whose body decoded; at least one of the chain must exist,
        // else that job draws the base tribe's body instead of this civilization's.
        const drawn = chain.find((look) => servedAtlasExists(`${look.bodyBmd}.${INDEXED}`));
        expect(drawn, `tribe ${tribe} look '${specId}' has no decoded body`).toBeDefined();
        for (const head of drawn?.headBmds ?? []) {
          expect(servedAtlasExists(`${head}.${INDEXED}`), `tribe ${tribe} '${specId}' head ${head}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('keeps every explicitly authored hero on its own decoded body', () => {
    const ir = rawIrUnderTest() as ContentIr;
    if (!existsSync(bobsDir())) return;
    const rows = (ir.jobGraphics ?? []).filter((row) => HERO_LOOK_JOBS.includes(row.job));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const specId = ADULT_CHARACTER_BY_JOB[row.job];
      const exact = specId === undefined ? undefined : tribeLooks(ir, row.tribe).get(specId)?.[0];
      expect(exact?.job, `tribe ${row.tribe} hero ${row.job} did not win its look chain`).toBe(row.job);
      expect(
        servedAtlasExists(`${exact?.bodyBmd}.${INDEXED}`),
        `hero body ${exact?.bodyBmd} is not decoded`,
      ).toBe(true);
    }
  });

  it('names and decodes a cast-shadow twin for every character body', () => {
    // The render side looks a character's silhouette up by the body's own bob id, and an id the twin
    // leaves empty draws no shadow at all. What must hold is that the set each record names is actually
    // decoded, else that civilization's settlers silently draw shadow-less.
    const ir = rawIrUnderTest() as ContentIr;
    if (!existsSync(bobsDir())) return;
    const rows = ir.jobGraphics ?? [];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      // The stem comes from the app's own join, so a renamed shadow atlas fails here too.
      const stem = servedShadowStem(row.shadowBody);
      if (row.body === figureLayerRef(SHADOWLESS_FIGURE, 'body')) {
        expect(stem).toBeUndefined();
        continue;
      }
      expect(stem, `tribe ${row.tribe} job ${row.job} names no shadow set`).toBeDefined();
      if (stem === undefined) continue;
      expect(servedAtlasExists(stem), `shadow set ${stem} is not decoded`).toBe(true);
    }
  });

  it('names no clip of a figure that no figure of its kind has', () => {
    const ir = rawIrUnderTest() as ContentIr;
    const clips = new Set(
      (ir.bobSequences ?? []).flatMap((set) => (set.sequences ?? []).map(({ name }) => name)),
    );
    for (const tribe of CIVILIZATIONS) {
      const named = [...(ir.gfxAtomics ?? []), ...(ir.gfxWalkAtomics ?? [])].flatMap((row) =>
        row.tribe === tribe ? [row.bodySeq, row.headSeq].filter((name) => name !== undefined) : [],
      );
      expect(named.length, `tribe ${tribe} names no clip`).toBeGreaterThan(0);
      expect(
        named.filter((name) => !clips.has(name)),
        `tribe ${tribe}`,
      ).toEqual([]);
    }
  });

  it('decodes every building page a look draws from', async () => {
    const ir = rawIrUnderTest() as ContentIr;
    if (!existsSync(bobsDir())) return;
    const { content } = (await loadContentUnderTest()).merge;
    const pages = new Set<string>();
    for (const source of lookSources(content, ir)) {
      if (source !== undefined) for (const page of lookPages(lookRows(ir, source))) pages.add(page);
    }
    expect(pages.size).toBeGreaterThan(0);
    for (const page of pages) expect(servedAtlasExists(page), `building page ${page}`).toBe(true);
  });

  it("binds every look of a civilization's set a body of its own record", async () => {
    const ir = rawIrUnderTest() as ContentIr;
    const { content } = (await loadContentUnderTest()).merge;
    const sources = lookSources(content, ir);
    for (const [id, look] of content.buildingLooks.entries()) {
      if (!NATION_SETS.includes(look.set)) continue;
      const source = sources[id];
      expect(source?.record, `look ${id}`).toEqual(look.record);
      if (source === undefined) continue;
      const rows = lookRows(ir, source);
      const art = bindLookArt(rows, source, lookPages(rows));
      const bodies = art.stages.flatMap((stage) => stage.bodies);
      expect(bodies.length, `look ${id} (${look.record.editName}) binds no body`).toBeGreaterThan(0);
    }
  });

  it('draws a look listing two palettes in either skin', async () => {
    // The viking farm lists `GfxPalette "house01" "house02"`; the viking home lists only `house01`.
    const ir = rawIrUnderTest() as ContentIr;
    const { content } = (await loadContentUnderTest()).merge;
    const sources = lookSources(content, ir);
    const skinsOf = (typeId: number) => {
      const pair = [...content.buildingLooks.entries()]
        .filter(([, look]) => look.set === 'viking' && look.typeId === typeId)
        .map(([id, look]) => ({ id, mapOnly: look.mapOnly }));
      const id = defaultLook(pair)?.id;
      const source = id === undefined ? undefined : sources[id];
      if (source === undefined) throw new Error(`no viking look of type ${typeId}`);
      const rows = lookRows(ir, source);
      return bindLookArt(rows, source, lookPages(rows)).stages.at(-1)?.bodies ?? [];
    };
    const [house01, house02] = skinsOf(VIKING_FARM);
    expect(house01).toMatchObject({ layer: 'buildings/viking/farm/body.house01' });
    expect(house02).toEqual({ ...Object(house01), layer: 'buildings/viking/farm/body.house02' });
    const home = skinsOf(VIKING_HOME);
    expect(home).toHaveLength(1);
    expect(typeof home[0]).toBe('number');
  });

  it('rises the byzantine terracotta house through its own line, not the default homes', async () => {
    const ir = rawIrUnderTest() as ContentIr;
    const { content } = (await loadContentUnderTest()).merge;
    const sources = lookSources(content, ir);
    const terracotta = (typeId: number): number => {
      const id = content.buildingLooks.findIndex(
        (look) => look.set === 'byzantine' && look.typeId === typeId && look.variant === 'terracotta',
      );
      if (id < 0) throw new Error(`no terracotta look of type ${typeId}`);
      return id;
    };
    // Past its own tiers the line joins the set's default homes.
    expect(sources[terracotta(HOME_TIER_1)]?.upgrades).toMatchObject({
      [HOME_TIER_2]: terracotta(HOME_TIER_2),
      [HOME_TIER_3]: terracotta(HOME_TIER_3),
    });
  });
});
