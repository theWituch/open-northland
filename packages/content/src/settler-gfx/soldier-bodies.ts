/** The arms a nation keeps a soldier body for, each a figure of its own. */
const ARMS = ['unarmed', 'spear', 'sword', 'broadsword', 'shortbow', 'longbow'];

/** `layout` for the body of each of `nation`'s soldiers, by bob set stem. */
export function soldierBodies<Layout>(nation: string, layout: Layout): Record<string, Layout> {
  return Object.fromEntries(ARMS.map((arm) => [`people/${nation}/soldier_${arm}/body`, layout]));
}
