import { PermissionRole } from "@app-portal/shared/constants";
import {
  calculateInterviewScore,
  calculateReviewScore,
  isInternalApplicant,
} from "@app-portal/shared/utils";
import { isReviewCapable } from "@backend/src/models/user";
import { listInterviewAssignmentsForForm } from "@backend/src/services/interviewAssignments";
import { listInterviewDataForForm } from "@backend/src/services/interviewData";
import { listReviewDataForForm } from "@backend/src/services/reviewData";
import { listQualifiedStatusesForForm } from "@backend/src/services/statuses";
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
} from "./loaders";

export const qualified = roleProcedure([
  PermissionRole.SuperReviewer,
  PermissionRole.Board,
])
  .input(z.object({ formId: z.string() }))
  .query(async ({ input: { formId }, ctx }) => {
    const boardRoles =
      ctx.user.role === PermissionRole.Board
        ? (ctx.user.applicantRoles ?? [])
        : undefined;

    const [
      form,
      expanded,
      qualifiedStatuses,
      interviewAssignments,
      interviewData,
      reviewData,
    ] = await Promise.all([
      requireForm(formId),
      loadExpandedSubmittedResponses(formId),
      listQualifiedStatusesForForm(formId),
      listInterviewAssignmentsForForm(formId),
      listInterviewDataForForm(formId),
      listReviewDataForForm(formId),
    ]);

    const qualifiedSet = new Set(
      qualifiedStatuses
        .filter((s) => !boardRoles || boardRoles.includes(s.role))
        .map((s) => responseRoleKey(s.responseId, s.role)),
    );
    const applications = expanded.filter(({ app, role }) =>
      qualifiedSet.has(responseRoleKey(app.id, role)),
    );

    const responseIds = [...new Set(applications.map(({ app }) => app.id))];

    const [users, interviewers, gradingScores] = await Promise.all([
      getUsers(applications.map(({ app }) => app.userId)),
      getUsers(interviewAssignments.map((a) => a.interviewerId)),
      loadBestGradingScores(responseIds),
    ]);

    // every row is a qualified (response, role), so its status is already loaded
    const statuses = indexStatusesByResponseRole(qualifiedStatuses);
    const assignmentsByResponse = groupBy(
      interviewAssignments,
      (a) => a.applicationResponseId,
    );
    const interviewsByKey = groupBy(interviewData, (i) =>
      responseRoleKey(i.applicationResponseId, i.forRole),
    );
    const reviewsByKey = groupBy(reviewData, (r) =>
      responseRoleKey(r.applicationResponseId, r.forRole),
    );

    return applications.map(({ app, role }, index) => {
      const user = requireUser(users, app.userId);
      const key = responseRoleKey(app.id, role);
      const assignments = (assignmentsByResponse.get(app.id) ?? []).filter(
        (a) => a.forRole === role,
      );
      const assignedInterviewers = assignments
        .map((a) => interviewers.get(a.interviewerId))
        .filter((u) => u !== undefined && isReviewCapable(u));

      const interviews = interviewsByKey.get(key) ?? [];
      const individualScores = interviews
        .filter((i) => i.submitted)
        .map((i) => calculateInterviewScore(i, form, scoreWarning));
      const averageScore =
        individualScores.length > 0
          ? individualScores.reduce((acc, v) => acc + v, 0) /
            individualScores.length
          : null;

      const submittedReviews = (reviewsByKey.get(key) ?? []).filter(
        (r) => r.submitted,
      );
      const averageReviewScore =
        submittedReviews.length > 0
          ? submittedReviews.reduce(
              (acc, r) => acc + calculateReviewScore(r, form, scoreWarning),
              0,
            ) / submittedReviews.length
          : null;

      return {
        index: 1 + index,
        dateSubmitted: app.dateSubmitted,
        name: `${user.firstName} ${user.lastName}`,
        email: user.email,
        role,
        interviewers: { assigned: assignedInterviewers },
        assignments,
        averageScore,
        individualScores,
        averageReviewScore,
        bestGradingScore: gradingScores.get(app.id) ?? null,
        responseId: app.id,
        interviews,
        status: statuses.get(key),
        internal: isInternalApplicant(user),
      };
    });
  });
