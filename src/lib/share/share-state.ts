import { z } from "zod";

import { SHARE_FRAGMENT_KEYS } from "../config";

const shareModeSchema = z.enum(["pace", "finish"]);

export const DEFAULT_PACE_VALUE = "05:00";
export const DEFAULT_PACE_MINUTES_PER_KM = 5;

const fragmentSchema = z.object({
  mode: shareModeSchema,
  value: z.string().min(1).optional(),
  name: z
    .string()
    .trim()
    .max(30)
    .regex(/^[\p{L}\p{N}\s'.-]*$/u)
    .optional(),
  wave: z.number().int().min(0).optional(),
});

const WAVE_PATTERN = /^\d+$/;

/**
 * The wave is optional context: only a plain digit string is accepted, and
 * anything else (empty, `1e0`, `-1`, `1.5`, `abc`) makes it absent so the
 * share page falls back to the general start (with a warning) instead of
 * rejecting the whole link or guessing a wave.
 */
const parseWaveParam = (raw: string | null): number | undefined =>
  raw !== null && WAVE_PATTERN.test(raw) ? Number(raw) : undefined;

export type ShareMode = z.infer<typeof shareModeSchema>;

export type ShareState = {
  mode: ShareMode;
  value?: string;
  name?: string;
  wave?: number;
};

export const serializeShareState = (state: ShareState): string => {
  const params = new URLSearchParams();
  params.set(SHARE_FRAGMENT_KEYS.mode, state.mode);

  if (state.value) {
    params.set(SHARE_FRAGMENT_KEYS.value, state.value);
  }

  if (state.name) {
    params.set(SHARE_FRAGMENT_KEYS.name, state.name);
  }

  if (state.wave !== undefined) {
    params.set(SHARE_FRAGMENT_KEYS.wave, String(state.wave));
  }

  return params.toString();
};

export const parseShareState = (fragment: string): ShareState | null => {
  const normalizedFragment = fragment.startsWith("#")
    ? fragment.slice(1)
    : fragment;
  const params = new URLSearchParams(normalizedFragment);
  const rawValue = params.get(SHARE_FRAGMENT_KEYS.value);
  const parsed = fragmentSchema.safeParse({
    mode: params.get(SHARE_FRAGMENT_KEYS.mode),
    value: rawValue && rawValue.length > 0 ? rawValue : undefined,
    name: params.get(SHARE_FRAGMENT_KEYS.name) ?? undefined,
    wave: parseWaveParam(params.get(SHARE_FRAGMENT_KEYS.wave)),
  });

  if (!parsed.success) {
    return null;
  }

  if (parsed.data.value !== undefined) {
    const isValidTarget =
      parsed.data.mode === "pace"
        ? parsePaceToMinutesPerKm(parsed.data.value) !== null
        : parseFinishTimeToMinutes(parsed.data.value) !== null;

    if (!isValidTarget) {
      return null;
    }
  }

  return parsed.data;
};

export const parseFinishTimeToMinutes = (value: string): number | null => {
  const match = value.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);

  if (minutes >= 60 || seconds >= 60) {
    return null;
  }

  if (hours === 0 && minutes === 0 && seconds === 0) {
    return null;
  }

  return hours * 60 + minutes + seconds / 60;
};

export const parsePaceToMinutesPerKm = (value: string): number | null => {
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    return null;
  }

  const minutes = Number(match[1]);
  const seconds = Number(match[2]);

  if (seconds >= 60) {
    return null;
  }

  if (minutes === 0 && seconds === 0) {
    return null;
  }

  return minutes + seconds / 60;
};

export const formatMinutesAsClock = (value: number): string => {
  const wrappedMinutes = Math.floor(value) % 1440;
  const hours = Math.floor(wrappedMinutes / 60)
    .toString()
    .padStart(2, "0");
  const minutes = (wrappedMinutes % 60).toString().padStart(2, "0");

  return `${hours}:${minutes}`;
};

export const dayOffsetFromMinutes = (value: number): number =>
  Math.floor(value / 1440);

/** Minutes per km as the `mm:ss` value used by the planner and share links. */
export const formatPaceValue = (minutesPerKm: number): string => {
  const seconds = Math.round(minutesPerKm * 60);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
};
