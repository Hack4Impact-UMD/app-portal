import type { ApplicantRole } from "@app-portal/shared/constants";
import { FirestoreCollection } from "@app-portal/shared/constants";
import type { InterviewAssignment } from "@app-portal/shared/types";
import { appCollection } from "@backend/src/utils/firestore";
import type { Transaction } from "firebase-admin/firestore";

import { listDocs } from "./db";

const assignments = () =>
  appCollection(FirestoreCollection.InterviewAssignments);

export async function getInterviewAssignment(id: string) {
  return (await assignments().doc(id).get()).data();
}

export function listInterviewAssignmentsForForm(formId: string) {
  return listDocs(assignments().where("formId", "==", formId));
}

export function listInterviewAssignmentsForInterviewer(
  formId: string,
  interviewerId: string,
) {
  return listDocs(
    assignments()
      .where("formId", "==", formId)
      .where("interviewerId", "==", interviewerId)
      .where("assignmentType", "==", "interview"),
  );
}

export function listInterviewAssignmentsForResponse(responseId: string) {
  return listDocs(
    assignments().where("applicationResponseId", "==", responseId),
  );
}

export async function isAssignedInterviewer(
  interviewerId: string,
  responseId: string,
) {
  return !(
    await assignments()
      .where("interviewerId", "==", interviewerId)
      .where("applicationResponseId", "==", responseId)
      .limit(1)
      .get()
  ).empty;
}

export async function createInterviewAssignment(
  assignment: InterviewAssignment,
) {
  await assignments().doc(assignment.id).create(assignment);
}

export async function deleteInterviewAssignment(id: string) {
  await assignments().doc(id).delete();
}

export async function findInterviewAssignment(
  interviewerId: string,
  responseId: string,
  role: ApplicantRole,
  tx: Transaction,
) {
  const query = assignments()
    .where("interviewerId", "==", interviewerId)
    .where("applicationResponseId", "==", responseId)
    .where("forRole", "==", role)
    .limit(1);
  return (await tx.get(query)).docs[0]?.data();
}
