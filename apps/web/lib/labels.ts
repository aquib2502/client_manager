import type { Outcome } from "@cm/shared";

export const OUTCOME_LABELS: Record<Outcome, string> = {
  called: "Called",
  no_answer: "No answer",
  promised: "Promised",
  renewed: "Renewed",
  lost: "Lost",
  other: "Other",
};

export const OUTCOME_ORDER: Outcome[] = [
  "called",
  "no_answer",
  "promised",
  "renewed",
  "lost",
  "other",
];
