// One-off icon generator for SwimPulse (pure Node, no deps): draws a gradient
// square with a white "pulse wave" and encodes raw PNGs via zlib.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "public", "icons");
mkdirSync(outDir, { recursive: true });

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = deflateSync(raw, { level: 9 });

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

const COLOR_A = [13, 148, 136]; // teal-600
const COLOR_B = [3, 105, 161]; // sky-700
const WHITE = [255, 255, 255];

function renderIcon(size, { safeZone = false } = {}) {
  const W = size;
  const H = size;
  const rgba = Buffer.alloc(W * H * 4);
  const SS = 3; // supersampling factor
  const cy = H / 2;
  const amplitude = H * 0.1;
  const freq = (2.1 * Math.PI * 2) / W;
  const strokeHalfWidth = W * (safeZone ? 0.03 : 0.035);
  const marginFrac = safeZone ? 0.18 : 0.08;

  function waveAlphaAt(px, py) {
    const edgeFade = clamp(
      Math.min((px - marginFrac * W) / (marginFrac * W), (W * (1 - marginFrac) - px) / (marginFrac * W)),
      0,
      1
    );
    if (edgeFade <= 0) return 0;
    const waveY = cy + amplitude * Math.sin((px - W * 0.15) * freq);
    const d = Math.abs(py - waveY);
    return d < strokeHalfWidth ? edgeFade : 0;
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = (x / W + y / H) / 2;
      const base = [
        lerp(COLOR_A[0], COLOR_B[0], t),
        lerp(COLOR_A[1], COLOR_B[1], t),
        lerp(COLOR_A[2], COLOR_B[2], t),
      ];

      let waveSum = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = y + (sy + 0.5) / SS;
          waveSum += waveAlphaAt(px, py);
        }
      }
      const waveAlpha = waveSum / (SS * SS);

      const r = Math.round(lerp(base[0], WHITE[0], waveAlpha));
      const g = Math.round(lerp(base[1], WHITE[1], waveAlpha));
      const b = Math.round(lerp(base[2], WHITE[2], waveAlpha));

      const idx = (y * W + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }

  return encodePng(W, H, rgba);
}

const targets = [
  { file: "icon-180.png", size: 180 },
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "icon-512-maskable.png", size: 512, safeZone: true },
  { file: "favicon-32.png", size: 32 },
];

for (const t of targets) {
  const png = renderIcon(t.size, { safeZone: t.safeZone });
  writeFileSync(join(outDir, t.file), png);
  console.log(`wrote ${t.file} (${png.length} bytes)`);
}
