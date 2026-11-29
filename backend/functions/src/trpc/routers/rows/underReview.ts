import { PermissionRole } from "@app-portal/shared/constants";
import {
  calculateReviewScore,
  isInternalApplicant,
} from "@app-portal/shared/utils";
import type { ReviewCapableProfile } from "@backend/src/models/user";
import { listReviewAssignmentsForForm } from "@backend/src/services/reviewAssignments";
import { listReviewDataForForm } from "@backend/src/services/reviewData";
import { listStatusesForForm } from "@backend/src/services/statuses";
import { getUsers } from "@backend/src/services/users";
import { roleProcedure } from "@backend/src/trpc/init";
import { requireForm } from "@backend/src/trpc/required";
import { groupBy } from "@backend/src/utils/batch";
import { z } from "zod";

import { scoreWarning, requireUser } from "./helpers";
import {
  loadExpandedSubmittedResponses,
  responseRoleKey,
  indexStatusesByResponseRole,
  loadBestGradingScores,
  loadPreviouslyAppliedCounts,
} from "./loaders";

export const underReview = roleProcedure([
  PermissionRole.SuperReviewer,
  PermissionRole.Board,
])
  .input(z.object({ formId: z.string() }))
  .query(async ({ input: { formId } }) => {
    const [form, applications, reviewData, assignments, formStatuses] =
      await Promise.all([
        requireForm(formId),
        loadExpandedSubmittedResponses(formId),
        listReviewDataForForm(formId),
        listReviewAssignmentsForForm(formId),
        listStatusesForForm(formId),
      ]);

    const responseIds = [...new Set(applications.map(({ app }) => app.id))];
    const userIds = [...new Set(applications.map(({ app }) => app.userId))];

    const [users, reviewers, gradingScores, previouslyApplied] =
      await Promise.all([
        getUsers(userIds),
        getUsers(assignments.map((a) => a.reviewerId)),
        loadBestGradingScores(responseIds),
        loadPreviouslyAppliedCounts(userIds),
      ]);

    const statuses = indexStatusesByResponseRole(formStatuses);
    const reviewsByKey = groupBy(reviewData, (r) =>
      responseRoleKey(r.applicationResponseId, r.forRole),
    );
    const assignmentsByResponse = groupBy(
      assignments,
      (a) => a.applicationResponseId,
    );

    return applications.map(({ app, role }, index) => {
      const user = requireUser(users, app.userId);
      const reviews = reviewsByKey.get(responseRoleKey(app.id, role)) ?? [];
      const roleAssignments = (assignmentsByResponse.get(app.id) ?? []).filter(
        (a) => a.forRole === role,
      );

      const submitted = reviews.filter((r) => r.submitted);
      const individualScores = submitted.map((r) =>
        calculateReviewScore(r, form, scoreWarning),
      );
      const averageScore =
        submitted.length === 0
          ? 0
          : individualScores.reduce((acc, v) => acc + v, 0) / submitted.length;

      return {
        index: 1 + index,
        dateSubmitted: app.dateSubmitted,
        applicant: {
          id: user.id,
          name: `${user.firstName} ${user.lastName}`,
          email: user.email,
          previouslyAppliedCount: previouslyApplied.get(app.userId) ?? 0,
          internal: isInternalApplicant(user),
        },
        responseId: app.id,
        role,
        reviews: {
          assigned: roleAssignments.length,
          completed: submitted.length,
          assignments: roleAssignments,
          averageScore,
          individualScores,
          reviewData: reviews,
        },
        reviewers: {
          assigned: roleAssignments
            .map((a) => reviewers.get(a.reviewerId))
            .filter((r): r is ReviewCapableProfile => r !== undefined),
        },
        bestGradingScore: gradingScores.get(app.id) ?? null,
        status: statuses.get(responseRoleKey(app.id, role)),
      };
    });
  });
