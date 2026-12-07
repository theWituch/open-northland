import {
  type CharacterPalette,
  createHumanPaletteColours,
  createHumanPaletteIdentity,
  type HumanPaletteBook,
  type HumanPaletteColours,
} from '@open-northland/render';

/**
 * The palettes the edited character draws through, chosen explicitly where the game rolls or derives
 * them: the two bases, the player colour, one `gfxpaletterandom` recipe and a soldier's armor tier.
 */
export interface PaletteSetup {
  readonly bodyBase: string;
  readonly headBase: string;
  readonly player: number;
  readonly female: boolean;
  /** The recipe applied in place of the game's roll; null applies none. */
  readonly random: string | null;
  /** The worn armor tier; null wears none. */
  readonly armorTier: number | null;
}

/** The seed every recipe's band rolls derive from, fixed so a reload composes the same palettes. */
const EDITOR_SEED = 1;

export function defaultPaletteSetup(look: CharacterPalette, female: boolean): PaletteSetup {
  return {
    bodyBase: look.body,
    headBase: look.head,
    player: 0,
    female,
    random: look.random[0] ?? null,
    armorTier: null,
  };
}

/** Compose `setup` over `look`: a single-recipe random list makes the game's roll pick that recipe. */
export function composePaletteSetup(
  book: HumanPaletteBook,
  look: CharacterPalette,
  setup: PaletteSetup,
): HumanPaletteColours {
  const identity = createHumanPaletteIdentity({
    ...look,
    body: setup.bodyBase,
    head: setup.headBase,
    random: setup.random === null ? [] : [setup.random],
  });
  identity.player = setup.player;
  identity.female = setup.female;
  identity.seed = EDITOR_SEED;
  if (setup.armorTier !== null) identity.armorTier = setup.armorTier;
  const out = createHumanPaletteColours();
  book.compose(identity, out);
  return out;
}
