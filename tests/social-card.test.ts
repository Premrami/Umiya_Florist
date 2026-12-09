import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  originalLogoWithoutBackdrop,
  socialCardLogoColour,
  websiteLogoWithoutBackdrop,
} from '../scripts/generate-social-card.mjs';

describe('original-logo social sharing asset', () => {
  it('exports 1200 × 630 PNG with the exact cream background and a centred logo', async () => {
    const asset = readFileSync(new URL('../public/images/social-card.png', import.meta.url));
    expect(await sharp(asset).metadata()).toMatchObject({
      width: 1200,
      height: 630,
      format: 'png',
    });
    const { data, info } = await sharp(asset)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let left = 1200,
      right = 0,
      top = 630,
      bottom = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const pixel = Array.from(
          data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3),
        );
        if (x < 95 || x > 1105 || y < 170 || y > 460) expect(pixel).toEqual([234, 223, 216]);
        if (pixel.some((channel, index) => channel !== [234, 223, 216][index])) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
    expect(Math.abs((left + right) / 2 - 600)).toBeLessThan(10);
    expect(Math.abs((top + bottom) / 2 - 315)).toBeLessThan(15);
  });
  it('changes only backdrop transparency, retaining every original RGB colour channel', async () => {
    const { data } = await originalLogoWithoutBackdrop();
    const original = await sharp(
      new URL('../public/images/umiya-florist-logo-approved.png', import.meta.url).pathname,
    )
      .extract({ left: 280, top: 215, width: 1430, height: 370 })
      .ensureAlpha()
      .raw()
      .toBuffer();
    let changedColour = false;
    let opaqueLogoPixels = 0;
    for (let offset = 0; offset < data.length; offset += 4) {
      if (
        data[offset] !== original[offset] ||
        data[offset + 1] !== original[offset + 1] ||
        data[offset + 2] !== original[offset + 2]
      )
        changedColour = true;
      if (data[offset + 3] === 255) opaqueLogoPixels++;
    }
    expect(changedColour).toBe(false);
    expect(opaqueLogoPixels).toBeGreaterThan(20000);
    expect(data[3]).toBe(0);
    const websiteLogo = await websiteLogoWithoutBackdrop();
    const colour = socialCardLogoColour!
      .slice(1)
      .match(/../g)!
      .map((value) => parseInt(value, 16));
    let alteredShape = false,
      wrongColour = false;
    for (let offset = 0; offset < data.length; offset += 4) {
      if (websiteLogo.data[offset + 3] !== data[offset + 3]) alteredShape = true;
      if (
        websiteLogo.data[offset + 3] &&
        colour.some((value, channel) => websiteLogo.data[offset + channel] !== value)
      )
        wrongColour = true;
    }
    expect(alteredShape).toBe(false);
    expect(wrongColour).toBe(false);
  });
});
