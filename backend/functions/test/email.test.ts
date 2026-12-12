import { ApplicantRole } from "@app-portal/shared/constants";
import {
  bedrockClient,
  sendSubmissionConfirmation,
} from "@backend/src/services/email";
import type {
  AxiosAdapter,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from "axios";
import { AxiosError } from "axios";
import type { Mock } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const props = {
  firstName: "Ada",
  semester: "Spring 2027",
  roles: [ApplicantRole.Engineer, ApplicantRole.TechLead],
  submittedAt: new Date("2026-12-01T15:00:00Z"),
};

type Reply = {
  status: number;
  data: unknown;
  headers?: Record<string, string>;
};

const sent: Reply = { status: 200, data: { id: "e1", status: "sent" } };
const failed = (status: number, headers?: Record<string, string>): Reply => ({
  status,
  data: { error: "nope" },
  headers,
});

// Mirrors axios' own settle() so the retry interceptors see real responses.
function reply(config: InternalAxiosRequestConfig, r: Reply) {
  const res: AxiosResponse = {
    status: r.status,
    statusText: "",
    headers: r.headers ?? {},
    data: r.data,
    config,
  };
  if (config.validateStatus?.(res.status) ?? true) return Promise.resolve(res);
  return Promise.reject(
    new AxiosError(
      `Request failed with status code ${r.status}`,
      AxiosError.ERR_BAD_RESPONSE,
      config,
      null,
      res,
    ),
  );
}

describe("sendSubmissionConfirmation", () => {
  let adapter: Mock<AxiosAdapter>;
  let replies: Reply[];

  function respondWith(...r: Reply[]) {
    replies = r;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("BEDROCK_API_KEY", "test-key");
    vi.stubEnv("EMAIL_FROM", "apply@example.org");
    replies = [];
    adapter = vi.fn<AxiosAdapter>((config) =>
      reply(config, replies.length > 1 ? replies.shift()! : replies[0]),
    );
    bedrockClient.defaults.adapter = adapter;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sends to Bedrock in test mode under the emulator", async () => {
    respondWith(sent);
    await sendSubmissionConfirmation("ada@example.org", props);

    expect(adapter).toHaveBeenCalledTimes(1);
    const config = adapter.mock.calls[0][0];
    expect(config.url).toBe("https://bedrock.umdh4i.org/v1/courier/mail/send");
    expect(config.headers.Authorization).toBe("Bearer test-key");
    const body = JSON.parse(config.data as string);
    expect(body).toMatchObject({
      from: "apply@example.org",
      to: ["ada@example.org"],
      mode: "test",
    });
  });

  it("retries transient failures with backoff", async () => {
    respondWith(
      failed(503),
      failed(429, { "retry-after": "2" }),
      { status: 200, data: { id: "e1", status: "failed", error: "ses" } },
      sent,
    );

    const result = sendSubmissionConfirmation("ada@example.org", props);
    await vi.runAllTimersAsync();

    await expect(result).resolves.toMatchObject({ status: "sent" });
    expect(adapter).toHaveBeenCalledTimes(4);
  });

  it("waits for Retry-After, capped at 10s", async () => {
    respondWith(
      failed(429, { "retry-after": "3" }),
      failed(429, { "retry-after": "60" }),
      sent,
    );

    // No jitter, so retries land exactly at 3s and 3s + 10s.
    vi.spyOn(Math, "random").mockReturnValue(0);

    const result = sendSubmissionConfirmation("ada@example.org", props);
    await vi.advanceTimersByTimeAsync(2_900);
    expect(adapter).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(adapter).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(9_800);
    expect(adapter).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(200);
    expect(adapter).toHaveBeenCalledTimes(3);

    await expect(result).resolves.toMatchObject({ status: "sent" });
  });

  it("gives up after 3 retries", async () => {
    respondWith(failed(500));

    const result = sendSubmissionConfirmation("ada@example.org", props);
    const assertion = expect(result).rejects.toThrow("Bedrock responded 500");
    await vi.runAllTimersAsync();

    await assertion;
    expect(adapter).toHaveBeenCalledTimes(4);
  });

  it("does not retry client errors", async () => {
    respondWith(failed(422));

    await expect(
      sendSubmissionConfirmation("ada@example.org", props),
    ).rejects.toThrow("Bedrock responded 422: nope");
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it("skips sending when unconfigured", async () => {
    vi.stubEnv("BEDROCK_API_KEY", "");
    await expect(
      sendSubmissionConfirmation("ada@example.org", props),
    ).resolves.toBeNull();
    expect(adapter).not.toHaveBeenCalled();
  });
});
