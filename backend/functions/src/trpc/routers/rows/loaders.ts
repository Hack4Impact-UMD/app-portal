import type { ApplicantRole } from "@app-portal/shared/constants";
import { ApplicationStatus } from "@app-portal/shared/constants";
import type { InternalApplicationStatus } from "@app-portal/shared/types";
import {
  bestGradingScore,
  countPreviouslyApplied,
} from "@app-portal/shared/utils";
import { listFormActiveFlags } from "@backend/src/services/forms";
import { listJobsForResponses } from "@backend/src/services/gradingJobs";
import {
  listResponsesForForm,
  listResponseSummariesForUsers,
} from "@backend/src/services/responses";
import { groupBy } from "@backend/src/utils/batch";

export async function loadExpandedSubmittedResponses(formId: string) {
  const responses = await listResponsesForForm(formId);
  return responses
    .filter((app) => app.status !== ApplicationStatus.InProgress)
    .flatMap((app) => app.rolesApplied.map((role) => ({ app, role }) as const));
}

export function responseRoleKey(responseId: string, role: ApplicantRole) {
  return `${responseId}:${role}`;
}

export function indexStatusesByResponseRole(
  statuses: InternalApplicationStatus[],
) {
  const byKey = new Map<string, InternalApplicationStatus>();
  for (const status of statuses) {
    const key = responseRoleKey(status.responseId, status.role);
    if (!byKey.has(key)) byKey.set(key, status);
  }
  return byKey;
}

export async function loadBestGradingScores(responseIds: string[]) {
  const jobs = await listJobsForResponses(responseIds);
  const byResponse = groupBy(jobs, (j) => j.responseId);
  const scores = new Map<string, number | null>();
  for (const [responseId, group] of byResponse) {
    const newestFirst = [...group].sort(
      (a, b) => b.started.toMillis() - a.started.toMillis(),
    );
    scores.set(responseId, bestGradingScore(newestFirst));
  }
  return scores;
}

export async function loadPreviouslyAppliedCounts(userIds: string[]) {
  const [responses, forms] = await Promise.all([
    listResponseSummariesForUsers(userIds),
    listFormActiveFlags(),
  ]);

  const formActive = new Map(forms.map((f) => [f.id, f.isActive]));

  const byUser = groupBy(responses, (r) => r.userId);
  const counts = new Map<string, number>();
  for (const userId of userIds) {
    counts.set(
      userId,
      countPreviouslyApplied(byUser.get(userId) ?? [], (formId) =>
        formActive.get(formId),
      ),
    );
  }
  return counts;
}
