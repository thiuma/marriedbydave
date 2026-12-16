// Builds the web images in public/images from the originals in assets-source/
// (git-ignored; download them from the project's Google Drive folder first).
//
//   node scripts/build-images.mjs
//
// Each photo is exported at several widths in AVIF, WebP and JPEG (fallback).
// File names carry the real pixel width, e.g. ll-848-960.avif, so the
// srcset width descriptors in index.html always match the files.
// It also writes the social-sharing image and the PNG/ICO favicons.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const SRC = 'assets-source';
const OUT = 'public/images';

const photos = {
  // hero: full width, top of the page
  'll-848': [480, 720, 960, 1280, 1600, 2000],
  // booking background: full width, also covers tall phone screens
  'll-758': [960, 1440, 1920, 2560],
  // testimonial photo
  'll-783': [480, 720, 960, 1200],
  // about portrait
  'pxl-180407131': [480, 720, 960, 1200],
};

const formats = {
  avif: (img) => img.avif({ quality: 50, effort: 6 }),
  webp: (img) => img.webp({ quality: 74, effort: 6 }),
  jpg: (img) => img.jpeg({ quality: 78, mozjpeg: true, progressive: true }),
};

await mkdir(OUT, { recursive: true });

for (const [name, widths] of Object.entries(photos)) {
  const input = await readFile(`${SRC}/${name}.jpg`);
  for (const width of widths) {
    for (const [ext, encode] of Object.entries(formats)) {
      const file = `${OUT}/${name}-${width}.${ext}`;
      await encode(sharp(input).rotate().resize({ width, withoutEnlargement: true })).toFile(file);
      console.log(file);
    }
  }
}

// Social sharing image (Open Graph): 1200x630, cropped from the hero photo
// around the same focal point the hero uses (object-position 50% 42%).
{
  const input = await readFile(`${SRC}/ll-848.jpg`);
  const meta = await sharp(input).rotate().metadata();
  const w = meta.autoOrient?.width ?? meta.width;
  const h = meta.autoOrient?.height ?? meta.height;
  const cropH = Math.round((w * 630) / 1200);
  const top = Math.round((h - cropH) * 0.42);
  await sharp(input)
    .rotate()
    .extract({ left: 0, top, width: w, height: cropH })
    .resize(1200, 630)
    .jpeg({ quality: 80, mozjpeg: true, progressive: true })
    .toFile(`${OUT}/og-image.jpg`);
  console.log(`${OUT}/og-image.jpg`);
}

// Favicons rendered from public/favicon.svg.
{
  const svg = await readFile('public/favicon.svg');
  // iOS rounds the corners itself and fills transparency with black, so flatten it.
  await sharp(svg, { density: 600 }).resize(180, 180).flatten({ background: '#4b5b48' }).png().toFile('public/apple-touch-icon.png');
  console.log('public/apple-touch-icon.png');

  // favicon.ico holding one 48x48 PNG (the ICO format allows a PNG payload).
  const png = await sharp(svg, { density: 300 }).resize(48, 48).png().toBuffer();
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // one image
  header.writeUInt8(48, 6); // width
  header.writeUInt8(48, 7); // height
  header.writeUInt8(0, 8); // no palette
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // colour planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(png.length, 14); // image size
  header.writeUInt32LE(22, 18); // image offset
  await writeFile('public/favicon.ico', Buffer.concat([header, png]));
  console.log('public/favicon.ico');
}
