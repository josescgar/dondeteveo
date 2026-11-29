import { describe, expect, it } from "vitest";

import {
  CHECKPOINT_SAFETY_MARGIN_MINUTES,
  buildPredictedPoints,
  buildPredictedRouteSelection,
  buildSharePageRaceLabel,
  buildStartBasisNotice,
  getSharePageConnector,
  getSpanishRaceConnector,
  resolvePaceMinutesPerKm,
} from "./share-view.logic";
import { getDictionary } from "../../lib/i18n";
import { resolveStartBasis } from "../../lib/races/points";
import { parseShareState } from "../../lib/share/share-state";

describe("buildStartBasisNotice", () => {
  const en = getDictionary("en");
  const es = getDictionary("es");
  const meta = {
    startTime: "08:15",
    waves: [
      { label: "Wave 1", startTime: "08:15" },
      { label: "Wave 9", startTime: "09:35" },
    ],
  };

  it("adds nothing for editions without waves", () => {
    expect(
      buildStartBasisNotice(
        en,
        resolveStartBasis({ startTime: "10:00" }),
        "Europe/Madrid",
      ),
    ).toEqual({ kind: "none" });
  });

  it("states the chosen wave and its race-local start time", () => {
    expect(
      buildStartBasisNotice(en, resolveStartBasis(meta, 1), "Europe/Madrid"),
    ).toEqual({
      kind: "wave",
      text: "Times calculated for Wave 9, starting at 09:35 (Europe/Madrid).",
    });
  });

  it("warns that times assume the general start for an old link without a wave", () => {
    const state = parseShareState("#mode=pace&value=05%3A00");
    expect(state).not.toBeNull();

    const notice = buildStartBasisNotice(
      es,
      resolveStartBasis(meta, state?.wave),
      "Europe/Madrid",
    );

    expect(notice).toEqual({
      kind: "general-fallback",
      title: "No se ha elegido cajón de salida",
      text: "Estas horas se calculan desde la salida general, a las 08:15 (Europe/Madrid). Algunos cajones salen hasta 80 min más tarde; si sale en uno de ellos, pasará más tarde de lo indicado.",
    });
  });

  it("warns for a wave index that does not exist in the edition", () => {
    expect(
      buildStartBasisNotice(en, resolveStartBasis(meta, 7), "Europe/Madrid")
        .kind,
    ).toBe("general-fallback");
  });
});

describe("getSpanishRaceConnector", () => {
  it('returns "en la" for names starting with "Carrera"', () => {
    expect(getSpanishRaceConnector("Carrera de la Mujer")).toBe("en la");
  });

  it('returns "en la" for names starting with "Media Maratón" (accent handling)', () => {
    expect(getSpanishRaceConnector("Media Maratón de Valencia")).toBe("en la");
  });

  it('returns "en el" for names starting with "Maratón"', () => {
    expect(getSpanishRaceConnector("Maratón de Sevilla")).toBe("en el");
  });

  it('returns "en el" for names starting with "Medio Maratón"', () => {
    expect(getSpanishRaceConnector("Medio Maratón de Madrid")).toBe("en el");
  });

  it('returns "en" for names without a recognized prefix', () => {
    expect(getSpanishRaceConnector("Valencia Ciudad del Running")).toBe("en");
  });
});

describe("getSharePageConnector", () => {
  it("returns the Spanish connector for es locale", () => {
    expect(getSharePageConnector("es", "Maratón de Sevilla", "for the")).toBe(
      "en el",
    );
  });

  it("returns the fallback for en locale", () => {
    expect(getSharePageConnector("en", "Maratón de Sevilla", "for the")).toBe(
      "for the",
    );
  });
});

describe("buildSharePageRaceLabel", () => {
  it("separates the connector from the race name in both locales", () => {
    expect(buildSharePageRaceLabel("en el", "Maratón de Sevilla")).toBe(
      "en el Maratón de Sevilla",
    );
    expect(buildSharePageRaceLabel("for the", "Valencia Marathon")).toBe(
      "for the Valencia Marathon",
    );
  });
});

