import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

export const socialCardBackground = '#EADFD8';
// Read the website's existing token rather than maintaining a second logo colour.
const theme = readFileSync(new URL('../src/app/luxury-theme.css', import.meta.url), 'utf8');
export const socialCardLogoColour = theme.match(/--brand-charcoal:\s*(#[\da-f]{6})/i)?.[1];
if (!socialCardLogoColour) throw new Error('Website charcoal logo colour was not found.');
const source = new URL('../public/images/umiya-florist-logo-approved.png', import.meta.url);
const destination = new URL('../public/images/social-card.png', import.meta.url);

export async function originalLogoWithoutBackdrop() {
  // The approved artwork has a baked-in maroon matte. Its neutral cream, rose
  // and gold logo pixels have substantially higher green/blue values. Change
  // alpha only: never recolour, tint, filter or reconstruct the original mark.
  const { data, info } = await sharp(fileURLToPath(source))
    .extract({ left: 280, top: 215, width: 1430, height: 370 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let offset = 0; offset < data.length; offset += 4) {
    const matteDistance = Math.min(data[offset + 1], data[offset + 2]);
    data[offset + 3] = Math.round(255 * Math.max(0, Math.min(1, (matteDistance - 24) / 46)));
  }
  return { data, info };
}

export async function websiteLogoWithoutBackdrop() {
  const { data, info } = await originalLogoWithoutBackdrop();
  const colour = socialCardLogoColour
    .slice(1)
    .match(/../g)
    .map((value) => parseInt(value, 16));
  // Match the header's charcoal treatment; preserve every original alpha value.
  for (let offset = 0; offset < data.length; offset += 4) {
    data[offset] = colour[0];
    data[offset + 1] = colour[1];
    data[offset + 2] = colour[2];
  }
  return { data, info };
}

export async function createSocialCard() {
  const { data, info } = await websiteLogoWithoutBackdrop();
  const logo = await sharp(data, { raw: info }).resize({ width: 1000 }).png().toBuffer();
  const dimensions = await sharp(logo).metadata();
  return sharp({
    create: { width: 1200, height: 630, channels: 3, background: socialCardBackground },
  })
    .composite([{ input: logo, left: 100, top: Math.floor((630 - dimensions.height) / 2) }])
    .png()
    .toBuffer();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await sharp(await createSocialCard()).toFile(fileURLToPath(destination));
  console.log(
    'Generated public/images/social-card.png (1200 × 630, website charcoal logo, #EADFD8).',
  );
}
