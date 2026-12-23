import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import type { Locale } from "../../lib/config";
import { getDictionary } from "../../lib/i18n";
import {
  mixShapes,
  pointAtRatio,
  toPathData,
} from "../../lib/races/route-shape";
import {
  getHeroFrame,
  HERO_MORPH_MS,
  HERO_SIZE,
  type HeroRace,
} from "./course-line.logic";

type Props = { locale: Locale; races: HeroRace[] };

const PADDING = 40;
const MAX_FRAME_MS = 50;

/**
 * One blue line that runs a course and then bends into the next race. It is an
 * ornament: without JavaScript or motion it stays as the first course.
 */
export default function HeroLineIsland({ locale, races }: Props) {
  const dictionary = getDictionary(locale);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const restRef = useRef<SVGPathElement>(null);
  const doneRef = useRef<SVGPathElement>(null);
  const runnerRef = useRef<SVGCircleElement>(null);
  const cheersRef = useRef<SVGGElement>(null);
  // The first course is already drawn, so skip bending into it.
  const elapsed = useRef(HERO_MORPH_MS);
  const race = races[index];

  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // The next race's cheer points stay hidden until the line has its shape.
  useLayoutEffect(() => {
    if (elapsed.current < HERO_MORPH_MS) {
      cheersRef.current?.setAttribute("opacity", "0");
    }
  }, [index]);

  useEffect(() => {
    const box = boxRef.current;
    if (!playing || !box) return;
    const previous = races[(index - 1 + races.length) % races.length];
    let frame = 0;
    let last: number | null = null;

    const draw = (now: number) => {
      // Cap the step so a background tab does not jump ahead on return.
      elapsed.current += Math.min(MAX_FRAME_MS, now - (last ?? now));
      last = now;
      const { morph, run, finished } = getHeroFrame(elapsed.current);
      if (finished) {
        elapsed.current = 0;
        setIndex((index + 1) % races.length);
        return;
      }
      const line =
        morph < 1
          ? mixShapes(previous.samples, race.samples, morph)
          : race.samples;
      const [x, y] = pointAtRatio(line, run);
      const covered = line.slice(0, Math.floor(run * (line.length - 1)) + 1);
      restRef.current?.setAttribute("d", toPathData(line));
      doneRef.current?.setAttribute("d", toPathData([...covered, [x, y]]));
      runnerRef.current?.setAttribute("cx", String(x));
      runnerRef.current?.setAttribute("cy", String(y));
      cheersRef.current?.setAttribute("opacity", morph < 1 ? "0" : "1");
      [...(cheersRef.current?.children ?? [])].forEach((dot, i) => {
        dot.classList.toggle(
          "is-passed",
          run * race.distanceKm >= race.cheerKms[i],
        );
      });
      frame = requestAnimationFrame(draw);
    };

    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = null;
      if (entry.isIntersecting) frame = requestAnimationFrame(draw);
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [index, playing, race, races]);

  // Preact only touches an attribute when its value changes, so these initial
  // values (always the first race) never overwrite what `draw` has set.
  const first = races[0];
  const firstPath = toPathData(first.samples);
  const size = HERO_SIZE + PADDING * 2;
  return (
    <div ref={boxRef} class="hero-line" data-hero-line>
      <svg
        viewBox={`${-PADDING} ${-PADDING} ${size} ${size}`}
        aria-hidden="true"
      >
        <path ref={restRef} class="hero-line-rest" d={firstPath} />
        <path ref={doneRef} class="hero-line-done" d={firstPath} />
        <g ref={cheersRef} key={index}>
          {race.cheerKms.map((km) => {
            const [cx, cy] = pointAtRatio(race.samples, km / race.distanceKm);
            return <circle key={km} class="hero-line-cheer" cx={cx} cy={cy} />;
          })}
        </g>
        <circle
          ref={runnerRef}
          class="hero-line-runner"
          cx={first.samples[0][0]}
          cy={first.samples[0][1]}
        />
      </svg>
      <div class="mt-2 flex items-center justify-between gap-3">
        <a
          href={race.href}
          class="text-muted hover:text-accent min-w-0 font-mono text-xs leading-5 transition-colors"
        >
          <span class="text-text block font-medium">{race.name}</span>
          {race.date}
        </a>
        {races.length > 1 && (
          <button
            type="button"
            class="text-muted hover:text-accent flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border-none bg-transparent"
            aria-label={
              playing ? dictionary.pauseAnimation : dictionary.playAnimation
            }
            onClick={() => setPlaying(!playing)}
          >
            <svg
              viewBox="0 0 16 16"
              width="14"
              height="14"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                d={
                  playing ? "M3 2h3v12H3zM10 2h3v12h-3z" : "M4 1.5L14 8 4 14.5z"
                }
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
