// Wrap a square PNG (<= 256 px) into a Windows .ico container.
// Usage: node scripts/make-icon.mjs <input.png> <output.ico>
import fs from "node:fs";

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: node scripts/make-icon.mjs <input.png> <output.ico>");
  process.exit(1);
}
const png = fs.readFileSync(input);
const signature = png.subarray(0, 8).toString("hex");
if (signature !== "89504e470d0a1a0a") throw new Error("Input is not a PNG");
const width = png.readUInt32BE(16);
const height = png.readUInt32BE(20);
if (width !== height || width > 256) throw new Error("Need a square PNG up to 256 px");

const header = Buffer.alloc(6 + 16);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // one image
header.writeUInt8(width === 256 ? 0 : width, 6);
header.writeUInt8(height === 256 ? 0 : height, 7);
header.writeUInt8(0, 8); // palette colours
header.writeUInt8(0, 9); // reserved
header.writeUInt16LE(1, 10); // colour planes
header.writeUInt16LE(32, 12); // bits per pixel
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18); // image offset
fs.writeFileSync(output, Buffer.concat([header, png]));
console.log(`wrote ${output} (${width}x${height})`);
