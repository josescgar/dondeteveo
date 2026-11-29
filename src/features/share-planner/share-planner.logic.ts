import type { Locale } from "../../lib/config";
import { fillTemplate } from "../../lib/format";
import type { Dictionary } from "../../lib/i18n";
import { getLatestWaveDelayMinutes } from "../../lib/races/points";
import type { RaceMeta } from "../../lib/races/schemas";
import { buildSharePath } from "../../lib/routes";
import {
  parseFinishTimeToMinutes,
  parsePaceToMinutesPerKm,
  serializeShareState,
  type ShareMode,
} from "../../lib/share/share-state";

export const NICKNAME_MAX_LENGTH = 30;

const NICKNAME_PATTERN = /^[\p{L}\p{N}\s'.-]+$/u;

export type NicknameValidationResult =
  { valid: true } | { valid: false; reason: "invalid-characters" | "too-long" };

export const validateNickname = (name: string): NicknameValidationResult => {
  if (name.length === 0) return { valid: true };
  if (!NICKNAME_PATTERN.test(name))
    return { valid: false, reason: "invalid-characters" };
  if (name.length > NICKNAME_MAX_LENGTH)
    return { valid: false, reason: "too-long" };
  return { valid: true };
};

export type SharePlannerInput = {
  locale: Locale;
  raceSlug: string;
  year: string;
  mode: ShareMode;
  value: string;
  name: string;
  wave?: number;
};

export const getDefaultShareValue = (mode: ShareMode): string =>
  mode === "pace" ? "05:00" : "01:45:00";

export const buildShareHref = ({
  locale,
  raceSlug,
  year,
  mode,
  value,
  name,
  wave,
}: SharePlannerInput): string => {
  const fragment = serializeShareState({
    mode,
    value,
    name: name.trim() || undefined,
    wave,
  });

  return `${buildSharePath(locale, raceSlug, year)}#${fragment}`;
};

/**
 * The runner's answer to the start-wave picker on editions with waves.
 * `unset` blocks the share link; `unknown` is an explicit opt-out that shares
 * times counted from the general start (no `wave` in the fragment).
 */
export type WaveChoice =
  { kind: "unset" } | { kind: "wave"; index: number } | { kind: "unknown" };

export const WAVE_SELECT_UNSET = "";
export const WAVE_SELECT_UNKNOWN = "unknown";

export const parseWaveSelectValue = (
  raw: string,
  waveCount: number,
): WaveChoice => {
  if (raw === WAVE_SELECT_UNKNOWN) return { kind: "unknown" };
  if (!/^\d+$/.test(raw)) return { kind: "unset" };
  const index = Number(raw);
  return index < waveCount ? { kind: "wave", index } : { kind: "unset" };
};

export const toWaveSelectValue = (choice: WaveChoice): string => {
  if (choice.kind === "wave") return String(choice.index);
  if (choice.kind === "unknown") return WAVE_SELECT_UNKNOWN;
  return WAVE_SELECT_UNSET;
};

/** The `wave` share-state value for a choice: only a known wave is encoded. */
export const getShareWave = (choice: WaveChoice): number | undefined =>
  choice.kind === "wave" ? choice.index : undefined;

/** Editions with waves need an explicit answer before a link can be shared. */
export const isWaveChoiceMissing = (
  waveCount: number,
  choice: WaveChoice,
): boolean => waveCount > 0 && choice.kind === "unset";

export const WAVE_SELECT_ID = "share-wave-select";
export const WAVE_ERROR_ID = "share-wave-error";
export const WAVE_SPREAD_HINT_ID = "share-wave-spread-hint";

/**
 * The planner link's href. While the wave question is unanswered it points at
 * the picker, so middle-click, "copy link address" or a click before
 * hydration never yields a wave-less share link.
 */
export const getPlannerLinkHref = (
  waveCount: number,
  choice: WaveChoice,
  shareHref: string,
): string =>
  isWaveChoiceMissing(waveCount, choice) ? `#${WAVE_SELECT_ID}` : shareHref;

/** ids for the wave select's aria-describedby, in reading order. */
export const getWaveDescribedBy = (
  hasSpreadHint: boolean,
  hasError: boolean,
): string | undefined => {
  const ids = [
    ...(hasSpreadHint ? [WAVE_SPREAD_HINT_ID] : []),
    ...(hasError ? [WAVE_ERROR_ID] : []),
  ];
  return ids.length > 0 ? ids.join(" ") : undefined;
};

export type WavePlannerMessages = {
  /** The explicit "I don't know my wave" option, naming the general start. */
  unknownOptionLabel: string;
  /** Why the wave matters; null when no wave starts after the general start. */
  spreadHint: string | null;
  /** Shown once the runner says they don't know their wave. */
  fallbackWarning: string | null;
};

export const buildWavePlannerMessages = (
  dictionary: Pick<
    Dictionary,
    | "waveUnknownOption"
    | "waveSpreadHint"
    | "plannerGeneralStartAssumed"
    | "plannerLaterWavesSpread"
  >,
  meta: Pick<RaceMeta, "startTime" | "timezone" | "waves">,
  choice: WaveChoice,
): WavePlannerMessages => {
  const minutes = getLatestWaveDelayMinutes(meta);
  const unknownOptionLabel = fillTemplate(dictionary.waveUnknownOption, {
    time: meta.startTime,
  });
  const spreadHint =
    minutes > 0 ? fillTemplate(dictionary.waveSpreadHint, { minutes }) : null;

  if (choice.kind !== "unknown") {
    return { unknownOptionLabel, spreadHint, fallbackWarning: null };
  }

  const assumed = fillTemplate(dictionary.plannerGeneralStartAssumed, {
    time: meta.startTime,
    timezone: meta.timezone,
  });
  const fallbackWarning =
    minutes > 0
      ? `${assumed} ${fillTemplate(dictionary.plannerLaterWavesSpread, { minutes })}`
      : assumed;

  return { unknownOptionLabel, spreadHint, fallbackWarning };
};

export const isValidShareValue = (mode: ShareMode, value: string): boolean =>
  mode === "pace"
    ? parsePaceToMinutesPerKm(value) !== null
    : parseFinishTimeToMinutes(value) !== null;

export const maskTimeInput = (raw: string, mode: ShareMode): string => {
  const digits = raw.replace(/\D/g, "");
  const maxDigits = mode === "pace" ? 4 : 6;
  const truncated = digits.slice(0, maxDigits);

  // Auto-insert colons after every 2-digit group.
  const parts: string[] = [];
  for (let i = 0; i < truncated.length; i += 2) {
    parts.push(truncated.slice(i, i + 2));
  }
  return parts.join(":");
};
