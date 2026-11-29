import { describe, expect, it } from "vitest";

import { getDictionary } from "../../lib/i18n";
import {
  buildShareHref,
  buildWavePlannerMessages,
  getDefaultShareValue,
  getPlannerLinkHref,
  getShareWave,
  getWaveDescribedBy,
  isValidShareValue,
  isWaveChoiceMissing,
  maskTimeInput,
  parseWaveSelectValue,
  toWaveSelectValue,
  validateNickname,
  WAVE_ERROR_ID,
  WAVE_SELECT_ID,
  WAVE_SELECT_UNKNOWN,
  WAVE_SELECT_UNSET,
  WAVE_SPREAD_HINT_ID,
} from "./share-planner.logic";

const wavedMeta = {
  startTime: "08:15",
  timezone: "Europe/Madrid",
  waves: [
    { label: "Wave 1", startTime: "08:15" },
    { label: "Wave 2", startTime: "08:35" },
    { label: "Wave 3", startTime: "09:35" },
  ],
};

describe("wave choice", () => {
  it("parses select values into a choice", () => {
    expect(parseWaveSelectValue(WAVE_SELECT_UNSET, 3)).toEqual({
      kind: "unset",
    });
    expect(parseWaveSelectValue(WAVE_SELECT_UNKNOWN, 3)).toEqual({
      kind: "unknown",
    });
    expect(parseWaveSelectValue("2", 3)).toEqual({ kind: "wave", index: 2 });
  });

  it("treats out-of-range or malformed values as unset", () => {
    expect(parseWaveSelectValue("3", 3)).toEqual({ kind: "unset" });
    expect(parseWaveSelectValue("-1", 3)).toEqual({ kind: "unset" });
    expect(parseWaveSelectValue("1.5", 3)).toEqual({ kind: "unset" });
  });

  it("round-trips choices through select values", () => {
    for (const raw of [WAVE_SELECT_UNSET, WAVE_SELECT_UNKNOWN, "0", "2"]) {
      expect(toWaveSelectValue(parseWaveSelectValue(raw, 3))).toBe(raw);
    }
  });

  it("only encodes a known wave in the share state", () => {
    expect(getShareWave({ kind: "wave", index: 1 })).toBe(1);
    expect(getShareWave({ kind: "unknown" })).toBeUndefined();
    expect(getShareWave({ kind: "unset" })).toBeUndefined();
  });

  it("requires an answer only on editions with waves", () => {
    expect(isWaveChoiceMissing(3, { kind: "unset" })).toBe(true);
    expect(isWaveChoiceMissing(3, { kind: "unknown" })).toBe(false);
    expect(isWaveChoiceMissing(3, { kind: "wave", index: 0 })).toBe(false);
    expect(isWaveChoiceMissing(0, { kind: "unset" })).toBe(false);
  });

  it("omits the wave from the href when the runner doesn't know it", () => {
    const href = buildShareHref({
      locale: "en",
      raceSlug: "valencia-marathon",
      year: "2026",
      mode: "pace",
      value: "05:00",
      name: "",
      wave: getShareWave({ kind: "unknown" }),
    });

    expect(href).not.toContain("wave=");
  });
});

describe("getPlannerLinkHref", () => {
  const shareHref = "/en/share/valencia-marathon/2026/#mode=pace";

  it("points at the picker while the wave question is unanswered", () => {
    expect(getPlannerLinkHref(3, { kind: "unset" }, shareHref)).toBe(
      `#${WAVE_SELECT_ID}`,
    );
  });

  it("is the share link once the wave is answered", () => {
    expect(getPlannerLinkHref(3, { kind: "unknown" }, shareHref)).toBe(
      shareHref,
    );
    expect(getPlannerLinkHref(3, { kind: "wave", index: 0 }, shareHref)).toBe(
      shareHref,
    );
  });

  it("is always the share link on editions without waves", () => {
    expect(getPlannerLinkHref(0, { kind: "unset" }, shareHref)).toBe(shareHref);
  });
});

