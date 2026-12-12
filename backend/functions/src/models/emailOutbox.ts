import type { Timestamp } from "firebase-admin/firestore";

// Sent emails are deleted from the outbox.
type OutboxEmailStatus = "pending" | "failed";

export type OutboxEmail = {
  id: string;
  toUserId: string;
  subject: string;
  html: string;
  text: string;
  status: OutboxEmailStatus;
  attempts: number;
  createdAt: Timestamp;
  nextAttemptAt: Timestamp;
  lastError?: string;
};
