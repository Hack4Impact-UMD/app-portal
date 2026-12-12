import {
  ApplicantRole,
  ApplicationStatus,
  ReviewStatus,
} from "../constants/index.js";
import type {
  ApplicationFormBase,
  ApplicationInterviewData,
  ApplicationReviewData,
  RoleReviewRubric,
} from "../types/index.js";

export type ScoreWarningHandler = (message: string) => void;

type ReviewWeightsForm = Pick<ApplicationFormBase, "scoreWeights">;
type InterviewWeightsForm = Pick<ApplicationFormBase, "interviewScoreWeights">;

const noop: ScoreWarningHandler = () => {};

export function calculateReviewScore(
  review: Pick<ApplicationReviewData, "applicantScores" | "forRole">,
  form: ReviewWeightsForm,
  onWarning: ScoreWarningHandler = noop,
): number {
  const scores = Object.keys(review.applicantScores);
  if (scores.length === 0) return 0;

  if (!form.scoreWeights) {
    onWarning(
      "Form does not have review weights, falling back to average scoring!",
    );
    return roundScore(averageScore(review.applicantScores), 2);
  }

  const weightsForRole = form.scoreWeights?.[review.forRole];
  if (!weightsForRole) {
    onWarning(
      "Form does not have review weights for this role, falling back to average scoring!",
    );
    return roundScore(averageScore(review.applicantScores), 2);
  }

  return calculateScore(weightsForRole, review.applicantScores, onWarning);
}

export function calculateInterviewScore(
  interview: Pick<ApplicationInterviewData, "interviewScores" | "forRole">,
  form: InterviewWeightsForm,
  onWarning: ScoreWarningHandler = noop,
): number {
  const scores = Object.keys(interview.interviewScores);
  if (scores.length === 0) return 0;

  if (!form.interviewScoreWeights) {
    onWarning(
      "Form does not have interview weights, falling back to average scoring!",
    );
    return roundScore(averageScore(interview.interviewScores), 2);
  }

  const weightsForRole = form.interviewScoreWeights?.[interview.forRole];
  if (!weightsForRole) {
    onWarning(
      "Form does not have interview weights for this role, falling back to average scoring!",
    );
    return roundScore(averageScore(interview.interviewScores), 2);
  }

  return calculateScore(weightsForRole, interview.interviewScores, onWarning);
}

function calculateScore(
  weights: Record<string, number>,
  scores: Record<string, number>,
  onWarning: ScoreWarningHandler,
): number {
  if (hasScoreKeyMismatch(weights, scores)) {
    onWarning(
      `Form and scores don't have matching keys, falling back to average scoring! If you're seeing this, there is something wrong with the rubric and form configuration.`,
    );
    return roundScore(averageScore(scores), 2);
  }

  const score = Object.keys(weights).reduce((acc, scoreCategory) => {
    const weight = weights[scoreCategory] ?? 0;
    const score = scores[scoreCategory] ?? 0;
    return acc + weight * score;
  }, 0);
  return roundScore(score, 2);
}

function averageScore(scores: Record<string, number>) {
  if (Object.values(scores).length === 0) return 0;
  const scoreValues = Object.values(scores);
  return scoreValues.reduce((acc, s) => acc + s, 0) / scoreValues.length;
}

export interface RubricValidationWarnings {
  missingInForm: Array<{ role: ApplicantRole; scoreKey: string }>;
  missingInRubric: Array<{ role: ApplicantRole; scoreWeight: string }>;
}

export function validateRubricScoreKeys(
  rubrics: RoleReviewRubric[],
  weights: Record<ApplicantRole, Record<string, number>>,
): RubricValidationWarnings {
  const missingInForm: Array<{ role: ApplicantRole; scoreKey: string }> = [];
  const missingInRubric: Array<{ role: ApplicantRole; scoreWeight: string }> =
    [];

  const allRoles = Object.keys(weights) as ApplicantRole[];

  allRoles.forEach((role) => {
    const roleWeights = weights[role];
    if (!roleWeights) return;

    // find relevant form weights and rubric keys for this role
    const formScoreWeights = new Set(Object.keys(roleWeights));
    const rubricScoreKeys = new Set<string>();
    rubrics.forEach((rubric) => {
      const appliesToRole =
        rubric.roles.length === 0 || rubric.roles.includes(role);
      if (appliesToRole) {
        rubric.rubricQuestions.forEach((question) => {
          rubricScoreKeys.add(question.scoreKey);
        });
      }
    });

    // find rubric keys missing from form weights
    rubricScoreKeys.forEach((scoreKey) => {
      if (!formScoreWeights.has(scoreKey)) {
        missingInForm.push({ role, scoreKey });
      }
    });

    // find form weights missing from rubric keys
    formScoreWeights.forEach((scoreWeight) => {
      if (!rubricScoreKeys.has(scoreWeight)) {
        missingInRubric.push({ role, scoreWeight });
      }
    });
  });

  return { missingInForm, missingInRubric };
}

