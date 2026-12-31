import type {
  ApplicationReviewData,
  ApplicationInterviewData,
} from "@app-portal/shared/types";
import {
  calculateInterviewScore as calculateInterviewScoreShared,
  calculateReviewScore as calculateReviewScoreShared,
} from "@app-portal/shared/utils";

import { throwWarningToast } from "@/components/toasts/WarningToast";
import type { ApplicationForm } from "@/types/types";

export function calculateReviewScore(
  review: ApplicationReviewData,
  form: ApplicationForm,
): number {
  return calculateReviewScoreShared(review, form, throwWarningToast);
}

export function calculateInterviewScore(
  interview: ApplicationInterviewData,
  form: ApplicationForm,
): number {
  return calculateInterviewScoreShared(interview, form, throwWarningToast);
}

const MIN_RUBRIC_SCORE = 1;
const MAX_RUBRIC_SCORE = 4;

export function scoreColor(
  score: number | null | undefined,
  min: number,
  max: number,
): string | undefined {
  if (score === null || score === undefined || max <= min) return undefined;
  const fraction = Math.min(Math.max((score - min) / (max - min), 0), 1);
  // Red looks darker than green at equal lightness, so lift it to keep text readable.
  const lightness = Math.round(88 - fraction * 8);
  return `hsl(${Math.round(fraction * 120)} 85% ${lightness}%)`;
}

export function rubricScoreColor(score: number | null | undefined) {
  // Unscored rows come back as 0, below the lowest score a rubric can give.
  return scoreColor(score || undefined, MIN_RUBRIC_SCORE, MAX_RUBRIC_SCORE);
}
