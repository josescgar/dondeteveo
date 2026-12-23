import { describe, expect, it } from "vitest";

import {
  dayOffsetFromMinutes,
  formatMinutesAsClock,
  formatPaceValue,
  parseFinishTimeToMinutes,
  parsePaceToMinutesPerKm,
  parseShareState,
  serializeShareState,
} from "./share-state";

describe("share state helpers", () => {
  it("formats a pace as the planner writes it, rounding to the second", () => {
    expect(formatPaceValue(5)).toBe("05:00");
    expect(formatPaceValue(225 / 42.195)).toBe("05:20");
    expect(formatPaceValue(4.9999)).toBe("05:00");
  });

  it("serializes and parses a share state", () => {
    const serialized = serializeShareState({
      mode: "pace",
      value: "05:00",
      name: "Pepe",
    });
    const parsed = parseShareState(serialized);

    expect(parsed).toEqual({ mode: "pace", value: "05:00", name: "Pepe" });
  });

  it("parses finish time strings", () => {
    expect(parseFinishTimeToMinutes("01:45:00")).toBe(105);
  });

  it("parses pace strings", () => {
    expect(parsePaceToMinutesPerKm("04:45")).toBe(4.75);
  });

  it("rejects invalid time fragments", () => {
    expect(parsePaceToMinutesPerKm("05:99")).toBeNull();
    expect(parsePaceToMinutesPerKm("00:00")).toBeNull();
    expect(parseFinishTimeToMinutes("1:45")).toBeNull();
    expect(parseFinishTimeToMinutes("01:99:99")).toBeNull();
    expect(parseFinishTimeToMinutes("00:00:00")).toBeNull();
    expect(parseShareState("mode=pace&value=00:00")).toBeNull();
    expect(parseShareState("mode=finish&value=00:00:00")).toBeNull();
  });

  it("formats minutes as a clock string", () => {
    expect(formatMinutesAsClock(612)).toBe("10:12");
  });

  it("wraps clock times past midnight", () => {
    expect(formatMinutesAsClock(1500)).toBe("01:00");
    expect(formatMinutesAsClock(2880)).toBe("00:00");
  });

  it("round-trips wave index through serialize and parse", () => {
    const serialized = serializeShareState({
      mode: "pace",
      value: "05:00",
      wave: 1,
    });
    const parsed = parseShareState(serialized);

    expect(parsed).toEqual({ mode: "pace", value: "05:00", wave: 1 });
  });

  it("parses fragment without wave as undefined", () => {
    const parsed = parseShareState("mode=pace&value=05%3A00");

    expect(parsed).not.toBeNull();
    expect(parsed!.wave).toBeUndefined();
  });

  it("parses wave=0 correctly", () => {
    const parsed = parseShareState("mode=pace&value=05%3A00&wave=0");

    expect(parsed).not.toBeNull();
    expect(parsed!.wave).toBe(0);
  });

  it.each(["", "1e0", "-1", "1.5", "abc", " 1", "0x1"])(
    "drops a malformed wave (%j) but keeps the rest of the link",
    (wave) => {
      expect(
        parseShareState(
          `mode=pace&value=05%3A00&name=Maria&wave=${encodeURIComponent(wave)}`,
        ),
      ).toEqual({ mode: "pace", value: "05:00", name: "Maria" });
    },
  );

  it("accepts a plain digit wave index", () => {
    expect(parseShareState("mode=pace&value=05%3A00&wave=3")).toEqual({
      mode: "pace",
      value: "05:00",
      wave: 3,
    });
  });

  it("still rejects a wholly invalid fragment even with a valid wave", () => {
    expect(parseShareState("mode=walk&value=05%3A00&wave=1")).toBeNull();
    expect(parseShareState("mode=pace&value=99%3A99&wave=1")).toBeNull();
    expect(parseShareState("wave=1")).toBeNull();
  });

  it("returns a no-pace state when value is missing from the fragment", () => {
    const parsed = parseShareState("mode=pace");

    expect(parsed).toEqual({ mode: "pace" });
  });

  it("returns a no-pace state when value is present but empty", () => {
    const parsed = parseShareState("mode=pace&value=");

    expect(parsed).toEqual({ mode: "pace" });
  });

  it("preserves name and wave when value is empty", () => {
    const parsed = parseShareState("mode=pace&value=&name=Maria&wave=1");

    expect(parsed).toEqual({ mode: "pace", name: "Maria", wave: 1 });
  });

  it("omits empty value when serializing", () => {
    const serialized = serializeShareState({
      mode: "pace",
      value: "",
      name: "Maria",
    });

    expect(serialized).not.toContain("value=");
    expect(parseShareState(serialized)).toEqual({
      mode: "pace",
      name: "Maria",
    });
  });

  it("computes day offset from minutes", () => {
    expect(dayOffsetFromMinutes(600)).toBe(0);
    expect(dayOffsetFromMinutes(1440)).toBe(1);
    expect(dayOffsetFromMinutes(1500)).toBe(1);
    expect(dayOffsetFromMinutes(2880)).toBe(2);
  });
});
