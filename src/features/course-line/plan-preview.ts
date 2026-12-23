import type { ShareMode } from "../../lib/share/share-state";

/** What the planner holds right now, before any link exists. */
export type PlanPreview = {
  mode: ShareMode;
  value: string;
  startTime: string;
};

type Listener = (plan: PlanPreview) => void;

// The planner and the course line are separate islands on the race page. They
// load this module once and share it, which is all the state they need.
let current: PlanPreview | null = null;
const listeners = new Set<Listener>();

export const getPlanPreview = (): PlanPreview | null => current;

export const publishPlanPreview = (plan: PlanPreview): void => {
  current = plan;
  listeners.forEach((listener) => listener(plan));
};

export const subscribeToPlanPreview = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
