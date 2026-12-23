import { describe, expect, it } from "vitest";

import {
  getFullness,
  getHeroFrame,
  getLineY,
  HERO_MORPH_MS,
  HERO_REST_MS,
  HERO_RUN_MS,
  straightenCourse,
} from "./course-line.logic";
import {
  getPlanPreview,
  publishPlanPreview,
  subscribeToPlanPreview,
} from "./plan-preview";

const stops = [
  { km: 0, y: 10 },
  { km: 5, y: 110 },
  { km: 10, y: 130 },
];

describe("getFullness", () => {
  it("ranks a loop above a straight road and survives an empty shape", () => {
    expect(getFullness({ width: 80, height: 100 })).toBe(0.8);
    expect(getFullness({ width: 100, height: 5 })).toBe(0.05);
    expect(getFullness({ width: 0, height: 0 })).toBe(0);
  });
});

describe("getHeroFrame", () => {
  it("bends first, then runs, then rests before the next race", () => {
    expect(getHeroFrame(0)).toEqual({ morph: 0, run: 0, finished: false });
    expect(getHeroFrame(HERO_MORPH_MS)).toMatchObject({ morph: 1, run: 0 });
    expect(getHeroFrame(HERO_MORPH_MS + HERO_RUN_MS / 2).run).toBe(0.5);
    expect(getHeroFrame(HERO_MORPH_MS + HERO_RUN_MS)).toMatchObject({
      run: 1,
      finished: false,
    });
    expect(
      getHeroFrame(HERO_MORPH_MS + HERO_RUN_MS + HERO_REST_MS + 1).finished,
    ).toBe(true);
  });
});

describe("getLineY", () => {
  it("interpolates between stops and stays on the line at both ends", () => {
    expect(getLineY(stops, 2.5)).toBe(60);
    expect(getLineY(stops, 7.5)).toBe(120);
    expect(getLineY(stops, 0)).toBe(10);
    expect(getLineY(stops, 42)).toBe(130);
  });

  it("starts at the first stop even when it is after the start line", () => {
    expect(getLineY(stops.slice(1), 1)).toBe(110);
  });

  it("copes with two stops at the same km", () => {
    const shared = [stops[0], { km: 5, y: 50 }, { km: 5, y: 90 }];
    expect(getLineY(shared, 5)).toBe(50);
  });
});

describe("straightenCourse", () => {
  it("puts every sample on the vertical line", () => {
    expect(straightenCourse(3, stops, 10, 16)).toEqual([
      [16, 10],
      [16, 110],
      [16, 130],
    ]);
  });
});

describe("plan preview", () => {
  it("tells subscribers about new plans until they leave", () => {
    const seen: string[] = [];
    const leave = subscribeToPlanPreview((plan) => seen.push(plan.startTime));
    publishPlanPreview({ mode: "pace", value: "06:00", startTime: "09:00" });
    leave();
    publishPlanPreview({ mode: "pace", value: "06:00", startTime: "10:00" });
    expect(seen).toEqual(["09:00"]);
    expect(getPlanPreview()?.startTime).toBe("10:00");
  });
});
