# Palettes, bands and shades

**Goal:** understand what a texel's band and shade mean, and see the frame in every palette the
game could give it.

**Open:** `?sprite&source=synthetic&dir=6`

## Bands and shades

Each texel stores a palette index from 0 to 255. The editor reads it as a **band** (index ÷ 16, one
of 16 colour ramps) and a **shade** (index mod 16, its step on the ramp, 0 the darkest and 15 the
brightest). A settler's clothes, skin and hair each use their own bands. The game recolours a band
as a whole: a team colour fills one band, a random recipe another. A texel that keeps its band
therefore follows every recolouring the game does, and its shade keeps its light and shadow.

The swatch grid in the Tools section shows the whole palette: one column per band, one row per
shade, dark at the top. The white square marks the brush. Click a swatch to make it the brush.

## Switch between colour and index view

1. Tap Space, shorter than about 200 ms. The canvas and the swatches switch to the **index view**:
   each band takes a false colour of its own and each shade a brightness, so the bands the frame uses
   stand out even where the palettes give them similar colours.
2. Tap Space again to return to the **colour view**, the game's colours.

![The demo figure in colour and index view, and the swatches in each](images/views.webp)

The readout's second line names the view. Holding Space longer plays the clip instead (see
[Checking the animation](07-animation-checks.md)).

## Set up the palettes

The Palette section chooses the palettes the frame is shown through. Where the game rolls or derives
them per settler, the editor lets you pick one. None of this changes the frame.

1. **body base** and **head base:** the base palettes the body and the head start from. The look's
   own bases are selected when the editor opens.

   ![The same frame on the demo's warm and cool bases](images/bases.webp)

2. **player:** the team colour, from the player colours the game has. `[` and `]` step through them;
   the digit keys `0` to `9` jump to players 0 to 9.

   ![Player colours 0, 1, 4 and 7](images/players.webp)

3. **random:** one of the look's `gfxpaletterandom` recipes, or `(none)`. In the game each settler
   rolls one of them; here you choose. Shift+`[` and Shift+`]` step through them.

   ![The demo worker's three recipes recolour the hair and trousers](images/random-recipes.webp)

4. **armor:** for a soldier, the armor tier whose colours it wears; `(not a soldier)` wears none.

   ![The demo soldier without armor and with tiers 0 and 1](images/armor.webp)

The mouse wheel over any of these lists steps through it.

## See which pixels take the team colour

Hold `C`. Every palette entry that no player colour changes turns dim grey, so only the
team-coloured texels keep their colour. Release `C` to return.

![The demo figure normally and with C held](images/team-highlight.webp)

## Preview the player colours with the wheel

1. Hold Ctrl and turn the wheel over the canvas. Each notch shows the next or previous player colour,
   and the readout says `preview: click or Enter keeps it`.
2. Release Ctrl to return to the colour you had, or click the canvas or press Enter while Ctrl is
   still held to keep the previewed one. That click paints nothing.

![A Ctrl+wheel preview and its readout](images/player-preview.webp)

**Next:** [Painting](05-painting.md)
