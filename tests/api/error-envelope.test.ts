import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/db.js";
import { inventoryService } from "../../src/services/inventoryService.js";
import { bearer, login, passwords, resetAndSeed } from "../helpers.js";

beforeEach(async () => {
  await resetAndSeed();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// C-11 envelope: {"error":{"status":<HTTP status>,"code":"<stable code>","message":"<safe message>"}}
function expectEnvelope(response: request.Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers["content-type"]).toMatch(/application\/json/);
  expect(response.body.error).toEqual({
    status,
    code: expect.stringMatching(/^[A-Z][A-Z0-9_]*$/),
    message: expect.any(String)
  });
  expect(response.body.error.message.length).toBeGreaterThan(0);
}

describe("C-11 common JSON error envelope", () => {
  test("STS-HARD-001: malformed JSON returns 400 in the common envelope", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{ this is not valid json");
    expectEnvelope(response, 400);
  });

  test("STS-HARD-001: an unmatched route returns 404 in the common envelope", async () => {
    expectEnvelope(await request(app).get("/api/this-route-does-not-exist"), 404);
    expectEnvelope(await request(app).post("/api/assets/unknown/nowhere"), 404);
  });

  test("STS-HARD-001: an unexpected server failure returns 500 in the envelope without leaking internals", async () => {
    const token = await login("custodian@ku.ac.th", passwords.custodian);
    vi.spyOn(inventoryService, "listAssets").mockRejectedValueOnce(
      new Error("SELECT * FROM secret_table WHERE password = 'hunter2'")
    );
    const response = await request(app).get("/api/assets").set("Authorization", bearer(token));
    expectEnvelope(response, 500);
    const raw = JSON.stringify(response.body);
    expect(raw).not.toContain("secret_table");
    expect(raw).not.toContain("hunter2");
    expect(raw).not.toMatch(/\bat .*\(.*:\d+:\d+\)/);
  });

  test("STS-HARD-001: expected authentication, authorization and validation errors keep their status and use the envelope", async () => {
    const borrower = await login("borrower@ku.ac.th", passwords.borrower);
    const custodian = await login("custodian@ku.ac.th", passwords.custodian);

    expectEnvelope(await request(app).get("/api/assets"), 401);
    expectEnvelope(
      await request(app)
        .post("/api/assets")
        .set("Authorization", bearer(borrower))
        .send({ assetTag: "ENV-1", name: "Envelope test", category: "Test" }),
      403
    );
    expectEnvelope(await request(app).get("/api/assets?status=NOT_A_STATUS").set("Authorization", bearer(custodian)), 400);
  });
});