describe("share view logic", () => {
  it("resolves pace from a finish target", () => {
    const pace = resolvePaceMinutesPerKm(
      { mode: "finish", value: "01:45:00" },
      21,
    );

    expect(pace).not.toBeNull();
  });

  it("falls back to the default pace when value is missing", () => {
    expect(resolvePaceMinutesPerKm({ mode: "pace" }, 10)).toBe(5);
    expect(resolvePaceMinutesPerKm({ mode: "finish" }, 42.195)).toBe(5);
  });

  it("builds predicted point times", () => {
    const points = [
      {
        properties: {
          id: "km-5",
          label: "5K split",
          kind: "split",
          distanceKm: 5,
        },
      },
    ] as never;

    const predicted = buildPredictedPoints(points, 5, "09:00");
    expect(predicted[0].predictedTime).toBe("09:25");
    expect(predicted[0].dayOffset).toBe(0);
    expect(predicted[0].earliestTime).toBe("09:20");
    expect(predicted[0].earliestDayOffset).toBe(0);
    expect(predicted[0].latestTime).toBe("09:30");
    expect(predicted[0].latestDayOffset).toBe(0);
    expect(predicted[0].safetyMarginMinutes).toBe(
      CHECKPOINT_SAFETY_MARGIN_MINUTES,
    );
  });

  it("adds a safety margin without changing the exact checkpoint time", () => {
    const points = [
      {
        properties: {
          id: "start",
          label: "Start",
          kind: "split",
          distanceKm: 0,
        },
      },
    ] as never;

    const predicted = buildPredictedPoints(points, 5, "23:58");
    expect(predicted[0].predictedTime).toBe("23:58");
    expect(predicted[0].dayOffset).toBe(0);
    expect(predicted[0].earliestTime).toBe("23:53");
    expect(predicted[0].earliestDayOffset).toBe(0);
    expect(predicted[0].latestTime).toBe("00:03");
    expect(predicted[0].latestDayOffset).toBe(1);
  });

  it("wraps times past midnight and sets dayOffset for overnight races", () => {
    const points = [
      {
        properties: {
          id: "km-80",
          label: "80K split",
          kind: "split",
          distanceKm: 80,
        },
      },
      {
        properties: {
          id: "km-160",
          label: "160K split",
          kind: "split",
          distanceKm: 160,
        },
      },
    ] as never;

    // Start at 23:00, pace 12 min/km → 80 km = 960 min → clock = 23:00 + 16:00 = 39:00 → wraps to 15:00, dayOffset 1
    const predicted = buildPredictedPoints(points, 12, "23:00");
    expect(predicted[0].predictedTime).toBe("15:00");
    expect(predicted[0].dayOffset).toBe(1);
    expect(predicted[0].earliestTime).toBe("14:55");
    expect(predicted[0].earliestDayOffset).toBe(1);
    expect(predicted[0].latestTime).toBe("15:05");
    expect(predicted[0].latestDayOffset).toBe(1);
    // 160 km = 1920 min → clock = 23:00 + 32:00 = 55:00 → wraps to 07:00, dayOffset 2
    expect(predicted[1].predictedTime).toBe("07:00");
    expect(predicted[1].dayOffset).toBe(2);
    expect(predicted[1].earliestTime).toBe("06:55");
    expect(predicted[1].earliestDayOffset).toBe(2);
    expect(predicted[1].latestTime).toBe("07:05");
    expect(predicted[1].latestDayOffset).toBe(2);
  });

  it("applies the same safety margin for finish-time shares", () => {
    const pace = resolvePaceMinutesPerKm(
      { mode: "finish", value: "01:45:00" },
      21,
    );

    expect(pace).not.toBeNull();

    const points = [
      {
        properties: {
          id: "km-21",
          label: "Finish",
          kind: "split",
          distanceKm: 21,
        },
      },
    ] as never;

    const predicted = buildPredictedPoints(points, pace!, "09:00");
    expect(predicted[0].predictedTime).toBe("10:45");
    expect(predicted[0].earliestTime).toBe("10:40");
    expect(predicted[0].latestTime).toBe("10:50");
  });

  it("builds a predicted passing time for any selected route point", () => {
    const predicted = buildPredictedRouteSelection(4.07, 5, "09:00");

    expect(predicted.predictedTime).toBe("09:20");
    expect(predicted.dayOffset).toBe(0);
    expect(predicted.earliestTime).toBe("09:15");
    expect(predicted.latestTime).toBe("09:25");
  });

  it("wraps selected route times across midnight", () => {
    const predicted = buildPredictedRouteSelection(20, 15, "23:30");

    expect(predicted.predictedTime).toBe("04:30");
    expect(predicted.dayOffset).toBe(1);
  });
});
