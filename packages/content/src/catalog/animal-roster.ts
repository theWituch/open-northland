/**
 * The animal body-look table: which figure in which recolour draws each animal tribe. Transcribed from the
 * `Data/engine2d/inis/animals/jobgraphics.ini` adult records (`logicjob 49`, `figure`, `gfxpalettebody`),
 * keyed by `logictribe`, which is the IR `tribes.typeId`. The baby records are not transcribed.
 */

export interface AnimalLook {
  /** The bob set of the figure's body (`animals/bear/body`). */
  readonly body: string;
  /** The recolour, lowercased to the served stem casing (the source writes `LION01`). */
  readonly palette: string;
}

const look = (animal: string, palette: string): AnimalLook => ({ body: `animals/${animal}/body`, palette });

/** The served atlas stem of an animal's body (`animals/bear/body.bear01`). */
export const animalBodyStem = ({ body, palette }: AnimalLook): string => `${body}.${palette}`;

/** The served stem of an animal's cast-shadow atlas, one for every recolour. */
export const animalShadowStem = ({ body }: AnimalLook): string => `${body.replace(/body$/, 'shadow')}.shadow`;

/**
 * Adult animal tribe id to its look. A tribe absent here has no `jobgraphics` adult record or no usable
 * body, and stays unbound. The reuse of a figure or a recolour is the source's own.
 */
export const ANIMAL_LOOK_BY_TRIBE: ReadonlyMap<number, AnimalLook> = new Map([
  [8, look('bear', 'bear01')], // bears
  [9, look('boar', 'deer01')], // boars
  [10, look('bull', 'cattle01')], // cattle
  [11, look('stag', 'deer01')], // stags
  [12, look('doe', 'deer01')], // deer
  [13, look('dog', 'house01')], // dogs
  [14, look('goat', 'deer01')], // goats
  [16, look('rabbit', 'house01')], // hares (the baby record also lists deer01 under a duplicated key; adult is house01)
  [17, look('rabbit', 'house01')], // rabbits
  [18, look('bear', 'chicken01')], // evil_hares (the polar bear: bear clips, white recolour)
  [19, look('sheep', 'house01')], // sheep
  [20, look('wolf', 'wolves01')], // wolves
  [21, look('camel', 'bear01')], // camels
  [25, look('lion', 'lion01')], // lions
  [26, look('lioness', 'lion01')], // lionesses
  [27, look('bull', 'house01')], // sparrows
  [28, look('bull', 'house01')], // ravens
  [29, look('bull', 'house01')], // parrots
  [30, look('chicken', 'chicken01')], // chicken
  [31, look('duck', 'house01')], // ducks
  [34, look('bull', 'house01')], // bees
  [36, look('bull', 'house01')], // mosquitos
]);

/**
 * The ambient species' looks, from the same `jobgraphics.ini` adult records: a species the sim never
 * admits whose figure plays one swarm loop. Butterflies (tribe 35) alone.
 */
export const AMBIENT_LOOK_BY_TRIBE: ReadonlyMap<number, AnimalLook> = new Map([
  [35, look('butterfly', 'butterfly01')],
]);
