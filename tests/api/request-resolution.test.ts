import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/db.js";
import { bearer, createPending, login, passwords, resetAndSeed } from "../helpers.js";

let seeded: Awaited<ReturnType<typeof resetAndSeed>>;

beforeEach(async () => {
  seeded = await resetAndSeed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const custodianToken = () => login("custodian@ku.ac.th", passwords.custodian);
const borrowerToken = () => login("borrower@ku.ac.th", passwords.borrower);
const borrower2Token = () => login("borrower2@ku.ac.th", passwords.borrower2);

const post = (path: string, token?: string) => {
  const req = request(app).post(path);
  return token ? req.set("Authorization", bearer(token)) : req;
};

const statusOf = async (id: string) =>
  (await prisma.borrowRequest.findUniqueOrThrow({ where: { id } })).status;

describe("C-12 request rejection and cancellation", () => {
  test("STS-REQ-001: Custodian rejects a pending request; unauthorized and missing requests fail", async () => {
    const pending = await createPending(seeded.available.id, seeded.borrower.id);
    const url = `/api/borrow-requests/${pending.id}/reject`;
    const loansBefore = await prisma.loanRecord.count();

    expect((await post(url)).status).toBe(401);
    expect((await post(url, await borrowerToken())).status).toBe(403);
    expect((await post(`/api/borrow-requests/${randomUUID()}/reject`, await custodianToken())).status).toBe(404);
    expect(await statusOf(pending.id)).toBe("PENDING");

    const response = await post(url, await custodianToken());
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("REJECTED");

    const stored = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: pending.id } });
    expect(stored.status).toBe("REJECTED");
    expect(stored.resolvedDate).not.toBeNull();
    const asset = await prisma.asset.findUniqueOrThrow({ where: { id: seeded.available.id } });
    expect(asset.status).toBe("AVAILABLE");
    expect(await prisma.loanRecord.count()).toBe(loansBefore);
  });

  test("STS-REQ-002: the owning Borrower cancels a pending request", async () => {
    const pending = await createPending(seeded.available.id, seeded.borrower.id);
    const loansBefore = await prisma.loanRecord.count();

    const response = await post(`/api/borrow-requests/${pending.id}/cancel`, await borrowerToken());
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("CANCELLED");

    const stored = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: pending.id } });
    expect(stored.status).toBe("CANCELLED");
    expect(stored.resolvedDate).not.toBeNull();
    const asset = await prisma.asset.findUniqueOrThrow({ where: { id: seeded.available.id } });
    expect(asset.status).toBe("AVAILABLE");
    expect(await prisma.loanRecord.count()).toBe(loansBefore);
  });

  test("STS-REQ-003: non-owner and Custodian cannot cancel; non-pending requests return 409 unchanged", async () => {
    const pending = await createPending(seeded.available.id, seeded.borrower.id);
    const cancelUrl = `/api/borrow-requests/${pending.id}/cancel`;
    const rejectUrl = `/api/borrow-requests/${pending.id}/reject`;

    expect((await post(cancelUrl)).status).toBe(401);
    expect((await post(cancelUrl, await borrower2Token())).status).toBe(403);
    expect((await post(cancelUrl, await custodianToken())).status).toBe(403);
    expect((await post(`/api/borrow-requests/${randomUUID()}/cancel`, await borrowerToken())).status).toBe(404);
    expect(await statusOf(pending.id)).toBe("PENDING");

    await prisma.borrowRequest.update({ where: { id: pending.id }, data: { status: "APPROVED" } });
    expect((await post(cancelUrl, await borrowerToken())).status).toBe(409);
    expect((await post(rejectUrl, await custodianToken())).status).toBe(409);
    expect(await statusOf(pending.id)).toBe("APPROVED");
  });
});
