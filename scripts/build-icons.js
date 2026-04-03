/**
 * Generates extension icons (16, 48, 128) for Chrome Web Store / manifest.
 * Run: npm install && npm run build:icons
 */
const fs = require("fs");
const path = require("path");
const { PNG } = require("pngjs");

const OUT = path.join(__dirname, "..", "icons");
const BG = { r: 15, g: 23, b: 42 };
const ACCENT = { r: 34, g: 197, b: 94 };

function fillPng(size) {
  const png = new PNG({ width: size, height: size });
  const cx = size / 2;
  const cy = size / 2;
  const outer = size * 0.42;
  const inner = size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (size * y + x) << 2;
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.sqrt(dx * dx + dy * dy);

      let r = BG.r;
      let g = BG.g;
      let b = BG.b;

      if (d < outer && d > inner) {
        const t = (d - inner) / (outer - inner);
        r = Math.round(BG.r + (ACCENT.r - BG.r) * t);
        g = Math.round(BG.g + (ACCENT.g - BG.g) * t);
        b = Math.round(BG.b + (ACCENT.b - BG.b) * t);
      } else if (d <= inner) {
        r = ACCENT.r;
        g = ACCENT.g;
        b = ACCENT.b;
      }

      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = 255;
    }
  }

  return PNG.sync.write(png);
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const size of [16, 48, 128]) {
    const buf = fillPng(size);
    const file = path.join(OUT, `icon${size}.png`);
    fs.writeFileSync(file, buf);
    console.log("Wrote", file);
  }
}

main();
