import { deflateSync } from 'node:zlib';

/**
 * Generates synthetic PNG images in memory: no real faces or documents are
 * ever uploaded to the shared environment. Used for liveness, ID-document and
 * profile-image uploads, and for boundary tests (oversized / wrong type files).
 */
export function syntheticPng(width = 320, height = 320, seed = 1): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      // A simple "face-like" pattern: skin-tone disc with two eyes, on a blue background.
      const cx = x - width / 2;
      const cy = y - height / 2;
      const inFace = cx * cx + cy * cy < (width / 2.6) ** 2;
      const inEye =
        ((x - width * 0.38) ** 2 + (y - height * 0.42) ** 2 < (width / 22) ** 2) ||
        ((x - width * 0.62) ** 2 + (y - height * 0.42) ** 2 < (width / 22) ** 2);
      const [r, g, b] = inEye ? [30, 30, 30] : inFace ? [224, 172, 105] : [(60 + seed * 13) % 255, 110, 200];
      raw[row + 1 + x * 3] = r;
      raw[row + 2 + x * 3] = g;
      raw[row + 3 + x * 3] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** A file whose bytes are not an image at all, but which claims to be one. */
export const fakeImageBytes = () => Buffer.from('<?php echo "not an image"; ?>');

/** Pads a valid PNG past `bytes` so upload size limits can be tested. */
export function oversizedPng(bytes: number): Buffer {
  const base = syntheticPng(64, 64);
  return Buffer.concat([base, Buffer.alloc(Math.max(0, bytes - base.length + 1))]);
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return c ^ 0xffffffff;
}
