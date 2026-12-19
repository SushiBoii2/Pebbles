/* Make the Pebbles app icons: a clay pebble on a cream field. No text.
   Node built-ins only. Run: node tools/make-icons.js */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CREAM = [0xF7, 0xF2, 0xE8]; // #F7F2E8
const CLAY = [0xB8, 0x5C, 0x38];  // #B85C38
const OUT_DIR = path.join(__dirname, '..', 'icons');

const CRC_TABLE = (function () {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // colour type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// A soft uneven pebble: a rotated oval with a gently wavy edge.
function makePebble(cx, cy, rx, ry, angleDeg) {
  const angle = angleDeg * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return function inside(x, y) {
    const dx = x - cx;
    const dy = y - cy;
    const px = dx * cos + dy * sin;
    const py = -dx * sin + dy * cos;
    const ux = px / rx;
    const uy = py / ry;
    const r = Math.sqrt(ux * ux + uy * uy);
    const theta = Math.atan2(uy, ux);
    const edge = 1 +
      0.07 * Math.cos(3 * theta + 0.6) +
      0.045 * Math.sin(2 * theta - 0.4) +
      0.03 * Math.cos(5 * theta + 1.1);
    return r < edge;
  };
}

function render(size, inside) {
  const samples = 4;
  const total = samples * samples;
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let cover = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = (x + (sx + 0.5) / samples) / size;
          const py = (y + (sy + 0.5) / samples) / size;
          if (inside(px, py)) cover++;
        }
      }
      const t = cover / total;
      const i = (y * size + x) * 4;
      rgba[i] = Math.round(CREAM[0] + (CLAY[0] - CREAM[0]) * t);
      rgba[i + 1] = Math.round(CREAM[1] + (CLAY[1] - CREAM[1]) * t);
      rgba[i + 2] = Math.round(CREAM[2] + (CLAY[2] - CREAM[2]) * t);
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

const ic = [
  {
    file: 'icon-192.png',
    size: 192,
    // Standard icon: pebble fills most of the square.
    pebble: makePebble(0.50, 0.51, 0.29, 0.22, -16)
  },
  {
    file: 'icon-512.png',
    size: 512,
    pebble: makePebble(0.50, 0.51, 0.29, 0.22, -18)
  },
  {
    file: 'icon-maskable-512.png',
    size: 512,
    // Maskable icon: pebble sits inside the safe circle (80% of the canvas).
    pebble: makePebble(0.50, 0.50, 0.235, 0.18, -14)
  }
];

fs.mkdirSync(OUT_DIR, { recursive: true });
ic.forEach(function (icon) {
  const png = encodePng(icon.size, render(icon.size, icon.pebble));
  const out = path.join(OUT_DIR, icon.file);
  fs.writeFileSync(out, png);
  console.log('wrote ' + path.relative(path.join(__dirname, '..'), out) + ' (' + icon.size + 'x' + icon.size + ', ' + png.length + ' bytes)');
});
