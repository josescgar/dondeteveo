import { useEffect, useState } from "preact/hooks";

import type { Locale } from "../../lib/config";
import { fillTemplate, formatDistance } from "../../lib/format";
import { getDictionary } from "../../lib/i18n";
import { formatPaceValue } from "../../lib/share/share-state";
import {
  buildPredictedRouteSelection,
  resolvePaceMinutesPerKm,
} from "../share-view/share-view.logic";
import {
  getPlanPreview,
  subscribeToPlanPreview,
  type PlanPreview,
} from "./plan-preview";

export type CourseStop = {
  id: string;
  label: string;
  kind: "split" | "cheer-point";
  distanceKm: number;
};

type Props = {
  locale: Locale;
  stops: CourseStop[];
  distanceKm: number;
  startTime: string;
  timezone: string;
};

/** The race page's course as a line of stops, timed for the plan being typed. */
export default function PlannedCourseLineIsland({
  locale,
  stops,
  distanceKm,
  startTime,
  timezone,
}: Props) {
  const dictionary = getDictionary(locale);
  const [plan, setPlan] = useState<PlanPreview>({
    mode: "pace",
    value: "",
    startTime,
  });
  useEffect(() => {
    // The planner hydrates first and may already hold a plan.
    const existing = getPlanPreview();
    if (existing) setPlan(existing);
    return subscribeToPlanPreview(setPlan);
  }, []);

  const pace = resolvePaceMinutesPerKm(plan, distanceKm);
  if (pace === null) return null;

  return (
    <div>
      <p
        class="text-muted mt-3 font-mono text-sm leading-6"
        data-course-line-basis
      >
        {fillTemplate(dictionary.courseLineBasis, {
          pace: formatPaceValue(pace),
          start: plan.startTime,
          timezone,
        })}
      </p>
      <ol class="course-line mt-4" data-course-line>
        {stops.map((stop) => {
          const isCheer = stop.kind === "cheer-point";
          const { predictedTime, dayOffset } = buildPredictedRouteSelection(
            stop.distanceKm,
            pace,
            plan.startTime,
          );
          return (
            <li
              key={stop.id}
              class={`course-stop ${isCheer ? "course-stop--cheer" : ""}`}
            >
              <div
                class={`flex items-center justify-between gap-4 font-mono ${isCheer ? "py-3" : "py-1.5"}`}
              >
                <span class="min-w-0 [overflow-wrap:anywhere]">
                  {isCheer && (
                    <span class="sr-only">{dictionary.cheerPointLabel}: </span>
                  )}
                  <span
                    class={
                      isCheer
                        ? "text-text block text-sm leading-5 font-medium"
                        : "text-muted text-xs leading-5"
                    }
                  >
                    {stop.label}
                  </span>{" "}
                  <span class="text-muted text-xs whitespace-nowrap">
                    {formatDistance(stop.distanceKm, locale)}
                  </span>
                </span>
                <time
                  class={`shrink-0 ${isCheer ? "text-coral-deep text-2xl font-medium tracking-[-0.02em]" : "text-muted text-xs"}`}
                >
                  {predictedTime}
                  {dayOffset > 0 &&
                    ` (${dictionary.dayOffsetLabel.replace("{n}", String(dayOffset))})`}
                </time>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
