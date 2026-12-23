import type { ShapePoint } from "../../lib/races/route-shape";

export type HeroRace = {
  href: string;
  name: string;
  date: string;
  distanceKm: number;
  samples: ShapePoint[];
  cheerKms: number[];
};

export const HERO_SIZE = 1000;
export const HERO_SAMPLES = 140;
export const HERO_RACE_COUNT = 5;

/**
 * How much of the square a course fills, 0 (a straight road) to 1. The home
 * page shows the fullest ones: point-to-point races are little more than a dash.
 */
export const getFullness = ({
  width,
  height,
}: {
  width: number;
  height: number;
}): number => Math.min(width, height) / (Math.max(width, height) || 1);

export const HERO_MORPH_MS = 1100;
export const HERO_RUN_MS = 7000;
export const HERO_REST_MS = 900;

export type HeroFrame = {
  /** 0 = still the previous course, 1 = fully this one. */
  morph: number;
  /** Share of the course already covered, 0 to 1. */
  run: number;
  finished: boolean;
};

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

export const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

export const getHeroFrame = (elapsedMs: number): HeroFrame => ({
  morph: easeInOut(clamp(elapsedMs / HERO_MORPH_MS)),
  run: clamp((elapsedMs - HERO_MORPH_MS) / HERO_RUN_MS),
  finished: elapsedMs > HERO_MORPH_MS + HERO_RUN_MS + HERO_REST_MS,
});

export type LineStop = { km: number; y: number };

/**
 * Height of a km on the vertical line. Rows have different heights, so km are
 * interpolated between the two stops around them.
 */
export const getLineY = (stops: readonly LineStop[], km: number): number => {
  const next = stops.findIndex((stop) => stop.km >= km);
  if (next === 0) return stops[0].y;
  if (next === -1) return stops[stops.length - 1].y;
  const before = stops[next - 1];
  const after = stops[next];
  const ratio = (km - before.km) / (after.km - before.km);
  return before.y + (after.y - before.y) * ratio;
};

/** The same course as a straight vertical line at `x`, sample by sample. */
export const straightenCourse = (
  sampleCount: number,
  stops: readonly LineStop[],
  distanceKm: number,
  x: number,
): ShapePoint[] =>
  Array.from({ length: sampleCount }, (_, i) => [
    x,
    getLineY(stops, (i / (sampleCount - 1)) * distanceKm),
  ]);