function hasScoreKeyMismatch(
  weights: Record<string, number>,
  scores: Record<string, number>,
): boolean {
  const formWeightKeys = Object.keys(weights);
  const scoreKeys = Object.keys(scores ?? {});

  const keysMatch =
    formWeightKeys.length === scoreKeys.length &&
    formWeightKeys.every((k) => k in scores) &&
    scoreKeys.every((k) => k in weights);

  return !keysMatch && scoreKeys.length >= formWeightKeys.length;
}

function roundScore(score: number, decimalPlaces: number) {
  const factor = Math.pow(10, decimalPlaces);
  return Math.round((score + Number.EPSILON) * factor) / factor;
}

type ScoredGradingJob = {
  score: number;
  suiteResults: Record<string, { totalPoints: number }>;
};

export function getGradingJobMaxScore(job: {
  suiteResults: Record<string, { totalPoints: number }>;
}) {
  return Object.values(job.suiteResults).reduce(
    (total, suite) => total + suite.totalPoints,
    0,
  );
}

export function pickBestGradingJob<J extends ScoredGradingJob>(
  jobs: J[],
): J | null {
  let best: J | null = null;
  let bestScore = -1;

  for (const job of jobs) {
    const maxScore = getGradingJobMaxScore(job);
    if (maxScore <= 0) continue;

    const score = job.score / maxScore;
    if (score > bestScore) {
      bestScore = score;
      best = job;
    }
  }

  return best ?? jobs[0] ?? null;
}

export function bestGradingScore(jobs: ScoredGradingJob[]): number | null {
  const best = pickBestGradingJob(jobs);
  if (!best) return null;

  const maxScore = getGradingJobMaxScore(best);
  if (maxScore <= 0) return null;

  return best.score / maxScore;
}

export function countPreviouslyApplied(
  responses: { applicationFormId: string; status: ApplicationStatus }[],
  isFormActive: (formId: string) => boolean | undefined,
): number {
  const inactiveFormIds = new Set<string>();

  for (const response of responses) {
    const active = isFormActive(response.applicationFormId);
    if (active === undefined) continue;
    if (!active && response.status !== ApplicationStatus.InProgress) {
      inactiveFormIds.add(response.applicationFormId);
    }
  }

  return inactiveFormIds.size;
}

export function isDecided(status: ReviewStatus) {
  return (
    status === ReviewStatus.Accepted ||
    status === ReviewStatus.Denied ||
    status === ReviewStatus.Waitlisted
  );
}

// Checks the field, not the role, since role changes leave it behind.
export function isInternalApplicant(user: object): boolean {
  return "isInternal" in user && user.isInternal === true;
}

const APPLICANT_ROLE_NAMES: Record<
  ApplicantRole,
  { name: string; emoji: string }
> = {
  [ApplicantRole.Bootcamp]: { name: "Bootcamp", emoji: "🥾" },
  [ApplicantRole.TechLead]: { name: "Tech Lead", emoji: "🤖" },
  [ApplicantRole.Product]: { name: "Product Manager", emoji: "🤝" },
  [ApplicantRole.SocialMedia]: { name: "Social Media Manager", emoji: "📱" },
  [ApplicantRole.OutreachCoord]: { name: "Outreach Coordinator", emoji: "📢" },
  [ApplicantRole.Engineer]: { name: "Engineer", emoji: "⚙️" },
  [ApplicantRole.Designer]: { name: "Designer", emoji: "🎨" },
};

// Legacy roles stored in prod (e.g. "sourcing") fall back to the raw value.
export function displayApplicantRoleNameNoEmoji(role: ApplicantRole) {
  return APPLICANT_ROLE_NAMES[role]?.name ?? role;
}

export function displayApplicantRoleName(
  role: ApplicantRole,
  maxLength?: number,
) {
  const entry = APPLICANT_ROLE_NAMES[role];
  const name = entry ? `${entry.emoji} ${entry.name}` : role;

  // end with ... to fix styling when names are too long
  if (maxLength && name.length > maxLength) {
    return name.slice(0, maxLength - 3) + "...";
  }
  return name;
}
