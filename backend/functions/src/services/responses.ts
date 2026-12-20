import {
  ApplicationStatus,
  FirestoreCollection,
} from "@app-portal/shared/constants";
import type { ApplicationResponse } from "@backend/src/models/appResponse";
import { getDocsById, queryWhereIn } from "@backend/src/utils/batch";
import { appCollection } from "@backend/src/utils/firestore";
import type { Query, Transaction, UpdateData } from "firebase-admin/firestore";

const responses = () => appCollection(FirestoreCollection.ApplicationResponses);

export async function getResponse(id: string, tx?: Transaction) {
  const ref = responses().doc(id);
  return (await (tx ? tx.get(ref) : ref.get())).data();
}

export function getResponses(ids: Iterable<string>) {
  return getDocsById(responses(), ids);
}

export async function listResponsesForUser(uid: string) {
  return (await responses().where("userId", "==", uid).get()).docs.map((d) =>
    d.data(),
  );
}

export function listResponseSummariesForUsers(uids: string[]) {
  const query = responses().select("userId", "applicationFormId", "status");
  return queryWhereIn(
    query as Query<
      Pick<ApplicationResponse, "userId" | "applicationFormId" | "status">
    >,
    "userId",
    uids,
  );
}

export async function listResponsesForForm(formId: string) {
  return (
    await responses().where("applicationFormId", "==", formId).get()
  ).docs.map((d) => d.data());
}

export async function formHasResponses(formId: string) {
  return !(
    await responses().where("applicationFormId", "==", formId).limit(1).get()
  ).empty;
}

export async function findUserResponseForForm(
  uid: string,
  formId: string,
  tx?: Transaction,
) {
  const query = responses()
    .where("userId", "==", uid)
    .where("applicationFormId", "==", formId)
    .limit(1);
  return (await (tx ? tx.get(query) : query.get())).docs[0]?.data();
}

export function createResponse(response: ApplicationResponse, tx: Transaction) {
  tx.create(responses().doc(response.id), response);
}

export function setResponse(response: ApplicationResponse, tx: Transaction) {
  tx.set(responses().doc(response.id), response);
}

export function updateResponse(
  id: string,
  patch: UpdateData<ApplicationResponse>,
  tx: Transaction,
) {
  tx.update(responses().doc(id), patch);
}

export async function reopenResponse(id: string, tx: Transaction) {
  const byResponse: Query[] = [
    appCollection(FirestoreCollection.ReviewAssignments).where(
      "applicationResponseId",
      "==",
      id,
    ),
    appCollection(FirestoreCollection.ReviewData).where(
      "applicationResponseId",
      "==",
      id,
    ),
    appCollection(FirestoreCollection.InterviewAssignments).where(
      "applicationResponseId",
      "==",
      id,
    ),
    appCollection(FirestoreCollection.InterviewData).where(
      "applicationResponseId",
      "==",
      id,
    ),
    appCollection(FirestoreCollection.ApplicationStatus).where(
      "responseId",
      "==",
      id,
    ),
  ];
  // Transactions require every read to happen before the first write.
  const snaps = await Promise.all(byResponse.map((q) => tx.get(q)));
  for (const snap of snaps) {
    for (const doc of snap.docs) tx.delete(doc.ref);
  }
  updateResponse(id, { status: ApplicationStatus.InProgress }, tx);
}
