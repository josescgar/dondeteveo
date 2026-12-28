import { describe, expect, it } from "vitest";

import type { Position } from "../lib/geo.ts";
import { divergingStretches, formatStretch } from "./compare-routes.logic.ts";

/** One thousandth of a degree is about 111 m along the equator. */
const STRAIGHT: Position[] = [
  [0, 0],
  [0.1, 0],
];

describe("divergingStretches", () => {
  it("finds nothing between two drawings of one course", () => {
    const redrawn: Position[] = [
      [0, 0.0001],
      [0.03, -0.0002],
      [0.1, 0.0001],
    ];
    expect(divergingStretches(STRAIGHT, redrawn)).toEqual([]);
  });

  it("ignores the direction of the course", () => {
    expect(divergingStretches(STRAIGHT, STRAIGHT.toReversed())).toEqual([]);
  });

  it("locates a detour and its largest gap", () => {
    const detour: Position[] = [
      [0, 0],
      [0.04, 0],
      [0.045, 0.003],
      [0.05, 0],
      [0.1, 0],
    ];
    const stretches = divergingStretches(detour, STRAIGHT);

    expect(stretches).toHaveLength(1);
    const [stretch] = stretches;
    expect(stretch.fromKm).toBeGreaterThan(4.4);
    expect(stretch.toKm).toBeLessThan(5.8);
    expect(stretch.maxGapKm).toBeCloseTo(0.33, 1);
    expect(stretch.at[0]).toBeCloseTo(0.045, 3);
    expect(formatStretch(stretch)).toContain("(lat, lon)");
  });

  it("sees a missing tail from the longer line only", () => {
    const short: Position[] = [
      [0, 0],
      [0.05, 0],
    ];
    expect(divergingStretches(short, STRAIGHT)).toEqual([]);
    expect(divergingStretches(STRAIGHT, short)).toHaveLength(1);
  });

  it("keeps separate detours apart", () => {
    const twice: Position[] = [
      [0, 0],
      [0.02, 0.002],
      [0.04, 0],
      [0.06, 0],
      [0.08, 0.002],
      [0.1, 0],
    ];
    expect(divergingStretches(twice, STRAIGHT)).toHaveLength(2);
  });
});
