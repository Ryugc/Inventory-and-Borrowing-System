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

const getReport = (token?: string) => {
  const req = request(app).get("/api/reports/utilization");
  return token ? req.set("Authorization", bearer(token)) : req;
};

const DAY_MS = 24 * 60 * 60 * 1000;
let counter = 0;

const makeAsset = (category: string, status: "AVAILABLE" | "CHECKED_OUT" | "MAINTENANCE" = "AVAILABLE") => {
  counter += 1;
  return prisma.asset.create({
    data: { assetTag: `UTIL-${Date.now()}-${counter}`, name: `Utilization test asset ${counter}`, category, status }
  });
};

// Creates a pending request and checks it out through the real API; returns the loan id.
async function checkoutLoan(assetId: string, token: string): Promise<string> {
  const pending = await createPending(assetId, seeded.borrower.id);
  const response = await request(app)
    .post(`/borrow-requests/${pending.id}/checkout`)
    .set("Authorization", bearer(token))
    .send({});
  expect(response.status).toBe(201);
  return response.body.id as string;
}

describe("C-10 inventory utilization report", () => {
  test("STS-UTIL-001: Custodian receives accurate asset totals, status counts and category breakdown", async () => {
    const token = await custodianToken();
    await makeAsset("Util Cat A");
    await makeAsset("Util Cat A");
    await makeAsset("Util Cat B", "MAINTENANCE");

    const response = await getReport(token);
    expect(response.status).toBe(200);

    const assets = await prisma.asset.findMany();
    const count = (status: string) => assets.filter((asset) => asset.status === status).length;
    expect(response.body.totalAssets).toBe(assets.length);
    expect(response.body.assetsByStatus).toEqual({
      AVAILABLE: count("AVAILABLE"),
      CHECKED_OUT: count("CHECKED_OUT"),
      MAINTENANCE: count("MAINTENANCE")
    });

    const rows = response.body.assetsByCategory as Array<{ category: string; count: number }>;
    const byCategory = new Map(rows.map((row) => [row.category, row.count]));
    expect(byCategory.get("Util Cat A")).toBe(2);
    expect(byCategory.get("Util Cat B")).toBe(1);
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(assets.length);
  });

  test("STS-UTIL-002: active and overdue loan totals follow the unreturned-loan rules", async () => {
    const token = await custodianToken();
    const before = (await getReport(token)).body;
    expect(typeof before.activeLoans).toBe("number");
    expect(typeof before.overdueLoans).toBe("number");

    const current = await checkoutLoan((await makeAsset("Util Loans")).id, token);
    const overdueActive = await checkoutLoan((await makeAsset("Util Loans")).id, token);
    const overdueFlagged = await checkoutLoan((await makeAsset("Util Loans")).id, token);
    const returned = await checkoutLoan((await makeAsset("Util Loans")).id, token);

    const past = new Date(Date.now() - 3 * DAY_MS);
    // Past due, but the persisted status has not been updated yet: still counts as overdue.
    await prisma.loanRecord.update({ where: { id: overdueActive }, data: { dueDate: past } });
    // Past due and already flagged OVERDUE: counts as active and overdue.
    await prisma.loanRecord.update({ where: { id: overdueFlagged }, data: { dueDate: past, status: "OVERDUE" } });
    // Past due but returned: must be excluded from both totals.
    await prisma.loanRecord.update({ where: { id: returned }, data: { dueDate: past } });
    const returnResponse = await request(app)
      .post(`/loans/${returned}/return`)
      .set("Authorization", bearer(token))
      .send({});
    expect(returnResponse.status).toBe(200);

    const after = (await getReport(token)).body;
    expect(current).toBeTruthy();
    expect(after.activeLoans).toBe(before.activeLoans + 3);
    expect(after.overdueLoans).toBe(before.overdueLoans + 2);
  });

  test("STS-UTIL-003: unauthenticated and Borrower requests are denied; Custodian is allowed", async () => {
    const unauthenticated = await getReport();
    expect(unauthenticated.status).toBe(401);

    const borrower = await getReport(await borrowerToken());
    expect(borrower.status).toBe(403);
    expect(borrower.body.totalAssets).toBeUndefined();

    const custodian = await getReport(await custodianToken());
    expect(custodian.status).toBe(200);
  });
});
