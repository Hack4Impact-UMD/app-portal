import type { SubmissionConfirmationProps } from "@backend/src/emails/SubmissionConfirmation";
import { SubmissionConfirmation } from "@backend/src/emails/SubmissionConfirmation";
import { render } from "@react-email/components";
import type { AxiosResponse } from "axios";
import axios, { isAxiosError } from "axios";
import axiosRetry from "axios-retry";
import { logger } from "firebase-functions";
import type { ReactElement } from "react";

const MAX_DELAY_MS = 10_000;
const REQUEST_TIMEOUT_MS = 10_000;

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

async function sendEmail(to: string, subject: string, element: ReactElement) {
  const apiKey = process.env.BEDROCK_API_KEY;
  const from = process.env.EMAIL_FROM;
  const apiUrl = process.env.BEDROCK_API_URL || "https://bedrock.umdh4i.org";

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  if (process.env.FUNCTIONS_EMULATOR) {
    logger.log("Confirmation email", {
      subject,
      to,
      html,
      text,
    });
    return null;
  }

  if (!apiKey || !from) {
    logger.warn("BEDROCK_API_KEY or EMAIL_FROM is not set; skipping email");
    return null;
  }

  try {
    const { data } = await bedrockClient.post<SentEmail>(
      `${apiUrl}/v1/courier/mail/send`,
      {
        from,
        to: [to],
        subject,
        body: { both: { html, text } },
        mode: sendMode(),
      },
      { headers: { Authorization: `Bearer ${apiKey}` } },
    );
    return data;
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
