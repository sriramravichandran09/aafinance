import { readFileSync, writeFileSync } from "fs";
import sharp from "sharp";

const svg = readFileSync("assets/icon.svg");
const size = 1024;

const png = await sharp(svg, { density: 384 })
  .resize(size, size)
  .png()
  .toBuffer();

writeFileSync("assets/icon-only.png", png);
writeFileSync("assets/icon.png", png);
console.log(`Wrote ${size}x${size} PNG to assets/icon-only.png and assets/icon.png`);
