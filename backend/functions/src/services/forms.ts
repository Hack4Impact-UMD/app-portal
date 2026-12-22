import { FirestoreCollection } from "@app-portal/shared/constants";
import { db } from "@backend/src/index";
import type { ApplicationForm } from "@backend/src/models/appForm";
import { getDocsById } from "@backend/src/utils/batch";
import { appCollection } from "@backend/src/utils/firestore";
import type { Transaction, UpdateData } from "firebase-admin/firestore";

// gRPC status code Firestore returns when create() hits an existing document.
const ALREADY_EXISTS = 6;

const forms = () => appCollection(FirestoreCollection.ApplicationForms);

export async function getForm(id: string, tx?: Transaction) {
  const ref = forms().doc(id);
  return (await (tx ? tx.get(ref) : ref.get())).data();
}

export function getForms(ids: Iterable<string>) {
  return getDocsById(forms(), ids);
}

export async function listForms() {
  return (await forms().get()).docs.map((d) => ({ ...d.data(), id: d.id }));
}

export async function listFormActiveFlags() {
  return (await forms().select("isActive").get()).docs.map((d) => ({
    id: d.id,
    isActive: d.get("isActive") === true,
  }));
}

// Filtered here because older forms have no isPrivate field to query on.
async function activePublicFormDocs() {
  const active = await forms().where("isActive", "==", true).get();
  return active.docs.filter((d) => !d.data().isPrivate);
}

export async function getActivePublicForm() {
  return (await activePublicFormDocs())[0]?.data();
}

export async function listFormsInvitingUser(uid: string) {
  return (
    await forms().where("invitedUsers", "array-contains", uid).get()
  ).docs.map((d) => d.data());
}

// Returns false if a form with this ID already exists.
export async function createForm(form: ApplicationForm) {
  try {
    await forms().doc(form.id).create(form);
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === ALREADY_EXISTS) return false;
    throw error;
  }
}

export async function setForm(form: ApplicationForm) {
  await forms().doc(form.id).set(form);
}

export async function updateForm(
  id: string,
  patch: UpdateData<ApplicationForm>,
) {
  await forms().doc(id).update(patch);
}

// Only one public form may be active at a time; private forms are independent.
export async function setActiveForm(form: ApplicationForm, active: boolean) {
  const batch = db.batch();
  batch.update(forms().doc(form.id), { isActive: active });
  if (active && !form.isPrivate) {
    for (const d of await activePublicFormDocs()) {
      if (d.id !== form.id) batch.update(d.ref, { isActive: false });
    }
  }
  await batch.commit();
}
