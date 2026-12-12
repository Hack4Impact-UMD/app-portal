import type { Timestamp } from "firebase-admin/firestore";

// Sent emails are deleted from the outbox.
type OutboxEmailStatus = "pending" | "failed";

export type OutboxEmail = {
  id: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  status: OutboxEmailStatus;
  attempts: number;
  createdAt: Timestamp;
  // When a pending email may next be claimed. Claiming pushes this forward as
  // a lease, so a crashed run's emails become claimable again on their own.
  nextAttemptAt: Timestamp;
  lastError?: string;
};
