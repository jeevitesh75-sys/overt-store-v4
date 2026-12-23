# OVERT — Drop Nº04 · Doha

## Run it
- **Fastest:** double-click `dist/index.html`. No install needed.
- **Development:** `npm install`, then `npm run dev`
- **Rebuild after changes:** `npm run build` (writes a single self-contained `dist/index.html`)

## What changed (v3 — matches the reference video)
- White studio look, top nav, "New collection | Premium streetwear" eyebrow, thin chrome rail running edge to edge.
- 18 hangers on the rail (your 6 pieces, reshuffled 3x), all in side profile, each with a white price tag on the hook.
- Hover a piece (or centre it on phone): it turns to face you, grows, the neighbours part, label appears below. Scroll wheel, drag, or push the mouse to the screen edge to move the rail.
- Click a piece: it hangs from a single line on the left; Front / Back tabs flip it; round size buttons; black "Add to bag" pill.
- Back photos: add `back: 'assets/garments/<name>-back.png'` to a product in `src/config.js` (transparent PNG, garment only, same framing as the front). Without it, the Back tab shows the front mirrored.

## Swap in real product PNGs
1. Put a transparent PNG (garment only, no hanger, front view) in `assets/garments/`.
2. In `src/config.js`, point that product's `image` at it.
3. Adjust `height` (size on the hanger) and `top` (where the collar sits) if needed.
4. Run `python tools/swap.py`. If you only replaced files under the same names, step 2 is not needed. If you edited `src/config.js`, run `npm run build` instead.

Empty margins are trimmed automatically. Name, colourway and price are in the same file.

## Test links
`?view=piece&item=3` opens a product (items 1–6). `?bag=open` opens the bag.

## Controls
Mouse: move across the rail, click to view. Keys: ← → and Esc.
Phone: swipe to scrub, tap to view, swipe in product view to change piece.

## Notes
- Built with plain JavaScript, WebGL and Web Audio. It does not use Three.js or GSAP.
- Garment images are compressed WebP files. `tools/make_garments.py` only makes the original placeholders.
- Fonts load from Google Fonts; offline, a system font is used.
