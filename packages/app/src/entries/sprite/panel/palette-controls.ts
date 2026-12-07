import type { PaletteSetup } from '../palette-setup.js';
import { type SelectOption, selectRow } from './controls.js';

const NONE = '';

export interface PaletteChoices {
  readonly bases: readonly string[];
  readonly players: readonly string[];
  /** The look's `gfxpaletterandom` recipes. */
  readonly random: readonly string[];
  /** The `human_armor_NNN` tiers. */
  readonly armorTiers: number;
}

/**
 * The palette setup's selectors; every change hands the whole new setup to `onChange`. The returned
 * function shows a setup changed elsewhere (the player and random keys).
 */
export function mountPaletteControls(
  parent: HTMLElement,
  choices: PaletteChoices,
  setup: PaletteSetup,
  onChange: (setup: PaletteSetup) => void,
): (setup: PaletteSetup) => void {
  let current = setup;
  const change = (next: Partial<PaletteSetup>): void => {
    current = { ...current, ...next };
    onChange(current);
  };
  const bases = choices.bases.map(plain);
  const body = selectRow('body base', bases, current.bodyBase, (bodyBase) => change({ bodyBase }));
  const head = selectRow('head base', bases, current.headBase, (headBase) => change({ headBase }));
  const player = selectRow(
    'player',
    choices.players.map((label, i) => ({ value: String(i), label: `${i} ${label}` })),
    String(current.player),
    (p) => change({ player: Number(p) }),
  );
  const random = selectRow(
    'random',
    [{ value: NONE, label: '(none)' }, ...choices.random.map(plain)],
    current.random ?? NONE,
    (r) => change({ random: r === NONE ? null : r }),
  );
  const armor = selectRow(
    'armor',
    [
      { value: NONE, label: '(not a soldier)' },
      ...Array.from({ length: choices.armorTiers }, (_, t) => ({ value: String(t), label: `tier ${t}` })),
    ],
    current.armorTier === null ? NONE : String(current.armorTier),
    (a) => change({ armorTier: a === NONE ? null : Number(a) }),
  );
  parent.append(body.row, head.row, player.row, random.row, armor.row);
  return (next) => {
    current = next;
    body.select.value = next.bodyBase;
    head.select.value = next.headBase;
    player.select.value = String(next.player);
    random.select.value = next.random ?? NONE;
    armor.select.value = next.armorTier === null ? NONE : String(next.armorTier);
  };
}

function plain(value: string): SelectOption {
  return { value, label: value };
}
