// Genera los PNG reales de la PWA KINETIC sin dependencias externas.
// Uso: node scripts/generate-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const OUT = join(process.cwd(), "public", "icons");
mkdirSync(OUT, { recursive: true });

const LIME = [184, 255, 60, 255];
const DARK = [16, 20, 7, 255];
const BG = [11, 13, 15, 255];

// Polígono del emblema KINETIC (mismo trazo que public/icons/icon.svg, normalizado a 64x64).
const GLYPH = [
  [14, 26], [20, 26], [20, 20], [26, 20], [26, 26], [38, 26],
  [38, 20], [44, 20], [44, 26], [50, 26], [50, 38], [44, 38],
  [44, 44], [38, 44], [38, 38], [26, 38], [26, 44], [20, 44],
  [20, 38], [14, 38],
];

function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function inRoundedRect(px, py, x, y, w, h, r) {
  const dx = Math.max(x + r - px, 0, px - (x + w - r));
  const dy = Math.max(y + r - py, 0, py - (y + h - r));
  return dx * dx + dy * dy <= r * r;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function render({ width, height, background, glyphTile, glyphScale, tileRadius }) {
  const rgba = Buffer.alloc(width * height * 4);
  const tile = glyphTile ?? Math.min(width, height);
  const tileX = (width - tile) / 2;
  const tileY = Math.max((height - tile) / 2, height * 0.22);
  const glyphSize = tile * glyphScale;
  const glyphX = (width - glyphSize) / 2;
  const glyphY = tileY + (tile - glyphSize) / 2;
  const radius = tileRadius ? tile * tileRadius : 0;

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let color = background;
      if (glyphTile) {
        if (inRoundedRect(px + 0.5, py + 0.5, tileX, tileY, tile, tile, radius)) {
          color = LIME;
        }
      }
      // Muestreo 2x2 para antialiasing del emblema.
      let hits = 0;
      for (const oy of [0.25, 0.75]) {
        for (const ox of [0.25, 0.75]) {
          const gx = ((px + ox - glyphX) / glyphSize) * 64;
          const gy = ((py + oy - glyphY) / glyphSize) * 64;
          if (gx >= 0 && gx <= 64 && gy >= 0 && gy <= 64 && pointInPolygon(gx, gy, GLYPH)) {
            hits++;
          }
        }
      }
      if (hits > 0) {
        const ink = glyphTile ? LIME : DARK;
        const a = hits / 4;
        color = [
          Math.round(color[0] * (1 - a) + ink[0] * a),
          Math.round(color[1] * (1 - a) + ink[1] * a),
          Math.round(color[2] * (1 - a) + ink[2] * a),
          255,
        ];
      }
      const idx = (py * width + px) * 4;
      rgba[idx] = color[0];
      rgba[idx + 1] = color[1];
      rgba[idx + 2] = color[2];
      rgba[idx + 3] = color[3];
    }
  }
  return encodePng(width, height, rgba);
}

const assets = [
  { file: "icon-192.png", width: 192, height: 192, background: LIME, glyphScale: 0.68 },
  { file: "icon-512.png", width: 512, height: 512, background: LIME, glyphScale: 0.68 },
  // Maskable: el emblema ocupa <= 60% del área segura central.
  { file: "icon-maskable-512.png", width: 512, height: 512, background: LIME, glyphScale: 0.52 },
  { file: "apple-touch-icon.png", width: 180, height: 180, background: LIME, glyphScale: 0.68 },
  {
    file: "splash-1170x2532.png",
    width: 1170,
    height: 2532,
    background: BG,
    glyphTile: 420,
    glyphScale: 0.68,
    tileRadius: 0.22,
  },
];

for (const asset of assets) {
  const png = render(asset);
  writeFileSync(join(OUT, asset.file), png);
  console.log(`${asset.file} (${asset.width}x${asset.height}, ${png.length} bytes)`);
}
