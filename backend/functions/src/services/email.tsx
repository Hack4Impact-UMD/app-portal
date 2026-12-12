import type { DecisionsReleasedProps } from "@backend/src/emails/DecisionsReleased";
import { DecisionsReleased } from "@backend/src/emails/DecisionsReleased";
import type { SubmissionConfirmationProps } from "@backend/src/emails/SubmissionConfirmation";
import { SubmissionConfirmation } from "@backend/src/emails/SubmissionConfirmation";
import type { OutboxEmail } from "@backend/src/models/emailOutbox";
import {
  claimDueOutboxEmails,
  deleteOutboxEmail,
  enqueueOutboxEmails,
  markOutboxEmailFailed,
  releaseOutboxEmail,
} from "@backend/src/services/emailOutbox";
import { render } from "@react-email/components";
import type { AxiosRequestConfig, AxiosResponse } from "axios";
import axios, { isAxiosError } from "axios";
import axiosRetry, { retryAfter } from "axios-retry";
import admin from "firebase-admin";
import { Timestamp } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import type { ReactElement } from "react";

const MAX_DELAY_MS = 10_000;
const REQUEST_TIMEOUT_MS = 10_000;

const OUTBOX_SENDS_PER_SEC = 7;
const OUTBOX_BATCH_SIZE = 300;
const OUTBOX_LEASE_MS = 5 * 60_000;
const OUTBOX_MAX_ATTEMPTS = 10;

type SendMode = "live" | "test";

type SentEmail = {
  id: string;
  status: "sent" | "failed" | "unknown" | "bounce" | "complain";
  error?: string | null;
};

function isProviderFailure(res: AxiosResponse) {
  return (res.data as SentEmail | undefined)?.status === "failed";
}

export const bedrockClient = axios.create({ timeout: REQUEST_TIMEOUT_MS });

axiosRetry(bedrockClient, {
  retries: 3,
  retryDelay: (count, err) =>
    Math.min(axiosRetry.exponentialDelay(count, err, 250), MAX_DELAY_MS),
  shouldResetTimeout: true,
  validateResponse: (res) =>
    res.status >= 200 && res.status < 300 && !isProviderFailure(res),
  retryCondition: (err) => {
    const res = err.response;
    if (!res)
      return axiosRetry.isNetworkError(err) || err.code === "ECONNABORTED";
    return res.status === 429 || res.status >= 500 || isProviderFailure(res);
  },
  onRetry: (count, err) =>
    logger.warn(`Email send attempt ${count} failed: ${describeError(err)}`),
});

function describeError(err: unknown) {
  if (!isAxiosError(err)) return String(err);
  const res = err.response;
  if (!res) return `network error: ${err.message}`;
  const data = res.data as Partial<SentEmail> | undefined;
  if (isProviderFailure(res)) {
    return `provider failed to send email ${data?.id}: ${data?.error ?? "unknown error"}`;
  }
  const detail = (res.data as { error?: string } | undefined)?.error;
  return `Bedrock responded ${res.status}${detail ? `: ${detail}` : ""}`;
}

function sendMode(): SendMode {
  const mode = process.env.BEDROCK_MAIL_MODE;
  if (mode === "live" || mode === "test") return mode;
  return process.env.FUNCTIONS_EMULATOR === "true" ? "test" : "live";
}

function bedrockConfig() {
  const apiKey = process.env.BEDROCK_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return null;
  return {
    apiKey,
    from,
    apiUrl: process.env.BEDROCK_API_URL || "https://bedrock.umdh4i.org",
  };
}

async function renderEmail(element: ReactElement) {
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);
  return { html, text };
}

async function postEmail(
  config: NonNullable<ReturnType<typeof bedrockConfig>>,
  email: { to: string; subject: string; html: string; text: string },
  requestConfig: AxiosRequestConfig = {},
) {
  const { data } = await bedrockClient.post<SentEmail>(
    `${config.apiUrl}/v1/courier/mail/send`,
    {
      from: config.from,
      to: [email.to],
      subject: email.subject,
      body: { both: { html: email.html, text: email.text } },
      mode: sendMode(),
    },
    {
      ...requestConfig,
      headers: { Authorization: `Bearer ${config.apiKey}` },
    },
  );
  return data;
}

