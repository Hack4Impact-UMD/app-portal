import { bedrockClient } from "@backend/src/services/email";
import type {
  AxiosAdapter,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from "axios";
import { AxiosError } from "axios";
import { vi } from "vitest";

export type Reply = {
  status: number;
  data: unknown;
  headers?: Record<string, string>;
};

export const sent: Reply = { status: 200, data: { id: "e1", status: "sent" } };
export const failed = (
  status: number,
  headers?: Record<string, string>,
): Reply => ({ status, data: { error: "nope" }, headers });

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

export type SentRequest = { to: string[]; from: string; mode: string };

// Swaps the Bedrock client's adapter for a fake, below axios-retry's
// interceptors. Replies are used in order and the last one repeats; `respondTo`
// picks a reply per request instead.
export function mockBedrock() {
  vi.stubEnv("BEDROCK_API_KEY", "test-key");
  vi.stubEnv("EMAIL_FROM", "apply@example.org");

  let replies: Reply[] = [sent];
  let respond: ((body: SentRequest) => Reply) | null = null;
  const adapter = vi.fn<AxiosAdapter>((config) => {
    if (respond) {
      return reply(config, respond(JSON.parse(config.data as string)));
    }
    return reply(config, replies.length > 1 ? replies.shift()! : replies[0]);
  });
  bedrockClient.defaults.adapter = adapter;

  return {
    adapter,
    requests: () =>
      adapter.mock.calls.map(
        ([config]) => JSON.parse(config.data as string) as SentRequest,
      ),
    respondWith: (...r: Reply[]) => {
      replies = r;
    },
    respondTo: (fn: (body: SentRequest) => Reply) => {
      respond = fn;
    },
  };
}
