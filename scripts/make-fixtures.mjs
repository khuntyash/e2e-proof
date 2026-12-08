// Generates the made-up sample files in fixtures/.
// Run: npm run fixtures   (the generated files are committed, so you only need this if you change them)
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { makePdf, A4 } from '../lib/pdf.mjs';

mkdirSync(new URL('../fixtures/', import.meta.url), { recursive: true });
const out = (name) => new URL(`../fixtures/${name}`, import.meta.url);

// 1) A4 "marketplace" PDF with the shipping label in the top-left quarter. All data is made up.
writeFileSync(
  out('demo-label-DEMO-0001.pdf'),
  makePdf({
    ...A4,
    title: 'Demo shipping label DEMO-0001',
    lines: [
      'DEMO SHIPPING LABEL - NOT A REAL ORDER',
      'Order: DEMO-0001',
      'From: Demo Seller, 1 Sample Street, Testville',
      'To: Demo Buyer, 2 Example Road, Mocktown',
      'Courier: Demo Courier   AWB: DEMOAWB0001',
      'COD: No   Weight: 0.5 kg',
    ],
  }),
);

// 2) A small PNG "photo" of a label: white page, black label box in the top-left.
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function makePng(width, height, pixel) {
  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0; // filter: none
    for (let x = 0; x < width; x++) raw[y * (width + 1) + 1 + x] = pixel(x, y);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0; // 8-bit grayscale
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const W = 210, H = 297; // A4 shape
writeFileSync(
  out('demo-label-DEMO-0002.png'),
  makePng(W, H, (x, y) => {
    const inLabel = x >= 10 && x < 100 && y >= 10 && y < 145; // about 2:3, like 4x6
    const onBorder = inLabel && (x < 13 || x >= 97 || y < 13 || y >= 142);
    const barcode = inLabel && y >= 110 && y < 135 && x >= 20 && x < 90 && x % 3 === 0;
    const textLine = inLabel && y >= 25 && y < 95 && y % 12 < 3 && x >= 20 && x < 85;
    return onBorder || barcode || textLine ? 0 : 255;
  }),
);

// 3) A file that is NOT a label, for the "bad file type" test.
writeFileSync(out('not-a-label.txt'), 'This is a plain text file, not a shipping label. Demo data only.\n');

console.log('fixtures written');