describe("getWaveDescribedBy", () => {
  it("lists the hint and the error ids that are shown", () => {
    expect(getWaveDescribedBy(false, false)).toBeUndefined();
    expect(getWaveDescribedBy(true, false)).toBe(WAVE_SPREAD_HINT_ID);
    expect(getWaveDescribedBy(false, true)).toBe(WAVE_ERROR_ID);
    expect(getWaveDescribedBy(true, true)).toBe(
      `${WAVE_SPREAD_HINT_ID} ${WAVE_ERROR_ID}`,
    );
  });
});

describe("buildWavePlannerMessages", () => {
  const en = getDictionary("en");
  const es = getDictionary("es");

  it("explains the wave spread and hides the fallback warning by default", () => {
    const messages = buildWavePlannerMessages(en, wavedMeta, {
      kind: "unset",
    });

    expect(messages.spreadHint).toContain("80 min");
    expect(messages.unknownOptionLabel).toContain("08:15");
    expect(messages.fallbackWarning).toBeNull();
  });

  it("warns with the general start and timezone when the wave is unknown", () => {
    const messages = buildWavePlannerMessages(es, wavedMeta, {
      kind: "unknown",
    });

    expect(messages.fallbackWarning).toBe(
      "Las horas se calcularán desde la salida general, a las 08:15 (Europe/Madrid). Algunas salidas son hasta 80 min más tarde, así que quienes te animen podrían llegar demasiado pronto.",
    );
  });

  it("drops the spread sentences when no wave starts after the general start", () => {
    const meta = {
      startTime: "08:30",
      timezone: "Europe/Madrid",
      waves: [
        { label: "Wheelchair", startTime: "08:29" },
        { label: "General", startTime: "08:30" },
      ],
    };
    const messages = buildWavePlannerMessages(en, meta, { kind: "unknown" });

    expect(messages.spreadHint).toBeNull();
    expect(messages.fallbackWarning).toBe(
      "Times will be counted from the general start at 08:30 (Europe/Madrid).",
    );
  });

  it("leaves no unfilled template tokens", () => {
    for (const dictionary of [en, es]) {
      const messages = buildWavePlannerMessages(dictionary, wavedMeta, {
        kind: "unknown",
      });
      for (const text of Object.values(messages)) {
        expect(text).not.toMatch(/\{\w+\}/);
      }
    }
  });
});

describe("share planner logic", () => {
  it("builds a share href with fragment state", () => {
    const href = buildShareHref({
      locale: "en",
      raceSlug: "carrera-triana-los-remedios-10k",
      year: "2026",
      mode: "pace",
      value: "05:00",
      name: "Pepe",
    });

    expect(href).toContain("/en/share/carrera-triana-los-remedios-10k/2026/#");
    expect(href).toContain("mode=pace");
  });

  it("includes wave in share href when provided", () => {
    const href = buildShareHref({
      locale: "en",
      raceSlug: "carrera-triana-los-remedios-10k",
      year: "2026",
      mode: "pace",
      value: "05:00",
      name: "",
      wave: 1,
    });

    expect(href).toContain("wave=1");
  });

  it("does not include an empty value in the share href fragment", () => {
    const href = buildShareHref({
      locale: "en",
      raceSlug: "carrera-triana-los-remedios-10k",
      year: "2026",
      mode: "pace",
      value: "",
      name: "Maria",
    });

    expect(href).toContain("mode=pace");
    expect(href).not.toContain("value=");
    expect(href).toContain("name=Maria");
  });

  it("does not include wave in share href when undefined", () => {
    const href = buildShareHref({
      locale: "en",
      raceSlug: "carrera-triana-los-remedios-10k",
      year: "2026",
      mode: "pace",
      value: "05:00",
      name: "",
    });

    expect(href).not.toContain("wave=");
  });

  it("uses mode-specific default values", () => {
    expect(getDefaultShareValue("pace")).toBe("05:00");
    expect(getDefaultShareValue("finish")).toBe("01:45:00");
  });
});

