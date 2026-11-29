import type { Locale } from "../../lib/config";
import { fillTemplate } from "../../lib/format";
import type { Dictionary } from "../../lib/i18n";
import type { StartBasis } from "../../lib/races/points";
import type { RacePointFeature } from "../../lib/races/schemas";
import {
  DEFAULT_PACE_MINUTES_PER_KM,
  dayOffsetFromMinutes,
  formatMinutesAsClock,
  parseFinishTimeToMinutes,
  parsePaceToMinutesPerKm,
  type ShareState,
} from "../../lib/share/share-state";

export type PredictedPoint = {
  id: string;
  label: string;
  kind: "split" | "cheer-point";
  distanceKm: number;
  predictedTime: string;
  dayOffset: number;
  safetyMarginMinutes: number;
  earliestTime: string;
  earliestDayOffset: number;
  latestTime: string;
  latestDayOffset: number;
};

export type PredictedRouteSelection = {
  predictedTime: string;
  dayOffset: number;
  safetyMarginMinutes: number;
  earliestTime: string;
  earliestDayOffset: number;
  latestTime: string;
  latestDayOffset: number;
};

export const CHECKPOINT_SAFETY_MARGIN_MINUTES = 5;

export const resolvePaceMinutesPerKm = (
  state: ShareState,
  raceDistanceKm: number,
): number | null => {
  if (!state.value) {
    return DEFAULT_PACE_MINUTES_PER_KM;
  }

  if (state.mode === "pace") {
    return parsePaceToMinutesPerKm(state.value);
  }

  const finishMinutes = parseFinishTimeToMinutes(state.value);
  if (finishMinutes === null) {
    return null;
  }

  return finishMinutes / raceDistanceKm;
};

const startClockMinutes = (startTime: string): number => {
  const [hours, minutes] = startTime.split(":").map(Number);
  return hours * 60 + minutes;
};

const buildClockPrediction = (clockMinutes: number) => ({
  time: formatMinutesAsClock(clockMinutes),
  dayOffset: dayOffsetFromMinutes(clockMinutes),
});

export const buildPredictedRouteSelection = (
  distanceKm: number,
  paceMinutesPerKm: number,
  raceStartTime: string,
): PredictedRouteSelection => {
  const clockMinutes =
    startClockMinutes(raceStartTime) + distanceKm * paceMinutesPerKm;
  const predictedClock = buildClockPrediction(clockMinutes);
  const earliestClock = buildClockPrediction(
    clockMinutes - CHECKPOINT_SAFETY_MARGIN_MINUTES,
  );
  const latestClock = buildClockPrediction(
    clockMinutes + CHECKPOINT_SAFETY_MARGIN_MINUTES,
  );

  return {
    predictedTime: predictedClock.time,
    dayOffset: predictedClock.dayOffset,
    safetyMarginMinutes: CHECKPOINT_SAFETY_MARGIN_MINUTES,
    earliestTime: earliestClock.time,
    earliestDayOffset: earliestClock.dayOffset,
    latestTime: latestClock.time,
    latestDayOffset: latestClock.dayOffset,
  };
};

export const getSpanishRaceConnector = (raceName: string): string => {
  const normalized = raceName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (
    normalized.startsWith("carrera") ||
    normalized.startsWith("media maraton")
  ) {
    return "en la";
  }

  if (
    normalized.startsWith("maraton") ||
    normalized.startsWith("medio maraton")
  ) {
    return "en el";
  }

  return "en";
};

export const getSharePageConnector = (
  locale: Locale,
  raceName: string,
  fallback: string,
): string => {
  if (locale === "es") {
    return getSpanishRaceConnector(raceName);
  }
  return fallback;
};

export const buildSharePageRaceLabel = (
  connector: string,
  raceName: string,
): string => `${connector} ${raceName}`;

/**
 * What the share view tells the spectator about the start the predicted times
 * are counted from. Editions without waves show nothing extra; a chosen wave is
 * stated; a missing wave (old links, or a runner who didn't know it) warns
 * that times assume the general start.
 */
export type StartBasisNotice =
  | { kind: "none" }
  | { kind: "wave"; text: string }
  | { kind: "general-fallback"; title: string; text: string };

export const buildStartBasisNotice = (
  dictionary: Pick<
    Dictionary,
    | "timesBasedOnWave"
    | "noWaveChosenTitle"
    | "generalStartAssumed"
    | "laterWavesSpread"
  >,
  basis: StartBasis,
  timezone: string,
): StartBasisNotice => {
  if (basis.kind === "single") {
    return { kind: "none" };
  }

  if (basis.kind === "wave") {
    return {
      kind: "wave",
      text: fillTemplate(dictionary.timesBasedOnWave, {
        wave: basis.waveLabel,
        time: basis.startTime,
        timezone,
      }),
    };
  }

  const assumed = fillTemplate(dictionary.generalStartAssumed, {
    time: basis.startTime,
    timezone,
  });

  return {
    kind: "general-fallback",
    title: dictionary.noWaveChosenTitle,
    text:
      basis.latestWaveDelayMinutes > 0
        ? `${assumed} ${fillTemplate(dictionary.laterWavesSpread, {
            minutes: basis.latestWaveDelayMinutes,
          })}`
        : assumed,
  };
};

export const buildPredictedPoints = (
  points: RacePointFeature[],
  paceMinutesPerKm: number,
  raceStartTime: string,
): PredictedPoint[] => {
  return points.map((point) => {
    const predictedClock = buildPredictedRouteSelection(
      point.properties.distanceKm,
      paceMinutesPerKm,
      raceStartTime,
    );

    return {
      id: point.properties.id,
      label: point.properties.label,
      kind: point.properties.kind,
      distanceKm: point.properties.distanceKm,
      predictedTime: predictedClock.predictedTime,
      dayOffset: predictedClock.dayOffset,
      safetyMarginMinutes: predictedClock.safetyMarginMinutes,
      earliestTime: predictedClock.earliestTime,
      earliestDayOffset: predictedClock.earliestDayOffset,
      latestTime: predictedClock.latestTime,
      latestDayOffset: predictedClock.latestDayOffset,
    };
  });
};
