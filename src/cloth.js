// Mass-spring cloth: a lattice pinned at the shoulders. Ripples travel through it, so it jiggles and settles
// like fabric. Offsets are in garment-size units and are interpolated onto the render mesh.
const GX = 11, GY = 15, STEP = 1 / 120;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function createCloth(meshX, meshY, seed) {
  const n = GX * GY, pos = [0, 1, 2].map(() => new Float32Array(n)), vel = [0, 1, 2].map(() => new Float32Array(n));
  const free = new Float32Array(GY), pull = new Float32Array(GY);
  for (let j = 0; j < GY; j++) {
    const d = clamp((j / (GY - 1) - 0.14) / 0.86, 0, 1);    // 0 on the hanger, 1 at the hem
    free[j] = Math.min(1, d * 2.2); pull[j] = 260 - 225 * d;
  }
  const out = new Float32Array((meshX + 1) * (meshY + 1) * 4);
  let acc = 0, time = seed;
  function tick(f) {
    time += STEP;
    for (let c = 0; c < 3; c++) {
      const p = pos[c], v = vel[c];
      for (let j = 1; j < GY; j++) for (let i = 0; i < GX; i++) {
        const k = j * GX + i;
        if (!free[j]) continue;
        const l = i ? p[k - 1] : p[k], r = i < GX - 1 ? p[k + 1] : p[k];
        const up = p[k - GX], down = j < GY - 1 ? p[k + GX] : p[k];
        let a = 420 * (l + r + up + down - 4 * p[k]) - pull[j] * p[k] - 2.6 * v[k];
        if (c === 0) a += f.x * free[j] * j / GY;
        if (c === 2) a += f.breeze * free[j] * Math.sin(time * 3.1 - j * 0.55 + i * 0.7);
        v[k] += a * STEP;
      }
      for (let k = GX; k < n; k++) p[k] = clamp(p[k] + v[k] * STEP, -0.13, 0.13);
    }
  }
  const sample = (a, x, y) => {
    const i = Math.min(GX - 2, x | 0), j = Math.min(GY - 2, y | 0), fx = x - i, fy = y - j, k = j * GX + i;
    return (a[k] * (1 - fx) + a[k + 1] * fx) * (1 - fy) + (a[k + GX] * (1 - fx) + a[k + GX + 1] * fx) * fy;
  };
  return {
    offsets: out,
    step(dt, force) {
      acc = Math.min(acc + dt, 0.05);
      while (acc >= STEP) { tick(force); acc -= STEP; }
      let o = 0;
      for (let j = 0; j <= meshY; j++) for (let i = 0; i <= meshX; i++, o += 4) {
        const x = i / meshX * (GX - 1), y = j / meshY * (GY - 1);
        const z = sample(pos[2], x, y);
        out[o] = sample(pos[0], x, y); out[o + 1] = sample(pos[1], x, y); out[o + 2] = z;
        out[o + 3] = clamp((z - sample(pos[2], Math.max(0, x - 0.6), y)) * 9, -0.3, 0.3); // fold shading
      }
    },
    // whole-garment flick, used when a piece is selected
    kick(s, dir = 1) {
      for (let j = 1; j < GY; j++) for (let i = 0; i < GX; i++) {
        const k = j * GX + i, w = free[j] * j / GY, u = i / (GX - 1);
        vel[0][k] += dir * s * w * 0.55;
        vel[1][k] -= s * w * 0.3 * Math.abs(u - 0.5);
        vel[2][k] += s * w * 1.5 * Math.sin(u * 9 + j * 0.5);
      }
    },
    // push the fabric where the finger or cursor is (u, v in 0..1 of the garment plane)
    poke(u, v, fx, fy) {
      for (let j = 1; j < GY; j++) for (let i = 0; i < GX; i++) {
        const du = i / (GX - 1) - u, dv = j / (GY - 1) - v, g = Math.exp(-(du * du + dv * dv) * 55) * free[j];
        const k = j * GX + i;
        vel[0][k] += clamp(fx, -0.05, 0.05) * g * 14; vel[1][k] += clamp(fy, -0.05, 0.05) * g * 8;
        vel[2][k] += Math.min(0.06, Math.hypot(fx, fy)) * g * 26;
      }
    },
  };
}