describe("isValidShareValue", () => {
  it("accepts valid pace values", () => {
    expect(isValidShareValue("pace", "05:00")).toBe(true);
    expect(isValidShareValue("pace", "4:30")).toBe(true);
    expect(isValidShareValue("pace", "12:59")).toBe(true);
  });

  it("rejects invalid pace values", () => {
    expect(isValidShareValue("pace", "")).toBe(false);
    expect(isValidShareValue("pace", "abc")).toBe(false);
    expect(isValidShareValue("pace", "5:60")).toBe(false);
    expect(isValidShareValue("pace", "00:00")).toBe(false);
    expect(isValidShareValue("pace", "05:0")).toBe(false);
    expect(isValidShareValue("pace", "05:000")).toBe(false);
  });

  it("accepts valid finish time values", () => {
    expect(isValidShareValue("finish", "01:45:00")).toBe(true);
    expect(isValidShareValue("finish", "3:30:00")).toBe(true);
    expect(isValidShareValue("finish", "0:30:00")).toBe(true);
  });

  it("rejects invalid finish time values", () => {
    expect(isValidShareValue("finish", "")).toBe(false);
    expect(isValidShareValue("finish", "abc")).toBe(false);
    expect(isValidShareValue("finish", "01:60:00")).toBe(false);
    expect(isValidShareValue("finish", "01:00:60")).toBe(false);
    expect(isValidShareValue("finish", "00:00:00")).toBe(false);
    expect(isValidShareValue("finish", "1:45")).toBe(false);
  });
});

describe("validateNickname", () => {
  it("accepts empty string", () => {
    expect(validateNickname("")).toEqual({ valid: true });
  });

  it("accepts alphanumeric names", () => {
    expect(validateNickname("Runner42")).toEqual({ valid: true });
  });

  it("accepts accented characters", () => {
    expect(validateNickname("José")).toEqual({ valid: true });
  });

  it("accepts spaces", () => {
    expect(validateNickname("José López")).toEqual({ valid: true });
  });

  it("accepts basic punctuation: apostrophe, period, hyphen", () => {
    expect(validateNickname("O'Brien")).toEqual({ valid: true });
    expect(validateNickname("Dr. Smith")).toEqual({ valid: true });
    expect(validateNickname("Jean-Luc")).toEqual({ valid: true });
  });

  it("accepts name at exactly 30 characters", () => {
    expect(validateNickname("a".repeat(30))).toEqual({ valid: true });
  });

  it("rejects name over 30 characters", () => {
    expect(validateNickname("a".repeat(31))).toEqual({
      valid: false,
      reason: "too-long",
    });
  });

  it("rejects URL-problematic characters", () => {
    for (const char of ["#", "&", "=", "+"]) {
      expect(validateNickname(`foo${char}bar`)).toEqual({
        valid: false,
        reason: "invalid-characters",
      });
    }
  });

  it("rejects control characters", () => {
    expect(validateNickname("foo\x00bar")).toEqual({
      valid: false,
      reason: "invalid-characters",
    });
  });

  it("checks characters before length", () => {
    const longInvalid = "#".repeat(31);
    expect(validateNickname(longInvalid)).toEqual({
      valid: false,
      reason: "invalid-characters",
    });
  });
});

describe("maskTimeInput", () => {
  it("strips non-digit characters", () => {
    expect(maskTimeInput("ab12cd", "pace")).toBe("12");
    expect(maskTimeInput("a1b2c3d4", "finish")).toBe("12:34");
  });

  it("auto-inserts colon for pace every 2 digits", () => {
    expect(maskTimeInput("0", "pace")).toBe("0");
    expect(maskTimeInput("05", "pace")).toBe("05");
    expect(maskTimeInput("053", "pace")).toBe("05:3");
    expect(maskTimeInput("0500", "pace")).toBe("05:00");
  });

  it("auto-inserts colons for finish time every 2 digits", () => {
    expect(maskTimeInput("0", "finish")).toBe("0");
    expect(maskTimeInput("01", "finish")).toBe("01");
    expect(maskTimeInput("014", "finish")).toBe("01:4");
    expect(maskTimeInput("0145", "finish")).toBe("01:45");
    expect(maskTimeInput("01450", "finish")).toBe("01:45:0");
    expect(maskTimeInput("014500", "finish")).toBe("01:45:00");
  });

  it("truncates pace to 4 digits max", () => {
    expect(maskTimeInput("05001", "pace")).toBe("05:00");
  });

  it("truncates finish time to 6 digits max", () => {
    expect(maskTimeInput("0145001", "finish")).toBe("01:45:00");
  });

  it("returns empty string for empty input", () => {
    expect(maskTimeInput("", "pace")).toBe("");
    expect(maskTimeInput("", "finish")).toBe("");
  });
});
