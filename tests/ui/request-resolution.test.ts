import { readFileSync } from "node:fs";
import path from "node:path";

const js = readFileSync(path.join(process.cwd(), "public", "app.js"), "utf8")
  .replace(/^\uFEFF/, "")
  .replace(/\r\n/g, "\n");

// Body of a top-level function: from its declaration to the first closing brace at column 0.
const fn = (name: string) =>
  js.match(new RegExp("async function " + name + "\\(\\)[\\s\\S]*?\\n}\\n"))?.[0] ?? "";

describe("STS-REQ-004: reject and cancel controls in the UI (C-12)", () => {
  test("Custodian pending list renders a Reject button for each request", () => {
    const body = fn("loadPendingRequests");
    expect(body).toContain("reject-button");
    expect(body).toMatch(/reject-button[^`]*data-id="\$\{escapeHtml\(request\.id\)\}"/);
  });

  test("Borrower request list renders a Cancel button only for PENDING requests", () => {
    const body = fn("loadRequests");
    expect(body).toContain("cancel-button");
    expect(body).toMatch(/request\.status === "PENDING"\s*\?[^:]*cancel-button/);
  });

  test("Reject and Cancel buttons call the C-12 endpoints with POST", () => {
    expect(js).toMatch(/\/borrow-requests\/\$\{encodeURIComponent\([^)]*\)\}\/reject`,\s*\{\s*method: "POST"/);
    expect(js).toMatch(/\/borrow-requests\/\$\{encodeURIComponent\([^)]*\)\}\/cancel`,\s*\{\s*method: "POST"/);
  });
});
