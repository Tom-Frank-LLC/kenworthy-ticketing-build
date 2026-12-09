import { describe, expect, it } from 'vitest';
import { INITIAL_CROP, clampCrop, displayedSize, outputSize, panBy, placement, sourceRect } from './imageCrop';

const frame = { w: 320, h: 180 }; // 16:9

describe('displayedSize', () => {
  it('covers the frame at zoom 1 on the tighter side', () => {
    // A 4:3 photo in a 16:9 frame fills the width and overflows the height.
    expect(displayedSize({ w: 4000, h: 3000 }, frame, 1)).toEqual({ w: 320, h: 240 });
    // A tall photo fills the width too.
    expect(displayedSize({ w: 1000, h: 3000 }, frame, 1)).toEqual({ w: 320, h: 960 });
    // A very wide one fills the height.
    expect(displayedSize({ w: 4000, h: 1000 }, frame, 1)).toEqual({ w: 720, h: 180 });
  });
});

describe('sourceRect', () => {
  it('at zoom 1, centred, keeps the full width of a 4:3 photo and its middle band', () => {
    const r = sourceRect(INITIAL_CROP, { w: 4000, h: 3000 }, frame);
    expect(r.sw).toBeCloseTo(4000);
    expect(r.sh).toBeCloseTo(2250);
    expect(r.sx).toBeCloseTo(0);
    expect(r.sy).toBeCloseTo(375);
  });

  it('at zoom 2 keeps half the width, around the chosen centre', () => {
    const r = sourceRect({ zoom: 2, cx: 0.5, cy: 0.5 }, { w: 4000, h: 3000 }, frame);
    expect(r.sw).toBeCloseTo(2000);
    expect(r.sh).toBeCloseTo(1125);
    expect(r.sx).toBeCloseTo(1000);
  });

  it('keeps the frame shape whatever the photo', () => {
    for (const image of [{ w: 4000, h: 3000 }, { w: 900, h: 1600 }, { w: 5000, h: 800 }]) {
      const r = sourceRect({ zoom: 1.7, cx: 0.5, cy: 0.5 }, image, frame);
      expect(r.sw / r.sh).toBeCloseTo(16 / 9);
    }
  });
});

describe('clampCrop and panBy', () => {
  const image = { w: 4000, h: 3000 };

  it('never lets an edge of the photo into the frame', () => {
    const c = clampCrop({ zoom: 1, cx: 0, cy: 1 }, image, frame);
    const r = sourceRect(c, image, frame);
    expect(r.sx).toBeCloseTo(0);
    expect(r.sy + r.sh).toBeCloseTo(3000);
  });

  it('dragging right moves the centre left, and stops at the edge', () => {
    const z2 = { zoom: 2, cx: 0.5, cy: 0.5 };
    const moved = panBy(z2, 64, 0, image, frame); // 64px of a 640px-wide drawn photo
    expect(moved.cx).toBeCloseTo(0.4);
    const far = panBy(z2, 10_000, 0, image, frame);
    expect(sourceRect(far, image, frame).sx).toBeCloseTo(0);
  });

  it('limits zoom to 1–4', () => {
    expect(clampCrop({ zoom: 0.2, cx: 0.5, cy: 0.5 }, image, frame).zoom).toBe(1);
    expect(clampCrop({ zoom: 9, cx: 0.5, cy: 0.5 }, image, frame).zoom).toBe(4);
  });

  it('placement and sourceRect agree about what the frame shows', () => {
    const c = { zoom: 1.5, cx: 0.3, cy: 0.6 };
    const p = placement(c, image, frame);
    const r = sourceRect(c, image, frame);
    // The frame's left edge (x = 0) sits -p.x into the drawn photo.
    expect((-p.x / p.w) * image.w).toBeCloseTo(r.sx);
    expect((-p.y / p.h) * image.h).toBeCloseTo(r.sy);
  });
});

describe('outputSize', () => {
  it('caps at the max width, at the frame shape', () => {
    expect(outputSize(4000, 16 / 9, 1600)).toEqual({ w: 1600, h: 900 });
  });
  it('never enlarges a small crop', () => {
    expect(outputSize(800, 16 / 9, 1600)).toEqual({ w: 800, h: 450 });
  });
});
