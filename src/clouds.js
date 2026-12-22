// Cloud pictures for the sky. Each one is computed once from layered noise with
// light marched through it, then only moved by the compositor, so old tablets
// pay for it once and not on every frame. The pictures repeat seamlessly in x.
const W = 1024;
const H = 256;

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise, 0 to 1, that repeats every `period` cells in x. */
function makeNoise(seed) {
  const rnd = random(seed);
  const table = Float32Array.from({ length: 4096 }, rnd);
  const at = (x, y) => table[(Math.imul(x, 73) + Math.imul(y, 1511) + Math.imul(x ^ (y * 7), 397)) & 4095];
  return (x, y, period) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let u = x - xi, v = y - yi;
    u = u * u * u * (u * (u * 6 - 15) + 10);
    v = v * v * v * (v * (v * 6 - 15) + 10);
    const a = xi % period, b = (xi + 1) % period;
    const top = at(a, yi) + (at(b, yi) - at(a, yi)) * u;
    const low = at(a, yi + 1) + (at(b, yi + 1) - at(a, yi + 1)) * u;
    return top + (low - top) * v;
  };
}

function fbm(noise, x, y, cells, stretch, octaves) {
  let sum = 0, amp = 0.5, total = 0, period = cells;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise((x / W) * period, (y / W) * period * stretch + o * 17, period);
    total += amp;
    amp *= 0.52;
    period *= 2;
  }
  return sum / total;
}

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Separate fair-weather clouds: heaps of puffs on a flat base, edges eaten by noise. */
function cumulus(seed) {
  const rnd = random(seed);
  const noise = makeNoise(seed + 1);
  const field = new Float32Array(W * H);
  const clouds = [[130, 138, 280, 84], [405, 212, 190, 50], [650, 130, 340, 88], [915, 204, 210, 54]];
  for (const [cx, base, width, height] of clouds) {
    const puffs = Math.round(width / 11);
    for (let i = 0; i < puffs; i++) {
      const t = (i + rnd()) / puffs * 2 - 1;
      const dome = Math.pow(1 - t * t, 0.7) * (0.65 + rnd() * 0.35);
      const r = height * (0.16 + 0.38 * dome);
      const px = cx + t * width * 0.5;
      const py = base - r * 0.55 - rnd() * height * 0.55 * dome;
      const reach = r * 1.7;
      for (let y = Math.max(0, Math.floor(py - reach)); y < Math.min(H, py + reach); y++) {
        for (let x = Math.floor(px - reach); x < px + reach; x++) {
          const d = ((x - px) ** 2 + (y - py) ** 2) / (r * r);
          const v = Math.exp(-d * 1.1) * (1 - smooth(base - height * 0.3, base + height * 0.3, y));
          const k = y * W + ((x + W) % W);
          field[k] = field[k] + v - field[k] * v * 0.75;
        }
      }
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (field[k] < 0.02) { field[k] = 0; continue; }
      // Bend the noise with itself for curled edges, then add small billows on top.
      const bend = (fbm(noise, x, y + 700, 12, 1, 3) - 0.5) * 70;
      const n = fbm(noise, x + bend + W, y + bend * 0.6 + 100, 16, 1.2, 6);
      const billow = 1 - Math.abs(fbm(noise, x + W + bend * 0.5, y + 1500, 34, 1.1, 3) * 2 - 1) * 2;
      field[k] = Math.max(0, Math.min(1, field[k]) * 1.1 - 0.42 + (n - 0.5) * 2.3 + (billow - 0.6) * 0.22) * 1.25;
    }
  }
  return field;
}

/** A closed, layered ceiling that thins out downwards. */
function overcast(seed) {
  const noise = makeNoise(seed);
  const field = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const cover = 1 - smooth(H * 0.25, H * 0.95, y);
    for (let x = 0; x < W; x++) {
      const bend = fbm(noise, x, y + 900, 4, 2, 3) * 60;
      const n = fbm(noise, x + bend + W, y, 6, 2.6, 6);
      field[y * W + x] = Math.max(0, (n - 0.6 + cover * 0.3) * 3.4);
    }
  }
  return field;
}

// Lit colour, shadow colour and strongest opacity.
const LIGHT = {
  day: [[255, 255, 255], [128, 150, 178], 0.96],
  night: [[150, 165, 202], [24, 32, 58], 0.9],
  grey: [[196, 206, 217], [84, 98, 116], 0.94],
  greynight: [[74, 87, 112], [15, 21, 36], 0.94],
  storm: [[104, 113, 136], [16, 19, 30], 0.97],
};

function paint(shape, light) {
  const field = shape === "cumulus" ? cumulus(7) : overcast(21);
  const [lit, dark, strength] = LIGHT[light];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(W, H);
  const step = shape === "cumulus" ? 4 : 5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const d = field[k];
      if (d <= 0) continue;
      // How much cloud lies between this point and the light, up and to the right.
      let depth = 0;
      for (let s = 1; s <= 9; s++) {
        const yy = Math.max(0, y - s * step);
        depth += field[yy * W + ((x + Math.round(s * step * 0.45)) % W)];
      }
      const l = 0.12 + 0.88 * Math.exp(-depth * (shape === "cumulus" ? 0.3 : 0.34));
      const o = k * 4;
      for (let c = 0; c < 3; c++) img.data[o + c] = dark[c] + (lit[c] - dark[c]) * l;
      img.data[o + 3] = 255 * strength * (1 - Math.exp(-d * (shape === "cumulus" ? 2.6 : 3.2)));
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const ready = new Map();

/** Address of the picture, or "" while it is still being made; `done` runs when it is there. */
export function cloudImage(shape, light, done) {
  const key = `${shape}-${light}`;
  if (!ready.has(key)) {
    ready.set(key, "");
    setTimeout(() => paint(shape, light).toBlob((blob) => {
      if (!blob) return;
      ready.set(key, URL.createObjectURL(blob));
      done();
    }), 60);
  }
  return ready.get(key);
}
