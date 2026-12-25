# Palettes, bands and shades

**Goal:** understand what a pixel's band and shade mean, and see the sprite in every palette the game
could give it.

## Bands and shades

Each pixel stores a palette index from 0 to 255. The editor reads it as a **band** (index ÷ 16, one of 16
colour ramps) and a **shade** (index mod 16, its step on the ramp). The game recolours a settler by whole
bands: a team colour fills one, a random recipe another. A pixel that keeps its band follows every
recolouring, and its shade keeps its light and shadow. Not every palette is arranged in ramps: in a
landscape or interface palette, neighbouring entries can be unrelated colours.

The swatches in the Tools section show the whole palette: one column per band, one row per shade. The
white square marks the brush. Click a swatch to make it the brush.

## Switch between colour and index view

Tap Space, shorter than about 200 ms. In the **index view** each band takes a colour of its own and each
shade a brightness, so the bands stand out even where the palette gives them similar colours. Tap Space
again to return to the **colour view**. Holding Space longer plays the clip instead.

![The demo figure in colour and index view, and the swatches in each](images/views.webp)

## Choose the palette

The **palette** list marks the palettes the rules give this use with ★. The others are every palette the
pack names; `(a guess)` marks the one the editor chose for a library no rule colours. None of this changes
the frame.

For settlers the entry **settler colours** composes the palette as the game does, from these lists:

1. **body base** and **head base:** the palettes the body and the head start from.

   ![The same frame on the demo's warm and cool bases](images/bases.webp)

2. **player:** the team colour. `[` and `]` step through them; `0` to `9` jump to players 0 to 9.

   ![Player colours 0, 1, 4 and 7](images/players.webp)

3. **random:** one of the recipes the game rolls for each settler of this look, or `(none)`. Shift+`[` and
   Shift+`]` step through them.

   ![The demo worker's three recipes recolour the hair and trousers](images/random-recipes.webp)

4. **armor:** for a soldier, the armor tier whose colours it wears.

   ![The demo soldier without armor and with tiers 2 and 4](images/armor.webp)

The game also recolours the load some settlers carry. The editor shows the load in the colours the frame
stores.

## See which pixels take the team colour

Hold `C`. Every palette entry that no player colour changes turns dim grey.

![The demo figure normally and with C held](images/team-highlight.webp)

## Preview the player colours with the wheel

Hold Ctrl and turn the wheel over the canvas. Release Ctrl to return to the colour you had, or click the
canvas or press Enter while Ctrl is held to keep the previewed one. That click paints nothing.

**Next:** [Painting](05-painting.md)
