import { FirestoreCollection } from "@app-portal/shared/constants";
import { db } from "@backend/src/index";
import type { OutboxEmail } from "@backend/src/models/emailOutbox";
import { appCollection } from "@backend/src/utils/firestore";
import { GrpcStatus, Timestamp } from "firebase-admin/firestore";
import { v4 as uuidv4 } from "uuid";

import { runTransaction } from "./db";

const outbox = () => appCollection(FirestoreCollection.EmailOutbox);

export type NewOutboxEmail = Pick<
  OutboxEmail,
  "toUserId" | "subject" | "html" | "text"
> & {
  id?: string;
};

export async function enqueueOutboxEmails(emails: NewOutboxEmail[]) {
  const writer = db.bulkWriter();
  writer.onWriteError(
    (err) => err.code !== GrpcStatus.ALREADY_EXISTS && err.failedAttempts < 5,
  );

  const now = Timestamp.now();
  let created = 0;
  const errors: unknown[] = [];
  for (const { id = uuidv4(), ...email } of emails) {
    writer
      .create(outbox().doc(id), {
        ...email,
        id,
        status: "pending",
        attempts: 0,
        createdAt: now,
        nextAttemptAt: now,
      })
      .then(
        () => created++,
        (err: { code?: GrpcStatus }) => {
          if (err.code !== GrpcStatus.ALREADY_EXISTS) errors.push(err);
        },
      );
  }
  await writer.close();

  if (errors.length > 0) throw errors[0];
  return created;
}

export function claimDueOutboxEmails(limit: number, leaseMs: number) {
  return runTransaction(async (tx) => {
    const now = Timestamp.now();
    const snap = await tx.get(
      outbox()
        .where("status", "==", "pending")
        .where("nextAttemptAt", "<=", now)
        .orderBy("nextAttemptAt")
        .limit(limit),
    );
    const leaseUntil = Timestamp.fromMillis(now.toMillis() + leaseMs);
    for (const doc of snap.docs) {
      tx.update(doc.ref, { nextAttemptAt: leaseUntil });
    }
    return snap.docs.map((d) => d.data());
  });
}

export async function deleteOutboxEmail(id: string) {
  await outbox().doc(id).delete();
}

export async function markOutboxEmailFailed(
  email: OutboxEmail,
  error: string,
  maxAttempts: number,
) {
  const attempts = email.attempts + 1;
  await outbox()
    .doc(email.id)
    .update({
      status: attempts >= maxAttempts ? "failed" : "pending",
      attempts,
      lastError: error,
      nextAttemptAt: Timestamp.now(),
    });
}

export async function releaseOutboxEmail(id: string, at: Timestamp) {
  await outbox().doc(id).update({ nextAttemptAt: at });
}
