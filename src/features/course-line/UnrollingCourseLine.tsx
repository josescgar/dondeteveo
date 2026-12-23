import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";

import {
  buildRouteShape,
  mixShapes,
  pointAtRatio,
  toPathData,
  type ShapePoint,
} from "../../lib/races/route-shape";
import type { RaceRouteCollection } from "../../lib/races/schemas";
import { easeInOut, straightenCourse } from "./course-line.logic";

const SAMPLES = 160;
const SHAPE_SIZE = 1000;
const HOLD_MS = 450;
const UNROLL_MS = 1100;
/** Centre of the line in px; matches `--course-line-x` in global.css. */
const LINE_X = 16;

type Props = {
  route: RaceRouteCollection;
  distanceKm: number;
  stops: { id: string; kind: "split" | "cheer-point"; distanceKm: number }[];
  /** One `<li class="course-stop">` per stop, in the same order. */
  children: ComponentChildren;
};

type Phase = "course" | "unrolling" | "line";

const getInitialPhase = (): Phase =>
  typeof window === "undefined" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "line"
    : "course";

/**
 * Draws the course once and straightens it into the vertical line of stops.
 * The final line is plain CSS on the list; the drawing exists only meanwhile.
 */
export function UnrollingCourseLine({
  route,
  distanceKm,
  stops,
  children,
}: Props) {
  const [phase, setPhase] = useState<Phase>(getInitialPhase);
  const listRef = useRef<HTMLOListElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const dotsRef = useRef<SVGGElement>(null);
  const shape = useMemo(
    () => buildRouteShape(route, SAMPLES, SHAPE_SIZE),
    [route],
  );

  useEffect(() => {
    const list = listRef.current;
    if (phase === "line" || !list) return;
    const { top, width } = list.getBoundingClientRect();
    const rows = [...list.children].map((row, i) => {
      const rect = row.getBoundingClientRect();
      return {
        km: stops[i].distanceKm,
        y: rect.top - top + rect.height / 2,
      };
    });
    const scale =
      (Math.min(width, window.innerHeight * 0.65) - 40) / SHAPE_SIZE;
    const left = (width - shape.width * scale) / 2;
    const course = shape.samples.map(([x, y]): ShapePoint => [
      left + x * scale,
      20 + y * scale,
    ]);
    const line = straightenCourse(SAMPLES, rows, distanceKm, LINE_X);

    const draw = (t: number) => {
      const mixed = mixShapes(course, line, t);
      pathRef.current?.setAttribute("d", toPathData(mixed));
      [...(dotsRef.current?.children ?? [])].forEach((dot, i) => {
        const [x, y] = pointAtRatio(mixed, rows[i].km / distanceKm);
        // Ride the line, then settle on the row's exact centre, which may fall
        // between two samples.
        const settle = t ** 8;
        dot.setAttribute("cx", String(x + (LINE_X - x) * settle));
        dot.setAttribute("cy", String(y + (rows[i].y - y) * settle));
      });
    };
    draw(0);

    let frame = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now + HOLD_MS;
      const t = Math.min(1, Math.max(0, (now - start) / UNROLL_MS));
      draw(easeInOut(t));
      if (t > 0) setPhase(t < 1 ? "unrolling" : "line");
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Plays once per page view: later edits of the link only change the times.
  }, []);

  return (
    <div class="relative">
      {phase !== "line" && (
        <svg class="course-line-drawing" aria-hidden="true">
          <path ref={pathRef} />
          <g ref={dotsRef}>
            {stops.map((stop) => (
              <circle
                key={stop.id}
                class={stop.kind === "cheer-point" ? "is-cheer" : ""}
              />
            ))}
          </g>
        </svg>
      )}
      <ol ref={listRef} class="course-line" data-phase={phase}>
        {children}
      </ol>
    </div>
  );
}
