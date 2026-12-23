import type { RouteOutline } from "../../lib/races/route-shape";

const PADDING = 8;

type Props = {
  outline: RouteOutline;
  /** Past editions are drawn in grey. */
  muted?: boolean;
};

/** Decorative course outline for race lists; the runner's trace shows on hover. */
export function RouteThumb({ outline, muted = false }: Props) {
  const { width, height, path } = outline;
  return (
    <svg
      class={`route-thumb ${muted ? "text-line-solid" : "text-accent"}`}
      viewBox={`${-PADDING} ${-PADDING} ${width + PADDING * 2} ${height + PADDING * 2}`}
      aria-hidden="true"
    >
      <path d={path} />
      <path class="route-thumb-trace" d={path} pathLength={1} />
    </svg>
  );
}
