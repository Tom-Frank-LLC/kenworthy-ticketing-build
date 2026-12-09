/**
 * The arithmetic behind ImageCropDialog: a fixed-shape frame over a photo the
 * user zooms and drags. Kept apart from the component so it can be tested
 * without a DOM.
 *
 * The state is a zoom and the point of the photo at the frame's centre, as a
 * fraction of the photo (0..1 across, 0..1 down). Fractions, not pixels, so the
 * crop survives the frame being resized (a phone rotating, a window narrowing).
 *
 * Zoom 1 is "cover": the photo just fills the frame on its tighter side, which
 * is the most of the photo a crop of this shape can keep. The photo is never
 * allowed to leave a gap inside the frame.
 */

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

export interface CropState {
  zoom: number;
  /** The photo point at the frame's centre, as a fraction of its width. */
  cx: number;
  /** The same, as a fraction of its height. */
  cy: number;
}

export interface Size {
  w: number;
  h: number;
}

export const INITIAL_CROP: CropState = { zoom: 1, cx: 0.5, cy: 0.5 };

/** The photo's drawn size inside the frame at this zoom. */
export function displayedSize(image: Size, frame: Size, zoom: number): Size {
  const cover = Math.max(frame.w / image.w, frame.h / image.h);
  return { w: image.w * cover * zoom, h: image.h * cover * zoom };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Pulls the centre back so no edge of the photo shows inside the frame. */
export function clampCrop(state: CropState, image: Size, frame: Size): CropState {
  const zoom = clamp(state.zoom, MIN_ZOOM, MAX_ZOOM);
  const d = displayedSize(image, frame, zoom);
  const hx = frame.w / (2 * d.w);
  const hy = frame.h / (2 * d.h);
  return { zoom, cx: clamp(state.cx, hx, 1 - hx), cy: clamp(state.cy, hy, 1 - hy) };
}

/** Dragging the photo by (dx, dy) screen pixels moves the centre the other way. */
export function panBy(state: CropState, dx: number, dy: number, image: Size, frame: Size): CropState {
  const d = displayedSize(image, frame, state.zoom);
  return clampCrop({ ...state, cx: state.cx - dx / d.w, cy: state.cy - dy / d.h }, image, frame);
}

/** Where to draw the photo inside the frame: its top-left corner and size, in CSS pixels. */
export function placement(state: CropState, image: Size, frame: Size): { x: number; y: number; w: number; h: number } {
  const d = displayedSize(image, frame, state.zoom);
  return { x: frame.w / 2 - state.cx * d.w, y: frame.h / 2 - state.cy * d.h, w: d.w, h: d.h };
}

/**
 * The part of the original photo the frame shows, in the photo's own pixels.
 * This is what gets drawn to the output canvas.
 */
export function sourceRect(state: CropState, image: Size, frame: Size): { sx: number; sy: number; sw: number; sh: number } {
  const d = displayedSize(image, frame, state.zoom);
  const sw = (image.w * frame.w) / d.w;
  const sh = (image.h * frame.h) / d.h;
  return { sx: state.cx * image.w - sw / 2, sy: state.cy * image.h - sh / 2, sw, sh };
}

/**
 * The output size: `maxWidth` wide at the frame's shape, but never wider than
 * the pixels actually kept, so a small photo is not blown up into a soft one.
 */
export function outputSize(sourceWidth: number, aspect: number, maxWidth: number): Size {
  const w = Math.max(1, Math.round(Math.min(maxWidth, sourceWidth)));
  return { w, h: Math.max(1, Math.round(w / aspect)) };
}
