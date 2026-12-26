# Recolouring whole bands

**Goal:** move every pixel of one band to another at once, in one frame or a whole clip, keeping all
shading.

Use this when a part should take its colour from another band, for example clothes that should follow the
team colour.

1. Press `R` for the recolour tool.
2. Click the swatch of the band to move to. Only its column counts.
3. Hold Shift and click a pixel of the band to move. The band moves in the painted layer of this frame.

![Shift+click on the trousers moves their band to a red one](images/recolour-band-frame.webp)

With Ctrl+Shift+click the band moves in every frame and facing of the clip, as one undo step:

![After Ctrl+Shift+click, the four front frames of the walk all have red trousers](images/recolour-band-clip.webp)

Other clips keep the old band. For a whole figure, choose **every clip as it is stored** and its last clip,
*every clip in turn*, first. A layer at a time: repeat it for each head.

**Next:** [Checking the animation](07-animation-checks.md)
