import { describe, expect, it } from "vitest";

import type { RaceRouteCollection } from "./schemas";
import {
  buildRouteOutline,
  buildRouteShape,
  mixShapes,
  pointAtRatio,
  toPathData,
} from "./route-shape";

const routeOf = (coordinates: [number, number][]): RaceRouteCollection => ({
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates },
    },
  ],
});

// At the equator: 2 units east, then 1 north.
const route = routeOf([
  [0, 0],
  [0.02, 0],
  [0.02, 0.01],
]);

describe("buildRouteShape", () => {
  it("spaces samples by distance and keeps the proportions, north up", () => {
    expect(buildRouteShape(route, 4, 100)).toEqual({
      width: 100,
      height: 50,
      samples: [
        [0, 50],
        [50, 50],
        [100, 50],
        [100, 0],
      ],
    });
  });

  it("does not divide by zero when the route never moves", () => {
    const shape = buildRouteShape(
      routeOf([
        [1, 1],
        [1, 1],
      ]),
      3,
      100,
    );
    expect(shape.samples).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
  });

  it("draws an outline that starts at the start line", () => {
    expect(buildRouteOutline(route).path).toMatch(/^M0 50L/);
  });
});

describe("shape helpers", () => {
  it("writes compact path data", () => {
    expect(
      toPathData([
        [0, 1.26],
        [10, 20],
      ]),
    ).toBe("M0 1.3L10 20");
  });

  it("finds a point part of the way along and clamps the ratio", () => {
    const line: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
    ];
    expect(pointAtRatio(line, 0.75)).toEqual([10, 5]);
    expect(pointAtRatio(line, 2)).toEqual([10, 10]);
    expect(pointAtRatio(line, -1)).toEqual([0, 0]);
  });

  it("mixes two shapes", () => {
    expect(mixShapes([[0, 0]], [[10, 20]], 0.5)).toEqual([[5, 10]]);
  });
});
