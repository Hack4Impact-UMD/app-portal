import { ApplicantRole } from "@app-portal/shared/constants";
import type { ApplicationInterviewData } from "@app-portal/shared/types";
import { ApplicationInterviewDataSchema } from "@app-portal/shared/types";
import type { UserProfile } from "@backend/src/models/user";
import { runTransaction } from "@backend/src/services/db";
import { findInterviewAssignment } from "@backend/src/services/interviewAssignments";
import {
  createInterviewData,
  getInterviewData,
  updateInterviewData,
} from "@backend/src/services/interviewData";
import { getResponse } from "@backend/src/services/responses";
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

export const interviewDataRouter = router({
  get: reviewCapableProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ input, ctx }) => {
      const user = await requireUser(ctx);
      const data = orNotFound(await getInterviewData(input.id));
      if (!canReadAssignedData(user, data.interviewerId)) throw forbidden();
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
        const assignment = await findInterviewAssignment(
          ctx.user.id,
          response.id,
          input.forRole,
          tx,
        );
        if (!assignment) {
          throw forbidden(
            `User ${ctx.user.id} isn't assigned to interview response ${response.id} for ${input.forRole}`,
            "You are not assigned to interview this application.",
          );
        }

        const data: ApplicationInterviewData = {
          id: uuidv4(),
          applicationFormId: response.applicationFormId,
          applicationResponseId: response.id,
          applicantId: response.userId,
          forRole: input.forRole,
          interviewerId: ctx.user.id,
          interviewScores: {},
          interviewerNotes: {},
          submitted: false,
        };
        createInterviewData(data, tx);
        return data;
      });
    }),

  update: reviewCapableProcedure
    .input(
      z.object({
        id: z.string().min(1),
        patch: ApplicationInterviewDataSchema.pick({
          interviewScores: true,
          interviewerNotes: true,
          submitted: true,
        }).partial(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      assertActive(ctx.user);
      const existing = orNotFound(await getInterviewData(input.id));
      if (existing.interviewerId !== ctx.user.id) throw forbidden();
      await updateInterviewData(input.id, input.patch);
    }),
});
