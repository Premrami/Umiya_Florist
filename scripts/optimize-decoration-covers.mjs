import sharp from 'sharp';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const files = [
  'wedding-mandap-card-portrait.png',
  'engagement-card-portrait.png',
  'birthday-card-portrait.png',
  'anniversary-card-portrait.png',
  'corporate-card-portrait.png',
  'home-decoration-card-portrait.png',
  'artificial-flowers-card-portrait.png',
  'balloon-decoration-card-portrait.png',
  'custom-events-card-portrait.png',
];
const folder = 'public/images/decoration-covers';
await mkdir(folder, { recursive: true });
const manifest = {};
async function psnr(reference, encoded) {
  const decoded = await sharp(encoded).removeAlpha().raw().toBuffer();
  let error = 0;
  for (let i = 0; i < reference.length; i++) error += (reference[i] - decoded[i]) ** 2;
  return error ? 10 * Math.log10(255 ** 2 / (error / reference.length)) : 100;
}
for (const file of files) {
  const input = await readFile('public/images/' + file);
  const meta = await sharp(input).metadata();
  const reference = await sharp(input).resize(750).removeAlpha().raw().toBuffer();
  const previous = await sharp(input).resize(750).webp({ quality: 100 }).toBuffer();
  const previousPsnr = await psnr(reference, previous);
  let quality = 90,
    avif;
  for (quality of [90, 94, 97, 100]) {
    avif = await sharp(input)
      .resize(750)
      .toColourspace('srgb')
      .avif({ quality, chromaSubsampling: '4:4:4', effort: 6, lossless: quality === 100 })
      .toBuffer();
    if ((await psnr(reference, avif)) >= previousPsnr) break;
  }
  const entry = {
    width: meta.width,
    height: meta.height,
    sourceSha256: createHash('sha256').update(input).digest('hex'),
    quality,
    comparison750: {
      beforeBytes: previous.length,
      afterBytes: avif.length,
      beforePsnr: previousPsnr,
      afterPsnr: await psnr(reference, avif),
    },
    avif: [],
    webp: [],
  };
  for (const width of [...new Set([384, 750, 828, meta.width])].sort((a, b) => a - b)) {
    for (const format of ['avif', 'webp']) {
      const output = await sharp(input)
        .resize({ width, withoutEnlargement: true })
        .toColourspace('srgb')
        [format](
          format === 'avif'
            ? { quality, chromaSubsampling: '4:4:4', effort: 6, lossless: quality === 100 }
            : { quality: 100, effort: 6 },
        )
        .toBuffer();
      const hash = createHash('sha256').update(output).digest('hex').slice(0, 12);
      const name = `${file.replace('.png', '')}-${width}-${hash}.${format}`;
      await writeFile(folder + '/' + name, output);
      entry[format].push({ width, src: '/images/decoration-covers/' + name, bytes: output.length });
    }
  }
  manifest['/images/' + file] = entry;
  console.log(JSON.stringify({ file, quality, ...entry.comparison750 }));
}
await writeFile('src/lib/decoration-cover-assets.json', JSON.stringify(manifest, null, 2) + '\n');
