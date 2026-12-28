/** Measures where one course leaves another. Used by `scripts/compare-routes.ts`. */
import {
  distanceToLineKm,
  lineLengthKm,
  positionAlongLine,
  type Position,
} from "../lib/geo.ts";

/** Two tracks of the same course drawn by different people stay well within this. */
export const SAME_COURSE_TOLERANCE_KM = 0.05;
/** Distance between the places where the gap is measured. */
export const SAMPLE_STEP_KM = 0.02;
/** Gaps closer together than this are reported as one stretch. */
export const MERGE_WITHIN_KM = 0.1;

export type Stretch = {
  fromKm: number;
  toKm: number;
  maxGapKm: number;
  /** Where the gap is largest, on the measured line. */
  at: Position;
};

const samplesOf = (line: readonly Position[]) => {
  const total = lineLengthKm(line);
  const steps = Math.max(1, Math.ceil(total / SAMPLE_STEP_KM));
  return Array.from({ length: steps + 1 }, (_, index) => {
    const km = (total * index) / steps;
    return { km, position: positionAlongLine(line, km) };
  });
};

/** Stretches of `line` further than `toleranceKm` from `other`, in order. */
export const divergingStretches = (
  line: readonly Position[],
  other: readonly Position[],
  toleranceKm = SAME_COURSE_TOLERANCE_KM,
): Stretch[] => {
  const stretches: Stretch[] = [];
  for (const { km, position } of samplesOf(line)) {
    const gapKm = distanceToLineKm(position, other);
    if (gapKm <= toleranceKm) continue;
    const last = stretches.at(-1);
    if (last && km - last.toKm <= MERGE_WITHIN_KM) {
      last.toKm = km;
      if (gapKm > last.maxGapKm) {
        last.maxGapKm = gapKm;
        last.at = position;
      }
    } else {
      stretches.push({ fromKm: km, toKm: km, maxGapKm: gapKm, at: position });
    }
  }
  return stretches;
};

export const formatStretch = ({ fromKm, toKm, maxGapKm, at }: Stretch) =>
  `km ${fromKm.toFixed(1)} to ${toKm.toFixed(1)}: up to ${Math.round(maxGapKm * 1000)} m apart, near ${at[1].toFixed(5)}, ${at[0].toFixed(5)} (lat, lon)`;
