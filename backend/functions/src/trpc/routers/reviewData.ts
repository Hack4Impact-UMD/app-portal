import { ApplicantRole } from "@app-portal/shared/constants";
import type { ApplicationReviewData } from "@app-portal/shared/types";
import { ApplicationReviewDataSchema } from "@app-portal/shared/types";
import type { UserProfile } from "@backend/src/models/user";
import { runTransaction } from "@backend/src/services/db";
import { getResponse } from "@backend/src/services/responses";
import { findReviewAssignment } from "@backend/src/services/reviewAssignments";
import {
  createReviewData,
  getReviewData,
  updateReviewData,
} from "@backend/src/services/reviewData";
import { canReadAssignedData } from "@backend/src/trpc/access";
import { forbidden, orNotFound } from "@backend/src/trpc/errors";
import { requireUser, router } from "@backend/src/trpc/init";
import { TRPCError } from "@trpc/server";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";

import { reviewCapableProcedure } from "./rows/procedures";

function assertActive(user: UserProfile) {
  if (user.inactive) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Account is inactive." });
  }
}

export const reviewDataRouter = router({
  get: reviewCapableProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ input, ctx }) => {
      const user = await requireUser(ctx);
      const data = orNotFound(await getReviewData(input.id));
      if (!canReadAssignedData(user, data.reviewerId)) throw forbidden();
      return data;
    }),

  create: reviewCapableProcedure
    .input(
      z.object({
        applicationResponseId: z.string().min(1),
        forRole: z.enum(ApplicantRole),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      assertActive(ctx.user);

      return runTransaction(async (tx) => {
        const response = orNotFound(
          await getResponse(input.applicationResponseId, tx),
          "Response not found",
        );
        const assignment = await findReviewAssignment(
          ctx.user.id,
          response.id,
          input.forRole,
          tx,
        );
        if (!assignment) {
          throw forbidden(
            `User ${ctx.user.id} isn't assigned to review response ${response.id} for ${input.forRole}`,
            "You are not assigned to review this application.",
          );
        }

        const data: ApplicationReviewData = {
          id: uuidv4(),
          applicationFormId: response.applicationFormId,
          applicationResponseId: response.id,
          applicantId: response.userId,
          forRole: input.forRole,
          reviewerId: ctx.user.id,
          applicantScores: {},
          reviewerNotes: {},
          submitted: false,
        };
        createReviewData(data, tx);
        return data;
      });
    }),

  update: reviewCapableProcedure
    .input(
      z.object({
        id: z.string().min(1),
        patch: ApplicationReviewDataSchema.pick({
          applicantScores: true,
          reviewerNotes: true,
          submitted: true,
        }).partial(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      assertActive(ctx.user);
      const existing = orNotFound(await getReviewData(input.id));
      if (existing.reviewerId !== ctx.user.id) throw forbidden();
      await updateReviewData(input.id, input.patch);
    }),
});
