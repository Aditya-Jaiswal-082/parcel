// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Checks that an upload really is a JPEG, and removes the hidden details phones add,
// such as the exact place a photo was taken.
const KEEP = new Set([0xe0, 0xee]); // JFIF and Adobe colour information
const isFrame = (m) => m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m);

module.exports = function cleanJpeg(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  const parts = [buf.subarray(0, 2)];
  let at = 2;
  let sized = false;
  while (at + 4 <= buf.length) {
    if (buf[at] !== 0xff) return null;
    const marker = buf[at + 1];
    if (marker === 0xff) { at += 1; continue; }
    const size = buf.readUInt16BE(at + 2);
    const end = at + 2 + size;
    if (size < 2 || end > buf.length) return null;
    if (isFrame(marker)) {
      const [height, width] = [buf.readUInt16BE(at + 5), buf.readUInt16BE(at + 7)];
      if (!height || !width || height > 5000 || width > 5000) return null;
      sized = true;
    }
    if (marker === 0xda) {
      const last = buf.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (!sized || last < end) return null;
      parts.push(buf.subarray(at, last + 2)); // anything hidden after the picture is dropped
      return Buffer.concat(parts);
    }
    const app = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (!app || KEEP.has(marker)) parts.push(buf.subarray(at, end));
    at = end;
  }
  return null;
};
