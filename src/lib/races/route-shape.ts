import type { RaceRouteCollection } from "./schemas";

export type ShapePoint = [number, number];

/**
 * A course outline resampled at equal distances, so the sample index is
 * proportional to the race km. Two shapes with the same sample count can be
 * morphed into each other point by point.
 */
export type RouteShape = {
  width: number;
  height: number;
  samples: ShapePoint[];
};

/** A small ready-to-draw outline for lists. */
export type RouteOutline = { width: number; height: number; path: string };

const OUTLINE_SIZE = 100;
const OUTLINE_SAMPLES = 72;

const toRadians = (value: number): number => (value * Math.PI) / 180;

export const buildRouteShape = (
  route: RaceRouteCollection,
  sampleCount: number,
  size: number,
): RouteShape => {
  const coordinates = route.features.flatMap(
    (feature) => feature.geometry.coordinates,
  );
  // Flat projection around the start: plenty for the size of a race.
  const longitudeScale = Math.cos(toRadians(coordinates[0][1]));
  const plane = coordinates.map(([lng, lat]) => [lng * longitudeScale, -lat]);
  const cumulative = [0];
  for (let i = 1; i < plane.length; i += 1) {
    const [ax, ay] = plane[i - 1];
    const [bx, by] = plane[i];
    cumulative.push(cumulative[i - 1] + Math.hypot(bx - ax, by - ay));
  }

  const xs = plane.map(([x]) => x);
  const ys = plane.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const scale = size / (Math.max(spanX, spanY) || 1);
  const total = cumulative[cumulative.length - 1];

  const samples: ShapePoint[] = [];
  let segment = 1;
  for (let i = 0; i < sampleCount; i += 1) {
    const target = (total * i) / (sampleCount - 1);
    while (segment < plane.length - 1 && cumulative[segment] < target) {
      segment += 1;
    }
    const length = cumulative[segment] - cumulative[segment - 1];
    const ratio =
      length === 0 ? 0 : (target - cumulative[segment - 1]) / length;
    const [ax, ay] = plane[segment - 1];
    const [bx, by] = plane[segment];
    samples.push([
      Math.round((ax + (bx - ax) * ratio - minX) * scale),
      Math.round((ay + (by - ay) * ratio - minY) * scale),
    ]);
  }

  return {
    width: Math.round(spanX * scale),
    height: Math.round(spanY * scale),
    samples,
  };
};

export const toPathData = (samples: readonly ShapePoint[]): string =>
  samples
    .map(
      ([x, y], i) =>
        `${i === 0 ? "M" : "L"}${Number(x.toFixed(1))} ${Number(y.toFixed(1))}`,
    )
    .join("");

export const buildRouteOutline = (route: RaceRouteCollection): RouteOutline => {
  const { width, height, samples } = buildRouteShape(
    route,
    OUTLINE_SAMPLES,
    OUTLINE_SIZE,
  );
  return { width, height, path: toPathData(samples) };
};

/** The point at `ratio` (0 to 1) of the course. */
export const pointAtRatio = (
  samples: readonly ShapePoint[],
  ratio: number,
): ShapePoint => {
  const position = Math.min(1, Math.max(0, ratio)) * (samples.length - 1);
  const index = Math.min(samples.length - 2, Math.floor(position));
  const t = position - index;
  const [ax, ay] = samples[index];
  const [bx, by] = samples[index + 1];
  return [ax + (bx - ax) * t, ay + (by - ay) * t];
};

/** `from` bent towards `to`; both need the same number of samples. */
export const mixShapes = (
  from: readonly ShapePoint[],
  to: readonly ShapePoint[],
  t: number,
): ShapePoint[] =>
  to.map(([x, y], i) => [
    from[i][0] + (x - from[i][0]) * t,
    from[i][1] + (y - from[i][1]) * t,
  ]);
