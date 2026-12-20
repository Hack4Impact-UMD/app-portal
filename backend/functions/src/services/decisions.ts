import { FirestoreCollection } from "@app-portal/shared/constants";
import type { DecisionConfirmation } from "@app-portal/shared/types";
import { appCollection } from "@backend/src/utils/firestore";
import type { Transaction } from "firebase-admin/firestore";

const decisions = () => appCollection(FirestoreCollection.DecisionStatus);

export async function listConfirmationsForForm(formId: string) {
  return (await decisions().where("formId", "==", formId).get()).docs.map((d) =>
    d.data(),
  );
}

export async function getConfirmation(uid: string, responseId: string) {
  return (
    await decisions()
      .where("userId", "==", uid)
      .where("responseId", "==", responseId)
      .limit(1)
      .get()
  ).docs[0]?.data();
}

export async function responseHasConfirmation(
  responseId: string,
  tx?: Transaction,
) {
  const query = decisions().where("responseId", "==", responseId).limit(1);
  return !(await (tx ? tx.get(query) : query.get())).empty;
}

export function setConfirmation(
  confirmation: DecisionConfirmation,
  tx: Transaction,
) {
  tx.set(
    decisions().doc(`${confirmation.responseId}_${confirmation.userId}`),
    confirmation,
  );
}
