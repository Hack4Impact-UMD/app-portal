import { processOutbox } from "@backend/src/services/email";
import { logger } from "firebase-functions";
import { onSchedule } from "firebase-functions/v2/scheduler";

export const processEmailOutboxOnSchedule = onSchedule(
  {
    schedule: "* * * * *",
    region: process.env.GCP_REGION || "us-east4",
    // A batch takes ~45s; claimed emails stay leased well past this.
    timeoutSeconds: 120,
  },
  async () => {
    try {
      await processOutbox();
    } catch (error) {
      logger.error("Error processing email outbox:", error);
    }
  },
);
