import type {
  RaceMeta,
  RacePointFeature,
  RacePointsCollection,
} from "./schemas";

export const resolveStartTime = (
  meta: Pick<RaceMeta, "startTime" | "waves">,
  waveIndex?: number,
): string => {
  if (
    meta.waves &&
    waveIndex !== undefined &&
    waveIndex >= 0 &&
    waveIndex < meta.waves.length
  ) {
    return meta.waves[waveIndex].startTime;
  }
  return meta.startTime;
};

const clockToMinutes = (clock: string): number => {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
};

/**
 * How many minutes after the general start (`meta.startTime`) the latest wave
 * starts. 0 when the edition has no waves or no wave starts later.
 */
export const getLatestWaveDelayMinutes = (
  meta: Pick<RaceMeta, "startTime" | "waves">,
): number => {
  if (!meta.waves || meta.waves.length === 0) return 0;
  const general = clockToMinutes(meta.startTime);
  const latest = Math.max(
    ...meta.waves.map((wave) => clockToMinutes(wave.startTime)),
  );
  return Math.max(0, latest - general);
};

/**
 * Which start the predicted times are counted from:
 * - `single`: the edition has no waves, so the general start is the only one.
 * - `wave`: a known wave was chosen.
 * - `general-fallback`: the edition has waves but none (or an unknown one) was
 *   chosen, so times assume the general start and may be early.
 */
export type StartBasis =
  | { kind: "single"; startTime: string }
  | { kind: "wave"; waveLabel: string; startTime: string }
  | {
      kind: "general-fallback";
      startTime: string;
      latestWaveDelayMinutes: number;
    };

export const resolveStartBasis = (
  meta: Pick<RaceMeta, "startTime" | "waves">,
  waveIndex?: number,
): StartBasis => {
  if (!meta.waves || meta.waves.length === 0) {
    return { kind: "single", startTime: meta.startTime };
  }

  const wave = waveIndex === undefined ? undefined : meta.waves[waveIndex];
  if (wave && waveIndex !== undefined && waveIndex >= 0) {
    return { kind: "wave", waveLabel: wave.label, startTime: wave.startTime };
  }

  return {
    kind: "general-fallback",
    startTime: meta.startTime,
    latestWaveDelayMinutes: getLatestWaveDelayMinutes(meta),
  };
};

export const getPointSummaries = (
  points: RacePointsCollection,
): RacePointFeature[] =>
  [...points.features].sort(
    (left, right) => left.properties.distanceKm - right.properties.distanceKm,
  );

/** Cheer points only, ordered by distance from the start. */
export const getCheerPoints = (
  points: RacePointsCollection,
): RacePointFeature[] =>
  getPointSummaries(points).filter(
    (point) => point.properties.kind === "cheer-point",
  );