async function sendEmail(to: string, subject: string, element: ReactElement) {
  const config = bedrockConfig();
  const { html, text } = await renderEmail(element);

  if (!config) {
    logger.warn("BEDROCK_API_KEY or EMAIL_FROM is not set; skipping email");
    logger.log("Confirmation email", {
      subject,
      to,
      html,
      text,
    });
    return null;
  }

  try {
    return await postEmail(config, { to, subject, html, text });
  } catch (err) {
    throw new Error(describeError(err));
  }
}

export function sendSubmissionConfirmation(
  to: string,
  props: SubmissionConfirmationProps,
) {
  return sendEmail(
    to,
    `Your Hack4Impact-UMD ${props.semester} application was received`,
    <SubmissionConfirmation {...props} />,
  );
}

export type OutboxMessage = {
  toUserId: string;
  subject: string;
  element: ReactElement;
  id?: string;
};

async function sendToOutbox(messages: OutboxMessage[]) {
  const emails = await Promise.all(
    messages.map(async ({ element, ...message }) => ({
      ...message,
      ...(await renderEmail(element)),
    })),
  );
  return enqueueOutboxEmails(emails);
}

export function queueDecisionsReleasedEmails(
  form: { id: string; semester: string },
  recipients: { id: string; email: string; firstName: string }[],
) {
  const props: Omit<DecisionsReleasedProps, "firstName"> = {
    semester: form.semester,
  };
  return sendToOutbox(
    recipients.map((user) => ({
      id: `decisions-released-${form.id}-${user.id}`.replace(/\//g, "_"),
      toUserId: user.id,
      subject: `Your Hack4Impact-UMD ${form.semester} application decision is available`,
      element: <DecisionsReleased {...props} firstName={user.firstName} />,
    })),
  );
}

function retryAfterMs(err: unknown) {
  if (!isAxiosError(err) || err.response?.status !== 429) return null;
  return Math.max(retryAfter(err), 1000);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function processOutbox({
  batchSize = OUTBOX_BATCH_SIZE,
  sendsPerSec = OUTBOX_SENDS_PER_SEC,
} = {}) {
  const result = { sent: 0, failed: 0, deferred: 0 };
  const config = bedrockConfig();
  if (!config) {
    logger.warn("BEDROCK_API_KEY or EMAIL_FROM is not set; outbox not sent");
    return result;
  }

  const claimed = await claimDueOutboxEmails(batchSize, OUTBOX_LEASE_MS);
  if (claimed.length === 0) return result;

  const intervalMs = 1000 / sendsPerSec;
  let rateLimitedUntil: number | null = null;

  const attempt = async (email: OutboxEmail) => {
    try {
      const user = await admin.auth().getUser(email.toUserId);
      if (!user.email || !user.emailVerified) {
        throw new Error("outbox: not verified or no email");
      }
      const sent = await postEmail(
        config,
        {
          to: user.email,
          subject: email.subject,
          html: email.html,
          text: email.text,
        },
        {
          "axios-retry": { retries: 0 },
        },
      );
      logger.info(`Outbox email ${email.id} sent as ${sent.id}`);
      await deleteOutboxEmail(email.id);
      result.sent++;
    } catch (err) {
      const wait = retryAfterMs(err);
      if (wait !== null) {
        rateLimitedUntil = Math.max(rateLimitedUntil ?? 0, Date.now() + wait);
        await releaseOutboxEmail(
          email.id,
          Timestamp.fromMillis(rateLimitedUntil),
        );
        result.deferred++;
        return;
      }
      const error = describeError(err);
      logger.warn(`Outbox email ${email.id} failed: ${error}`);
      await markOutboxEmailFailed(email, error, OUTBOX_MAX_ATTEMPTS);
      result.failed++;
    }
  };

  const start = Date.now();
  const inFlight: Promise<void>[] = [];
  let launched = 0;
  for (const email of claimed) {
    const wait = start + launched * intervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    if (rateLimitedUntil !== null) break;
    inFlight.push(attempt(email));
    launched++;
  }
  await Promise.all(inFlight);

  const releaseAt = Timestamp.fromMillis(rateLimitedUntil ?? Date.now());
  const unsent = claimed.slice(launched);
  await Promise.all(unsent.map((e) => releaseOutboxEmail(e.id, releaseAt)));
  result.deferred += unsent.length;

  logger.info("Processed email outbox", result);
  return result;
}
