/** One pixel on the frozen picture, in the picture's own coordinates. */
export interface PickPoint {
  x: number;
  y: number;
}

/** Top-left of the image shown in the viewport, in image pixels. */
export interface LookCamera {
  x: number;
  y: number;
}

/** One colour line and where it sits on the picture, when its offset is a number. */
export interface LookEntry {
  text: string;
  at: PickPoint | null;
}