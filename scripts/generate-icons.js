import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PNG } from 'pngjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../public');

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

function drawIcon(size, isMaskable = false) {
  const png = new PNG({ width: size, height: size });
  const cx = size / 2;
  const cy = size / 2;
  const safeRadius = isMaskable ? size * 0.35 : size * 0.44;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (size * y + x) << 2;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Background: Deep dark slate (#0f172a)
      // rgba: 15, 23, 42, 255
      let r = 15;
      let g = 23;
      let b = 42;
      let a = 255;

      // Draw subtle rounded outer card for non-maskable icons
      if (!isMaskable) {
        // Rounded rect corner radius 22%
        const cornerR = size * 0.22;
        const qx = Math.max(0, Math.abs(dx) - (cx - cornerR));
        const qy = Math.max(0, Math.abs(dy) - (cy - cornerR));
        const cornerDist = Math.sqrt(qx * qx + qy * qy);
        if (cornerDist > cornerR) {
          a = 0; // Transparent outside rounded squircle
        }
      }

      // Draw Compass / Navigation Star in center
      // Needle 1: North needle (Emerald Green: #10b981 -> 16, 185, 129)
      // Needle 2: South needle (Slate light: #cbd5e1 -> 203, 213, 225)
      // East/West needles
      if (a > 0) {
        // Draw outer ring
        const ringThickness = Math.max(2, size * 0.035);
        if (Math.abs(dist - safeRadius * 0.85) < ringThickness / 2) {
          // Ring color: subtle emerald line
          r = 16;
          g = 185;
          b = 129;
        }

        // Diamond compass star
        // Rotate coords by 0 or 45 deg
        const scale = safeRadius * 0.75;
        // Check if inside star diamond: (|dx| / w) + (|dy| / h) <= 1
        const mainDiamond = (Math.abs(dx) / (scale * 0.25)) + (Math.abs(dy) / scale);
        const crossDiamond = (Math.abs(dx) / scale) + (Math.abs(dy) / (scale * 0.25));

        if (mainDiamond <= 1 || crossDiamond <= 1) {
          if (dy < 0 && Math.abs(dx) < Math.abs(dy) * 0.3) {
            // North needle: Bright emerald green
            r = 52;
            g = 211;
            b = 153;
          } else if (dy > 0 && Math.abs(dx) < Math.abs(dy) * 0.3) {
            // South needle: Clean white/slate
            r = 241;
            g = 245;
            b = 249;
          } else if (dx > 0) {
            // East needle: Soft cyan/emerald
            r = 16;
            g = 185;
            b = 129;
          } else {
            // West needle: Crisp white
            r = 255;
            g = 255;
            b = 255;
          }
        }

        // Center hub circle
        const hubR = size * 0.055;
        if (dist <= hubR) {
          r = 255;
          g = 255;
          b = 255;
        }
      }

      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = a;
    }
  }

  return png;
}

// Generate files
const sizes = [
  { name: 'pwa-192x192.png', size: 192, maskable: false },
  { name: 'pwa-512x512.png', size: 512, maskable: false },
  { name: 'pwa-maskable-512x512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: false },
  { name: 'favicon-32x32.png', size: 32, maskable: false },
];

for (const s of sizes) {
  const png = drawIcon(s.size, s.maskable);
  const outPath = path.join(publicDir, s.name);
  fs.writeFileSync(outPath, PNG.sync.write(png));
  console.log(`Generated: ${outPath} (${s.size}x${s.size})`);
}

// SVG icon for modern browser tabs
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <rect width="512" height="512" rx="112" fill="#0f172a"/>
  <circle cx="256" cy="256" r="180" fill="none" stroke="#10b981" stroke-width="16" stroke-opacity="0.5"/>
  <path d="M256 76 L288 230 L442 256 L288 282 L256 436 L224 282 L70 256 L224 230 Z" fill="#ffffff"/>
  <path d="M256 76 L288 230 L256 256 Z" fill="#34d399"/>
  <path d="M256 436 L224 282 L256 256 Z" fill="#cbd5e1"/>
  <circle cx="256" cy="256" r="24" fill="#0f172a"/>
  <circle cx="256" cy="256" r="12" fill="#34d399"/>
</svg>`;
fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgContent, 'utf-8');
console.log('Generated: public/icon.svg');
