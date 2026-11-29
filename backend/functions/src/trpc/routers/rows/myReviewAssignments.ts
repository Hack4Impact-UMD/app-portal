import { calculateReviewScore } from "@app-portal/shared/utils";
import { getResponses } from "@backend/src/services/responses";
import { listReviewAssignmentsForReviewer } from "@backend/src/services/reviewAssignments";
import { listReviewDataForReviewer } from "@backend/src/services/reviewData";
import { getUsers } from "@backend/src/services/users";
import { requireForm } from "@backend/src/trpc/required";
import { z } from "zod";

import { scoreWarning, firstByApplicantRole } from "./helpers";
import { responseRoleKey, loadPreviouslyAppliedCounts } from "./loaders";
import { reviewCapableProcedure } from "./procedures";

export const myReviewAssignments = reviewCapableProcedure
  .input(z.object({ formId: z.string() }))
  .query(async ({ input: { formId }, ctx }) => {
    const reviewerId = ctx.token.uid;
    const [form, assignments, myReviews] = await Promise.all([
      requireForm(formId),
      listReviewAssignmentsForReviewer(formId, reviewerId),
      listReviewDataForReviewer(formId, reviewerId),
    ]);

    const applicantIds = [...new Set(assignments.map((a) => a.applicantId))];
    const [applicants, responses, previouslyApplied] = await Promise.all([
      getUsers(applicantIds),
      getResponses(assignments.map((a) => a.applicationResponseId)),
      loadPreviouslyAppliedCounts(applicantIds),
    ]);
    const reviewByKey = firstByApplicantRole(myReviews);

    const rows = assignments.map((assignment, index) => {
      const user = applicants.get(assignment.applicantId);
      const review = reviewByKey.get(
        `${assignment.applicantId}:${assignment.forRole}`,
      );
      const response = responses.get(assignment.applicationResponseId);

      return {
        index: 1 + index,
        applicant: {
          id: user?.id ?? "error",
          name: `${user?.firstName ?? "Error"} ${user?.lastName ?? "Error"}`,
          previouslyAppliedCount:
            previouslyApplied.get(assignment.applicantId) ?? 0,
        },
        responseId: assignment.applicationResponseId,
        role: assignment.forRole,
        review,
        dateSubmitted: response?.dateSubmitted,
        score: {
          value:
            review && review.submitted
              ? calculateReviewScore(review, form, scoreWarning)
              : undefined,
          outOf: 4, // NOTE: All scores are assummed to be out of 4
        },
      };
    });

    const submittedKeys = new Set(
      myReviews
        .filter((r) => r.submitted)
        .map((r) => responseRoleKey(r.applicationResponseId, r.forRole)),
    );

    return {
      numReviewed: assignments.filter((a) =>
        submittedKeys.has(responseRoleKey(a.applicationResponseId, a.forRole)),
      ).length,
      rows,
    };
  });
