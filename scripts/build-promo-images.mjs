// Regenerates the optimised promo images from the PNG captures in public/promo.
//
// Run `npm run images` after re-capturing:
//   1. product-*.png, before capturing the promo canvases (the landing page and
//      the ?preview=promo canvases show the generated .webp screenshots), and
//   2. parite-launch-landscape.png, which becomes the share image parite-og.png.
import { stat } from 'node:fs/promises';
import sharp from 'sharp';

const SHARE_IMAGE_MAX_BYTES = 300_000;

const jobs = [
  ...['expenses', 'balances', 'members'].map(screen => ({
    source: `public/promo/product-${screen}.png`,
    output: `public/promo/product-${screen}.webp`,
    // Quality 88 keeps UI text crisp at 2x; smart subsampling protects coloured edges.
    encode: image => image.webp({ quality: 88, effort: 6, smartSubsample: true }),
  })),
  {
    source: 'public/promo/parite-launch-landscape.png',
    output: 'public/promo/parite-og.png',
    // A palette PNG stays readable by every link-preview crawler at a fraction of the size.
    encode: image => image.png({ palette: true, quality: 95, effort: 10, compressionLevel: 9 }),
    maxBytes: SHARE_IMAGE_MAX_BYTES,
  },
];

const kb = bytes => `${(bytes / 1000).toFixed(1)} KB`;
let failed = false;

for (const job of jobs) {
  const { width, height } = await sharp(job.source).metadata();
  await job.encode(sharp(job.source)).toFile(job.output);
  const [{ size: before }, { size: after }] = await Promise.all([stat(job.source), stat(job.output)]);
  console.log(`${job.output}  ${width}x${height}  ${kb(before)} -> ${kb(after)}`);

  if (job.maxBytes && after > job.maxBytes) {
    console.error(`  ${job.output} is over ${kb(job.maxBytes)}; lower the palette quality.`);
    failed = true;
  }
}

if (failed) process.exitCode = 1;
