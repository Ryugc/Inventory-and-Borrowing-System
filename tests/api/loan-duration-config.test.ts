import { afterAll, afterEach, beforeEach, describe, expect, test } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/db.js";
import { bearer, createPending, login, passwords, resetAndSeed } from "../helpers.js";

let seeded: Awaited<ReturnType<typeof resetAndSeed>>;

beforeEach(async () => {
  seeded = await resetAndSeed();
});

afterEach(() => {
  delete process.env.MAX_LOAN_DAYS;
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function checkoutInDays(days: number) {
  const pending = await createPending(seeded.available.id, seeded.borrower.id);
  const token = await login("custodian@ku.ac.th", passwords.custodian);
  const dueAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  return request(app)
    .post(`/borrow-requests/${pending.id}/checkout`)
    .set("Authorization", bearer(token))
    .send({ dueAt });
}

describe("CHG-02 configurable maximum loan duration (BR-06, C-13)", () => {
  test("STS-LOAN-001: with MAX_LOAN_DAYS=7 a due date 8 days out is rejected with 400 naming the limit", async () => {
    process.env.MAX_LOAN_DAYS = "7";
    const response = await checkoutInDays(8);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toContain("7 days");
  });

  test("STS-LOAN-002: with MAX_LOAN_DAYS=7 a due date exactly 7 days out is accepted", async () => {
    process.env.MAX_LOAN_DAYS = "7";
    expect((await checkoutInDays(7)).status).toBeLessThan(300);
  });

  test("STS-LOAN-003: without MAX_LOAN_DAYS the 14-day maximum is unchanged", async () => {
    expect((await checkoutInDays(14)).status).toBeLessThan(300);
    await resetAndSeed().then((s) => { seeded = s; });
    const over = await checkoutInDays(15);
    expect(over.status).toBe(400);
    expect(over.body.error.message).toContain("14 days");
  });
});
