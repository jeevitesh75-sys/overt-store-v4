// price : Indian rupees
// hanger: half = how much of each arm may show outside the garment; drop = move the hanger down
// neck  : the neck opening as [x, y] fractions of the trimmed image; the hanger shows inside it (null = hidden)
// back  : (optional) transparent PNG of the BACK of the garment, e.g. 'assets/garments/core-tee-back.png'. Without it the Back tab reuses the front.
// ─── SWAP IN REAL PRODUCT PHOTOS HERE ────────────────────────────────────────
// image : transparent PNG of the garment only (no hanger). Empty margins are trimmed automatically.
// height: garment height on the hanger (hanger units; ~1000 = normal top)
// top   : where the top of the garment sits (hanger hook = 44, collar ≈ 185)
export const HANGER = 'assets/garments/hanger.png';
export const PRODUCTS = [
  { name: 'Core Tee',      colorway: 'Mustard',      price: 5599,  image: 'assets/garments/core-tee.webp',      back: 'assets/garments/core-tee-back.webp',      height: 900,  top: 181, hanger: { half: 150, drop: 0 }, neck: null },
  { name: 'Track Jacket',  colorway: 'Black',        price: 16299, image: 'assets/garments/track-jacket.webp',  back: 'assets/garments/track-jacket-back.webp',  height: 1050, top: 175, hanger: { half: 150, drop: 0 }, neck: null },
  { name: 'Velocity Tank', colorway: 'White',        price: 5349,  image: 'assets/garments/velocity-tank.webp', back: 'assets/garments/velocity-tank-back.webp', height: 1040, top: 185, hanger: { half: 150, drop: 0 }, neck: null },
  { name: 'Away Jersey',   colorway: 'Red & black',  price: 7149,  image: 'assets/garments/away-jersey.webp',   back: 'assets/garments/away-jersey-back.webp',   height: 1030, top: 181, hanger: { half: 150, drop: 0 }, neck: null },
  { name: 'Solar Tee',     colorway: 'Lime fade',    price: 6649,  image: 'assets/garments/solar-tee.webp',     back: 'assets/garments/solar-tee-back.webp',     height: 1010, top: 181, hanger: { half: 150, drop: 0 }, neck: null },
  { name: 'Transit Crew',  colorway: 'White',        price: 12499, image: 'assets/garments/transit-hood.webp',  back: 'assets/garments/transit-hood-back.webp',  height: 920,  top: 181, hanger: { half: 150, drop: 0 }, neck: null },
];
