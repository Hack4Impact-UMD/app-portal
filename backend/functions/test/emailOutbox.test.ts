import {
  ApplicantRole,
  ApplicationStatus,
  FirestoreCollection,
  PermissionRole,
  ReviewStatus,
} from "@app-portal/shared/constants";
import { processOutbox } from "@backend/src/services/email";
import { enqueueOutboxEmails } from "@backend/src/services/emailOutbox";
import { appCollection } from "@backend/src/utils/firestore";
import admin from "firebase-admin";
import { Timestamp } from "firebase-admin/firestore";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { failed, mockBedrock, sent } from "./bedrock";
import {
  caller,
  createUser,
  resetEmulators,
  seedForm,
  seedResponse,
  seedStatus,
} from "./helpers";

const outbox = () => appCollection(FirestoreCollection.EmailOutbox);
const outboxDocs = async () => (await outbox().get()).docs.map((d) => d.data());

// Fast enough that tests don't wait on the real 7/sec pacing.
const FAST = { sendsPerSec: 1000 };

// Creates a user per address and queues an email to each, keyed by address.
async function queue(to: string[], { emailVerified = true } = {}) {
  const users = await Promise.all(
    to.map((email) => createUser({ email, emailVerified })),
  );
  await enqueueOutboxEmails(
    users.map((user) => ({
      id: user.email,
      toUserId: user.uid,
      subject: "s",
      html: "h",
      text: "t",
    })),
  );
  return users;
}

beforeEach(resetEmulators);
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("setDecisionsReleased", () => {
  async function decidedApplicant(
    formId: string,
    roles = [ApplicantRole.Engineer],
  ) {
    const user = await createUser();
    const response = await seedResponse(user.uid, formId, {
      status: ApplicationStatus.Submitted,
      rolesApplied: roles,
    });
    for (const role of roles) {
      await seedStatus(response.id, formId, ReviewStatus.Accepted, role);
    }
    return user;
  }

  it("queues one email per external applicant, once", async () => {
    const sr = await createUser({ role: PermissionRole.SuperReviewer });
    const form = await seedForm();
    const multiRole = await decidedApplicant(form.id, [
      ApplicantRole.Engineer,
      ApplicantRole.Designer,
    ]);
    const single = await decidedApplicant(form.id);
    const internal = await decidedApplicant(form.id);
    await appCollection(FirestoreCollection.Users)
      .doc(internal.uid)
      .update({ isInternal: true });
    const api = caller(sr.idToken);

    await expect(
      api.forms.setDecisionsReleased({ id: form.id, released: true }),
    ).resolves.toEqual({ emailsQueued: 2 });
    const queued = await outboxDocs();
    expect(queued.map((e) => e.toUserId).sort()).toEqual(
      [multiRole.uid, single.uid].sort(),
    );
    expect(queued.every((e) => e.status === "pending")).toBe(true);

    // Already released: nobody is emailed again.
    await expect(
      api.forms.setDecisionsReleased({ id: form.id, released: true }),
    ).resolves.toEqual({ emailsQueued: 0 });

    // Still-queued copies aren't duplicated by a re-release.
    await api.forms.setDecisionsReleased({ id: form.id, released: false });
    await expect(
      api.forms.setDecisionsReleased({ id: form.id, released: true }),
    ).resolves.toEqual({ emailsQueued: 0 });
    expect(await outboxDocs()).toHaveLength(2);
  });

  it("re-notifies after an unrelease once earlier emails were sent", async () => {
    mockBedrock();
    const sr = await createUser({ role: PermissionRole.SuperReviewer });
    const form = await seedForm();
    await decidedApplicant(form.id);
    const api = caller(sr.idToken);

    await api.forms.setDecisionsReleased({ id: form.id, released: true });
    await processOutbox(FAST);
    expect(await outboxDocs()).toHaveLength(0);

    await api.forms.setDecisionsReleased({ id: form.id, released: false });
    await expect(
      api.forms.setDecisionsReleased({ id: form.id, released: true }),
    ).resolves.toEqual({ emailsQueued: 1 });
  });
});

