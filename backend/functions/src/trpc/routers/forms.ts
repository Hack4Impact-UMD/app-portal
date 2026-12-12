import type { ApplicationFormDTO } from "@app-portal/shared/types";
import { isDecided, isInternalApplicant } from "@app-portal/shared/utils";
import { queueDecisionsReleasedEmails } from "@backend/src/services/email";
import {
  listActiveForms,
  listForms,
  listFormsInvitingUser,
  setActiveForm,
  updateForm,
} from "@backend/src/services/forms";
import { getResponses } from "@backend/src/services/responses";
import { listStatusesForForm } from "@backend/src/services/statuses";
import { getUsers } from "@backend/src/services/users";
import { canReadForm } from "@backend/src/trpc/access";
import { forbidden } from "@backend/src/trpc/errors";
import { authedProcedure, requireUser, router } from "@backend/src/trpc/init";
import {
  requireForm,
  requireReadableResponse,
} from "@backend/src/trpc/required";
import { TRPCError } from "@trpc/server";
import { Timestamp } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { z } from "zod";

import {
  reviewCapableProcedure,
  superReviewerProcedure,
} from "./rows/procedures";

export const formsRouter = router({
  get: authedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ input, ctx }): Promise<ApplicationFormDTO> => {
      const user = await requireUser(ctx);
      const form = await requireForm(input.id);
      if (!canReadForm(user, form)) {
        throw forbidden(`User ${user.id} may not read form ${form.id}`);
      }
      return form;
    }),

  getForResponse: authedProcedure
    .input(z.object({ responseId: z.string().min(1) }))
    .query(async ({ input, ctx }): Promise<ApplicationFormDTO> => {
      const user = await requireUser(ctx);
      const response = await requireReadableResponse(user, input.responseId);

      const form = await requireForm(response.applicationFormId);
      if (!canReadForm(user, form)) {
        throw forbidden(`User ${user.id} may not read form ${form.id}`);
      }
      return form;
    }),

  list: reviewCapableProcedure.query(
    async (): Promise<ApplicationFormDTO[]> => listForms(),
  ),

  // An uninvited private form reads as no active form, as it did under the rules.
  active: authedProcedure.query(
    async ({ ctx }): Promise<ApplicationFormDTO | null> => {
      const user = await requireUser(ctx);
      const forms = await listActiveForms();
      return forms.find((f) => canReadForm(user, f)) ?? null;
    },
  ),

  invited: authedProcedure.query(
    async ({ ctx }): Promise<ApplicationFormDTO[]> =>
      listFormsInvitingUser(ctx.token.uid),
  ),

  setDecisionsReleased: superReviewerProcedure
    .input(z.object({ id: z.string().min(1), released: z.boolean() }))
    .mutation(async ({ input }) => {
      const form = await requireForm(input.id);
      if (!input.released) {
        await updateForm(input.id, { decisionsReleased: false });
        return { emailsQueued: 0 };
      }

      const statuses = await listStatusesForForm(input.id);
      if (statuses.some((s) => !isDecided(s.status))) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Some applicants have not been decided yet. Can't release decisions.",
        });
      }
      await updateForm(input.id, { decisionsReleased: true });
      if (form.decisionsReleased) return { emailsQueued: 0 };

      const responses = await getResponses(statuses.map((s) => s.responseId));
      const users = await getUsers(
        [...responses.values()].map((r) => r.userId),
      );
      const recipients = [...users.values()].filter(
        (u) => !isInternalApplicant(u),
      );
      const emailsQueued = await queueDecisionsReleasedEmails(form, recipients);
      logger.info(
        `Queued ${emailsQueued} decision emails for form ${form.id} (${recipients.length} recipients)`,
      );
      return { emailsQueued };
    }),

  setActive: superReviewerProcedure
    .input(z.object({ id: z.string().min(1), active: z.boolean() }))
    .mutation(async ({ input }) => {
      await requireForm(input.id);
      await setActiveForm(input.id, input.active);
    }),

  setDueDate: superReviewerProcedure
    .input(z.object({ id: z.string().min(1), dueDate: z.date() }))
    .mutation(async ({ input }) => {
      await requireForm(input.id);
      await updateForm(input.id, {
        dueDate: Timestamp.fromDate(input.dueDate),
      });
    }),

  setInvitedUsers: superReviewerProcedure
    .input(
      z.object({
        id: z.string().min(1),
        invitedUsers: z.array(z.string().min(1)),
      }),
    )
    .mutation(async ({ input }) => {
      await requireForm(input.id);
      await updateForm(input.id, { invitedUsers: input.invitedUsers });
    }),
});