describe("processOutbox", () => {
  it("sends due emails and deletes them from the outbox", async () => {
    const bedrock = mockBedrock();
    await queue(["a@x.org", "b@x.org"]);

    await expect(processOutbox(FAST)).resolves.toEqual({
      sent: 2,
      failed: 0,
      deferred: 0,
    });
    expect(bedrock.requests().map((r) => r.to)).toEqual(
      expect.arrayContaining([["a@x.org"], ["b@x.org"]]),
    );
    expect(await outboxDocs()).toHaveLength(0);

    await expect(processOutbox(FAST)).resolves.toMatchObject({ sent: 0 });
    expect(bedrock.adapter).toHaveBeenCalledTimes(2);
  });

  it("sends each email once, without in-request retries", async () => {
    const bedrock = mockBedrock();
    bedrock.respondWith(failed(503), sent);
    await queue(["a@x.org"]);

    await expect(processOutbox(FAST)).resolves.toMatchObject({ failed: 1 });
    expect(bedrock.adapter).toHaveBeenCalledTimes(1);
  });

  it("retries failed emails on the next run", async () => {
    const bedrock = mockBedrock();
    bedrock.respondTo((req) =>
      req.to[0] === "bad@x.org" ? failed(500) : sent,
    );
    await queue(["ok@x.org", "bad@x.org"]);

    await expect(processOutbox(FAST)).resolves.toMatchObject({
      sent: 1,
      failed: 1,
    });
    const bad = (await outbox().doc("bad@x.org").get()).data();
    expect(bad).toMatchObject({
      status: "pending",
      attempts: 1,
      lastError: "Bedrock responded 500: nope",
    });

    bedrock.respondTo(() => sent);
    await expect(processOutbox(FAST)).resolves.toMatchObject({ sent: 1 });
    expect(await outboxDocs()).toHaveLength(0);
  });

  it("gives up after 10 attempts", async () => {
    mockBedrock().respondWith(failed(422));
    await queue(["bad@x.org"]);

    for (let i = 0; i < 10; i++) await processOutbox(FAST);
    expect((await outbox().doc("bad@x.org").get()).data()).toMatchObject({
      status: "failed",
      attempts: 10,
    });
    await expect(processOutbox(FAST)).resolves.toMatchObject({ failed: 0 });
  });

  it("stops on a 429 and defers the rest until Retry-After", async () => {
    const bedrock = mockBedrock();
    bedrock.respondWith(sent, failed(429, { "retry-after": "30" }));
    await queue(["a@x.org", "b@x.org", "c@x.org", "d@x.org"]);

    // Slow enough that the 429 lands before the later sends start.
    const result = await processOutbox({ sendsPerSec: 20 });
    expect(result.sent).toBe(1);
    expect(result.deferred).toBe(3);

    const pending = (await outboxDocs()).filter((e) => e.status === "pending");
    expect(pending).toHaveLength(3);
    const soonest = Math.min(...pending.map((e) => e.nextAttemptAt.toMillis()));
    expect(soonest).toBeGreaterThan(Date.now() + 25_000);
    // A rate limit isn't the email's fault, so it isn't counted as an attempt.
    expect(pending.every((e) => e.attempts === 0)).toBe(true);
  });

  it("paces sends to the configured rate", async () => {
    const bedrock = mockBedrock();
    await queue(["a@x.org", "b@x.org", "c@x.org", "d@x.org", "e@x.org"]);
    const starts: number[] = [];
    bedrock.respondTo(() => {
      starts.push(Date.now());
      return sent;
    });

    await processOutbox({ sendsPerSec: 20 });
    expect(starts).toHaveLength(5);
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(45);
    }
  });

  it("skips emails that aren't due yet", async () => {
    const bedrock = mockBedrock();
    await queue(["later@x.org"]);
    await outbox()
      .doc("later@x.org")
      .update({ nextAttemptAt: Timestamp.fromMillis(Date.now() + 60_000) });

    await expect(processOutbox(FAST)).resolves.toMatchObject({ sent: 0 });
    expect(bedrock.adapter).not.toHaveBeenCalled();
  });

  it("counts an unverified recipient as a failed attempt", async () => {
    const bedrock = mockBedrock();
    await queue(["unverified@x.org"], { emailVerified: false });

    await expect(processOutbox(FAST)).resolves.toMatchObject({ failed: 1 });
    expect(bedrock.adapter).not.toHaveBeenCalled();
    expect((await outbox().doc("unverified@x.org").get()).data()).toMatchObject(
      { status: "pending", attempts: 1 },
    );
  });

  it("counts a deleted recipient as a failed attempt", async () => {
    const bedrock = mockBedrock();
    const [user] = await queue(["gone@x.org"]);
    await admin.auth().deleteUser(user.uid);

    await expect(processOutbox(FAST)).resolves.toMatchObject({ failed: 1 });
    expect(bedrock.adapter).not.toHaveBeenCalled();
    expect((await outbox().doc("gone@x.org").get()).data()).toMatchObject({
      status: "pending",
      attempts: 1,
    });
  });

  it("leaves the outbox alone when Bedrock isn't configured", async () => {
    await queue(["a@x.org"]);
    await expect(processOutbox(FAST)).resolves.toMatchObject({ sent: 0 });
    expect((await outbox().doc("a@x.org").get()).data()?.status).toBe(
      "pending",
    );
  });
});
