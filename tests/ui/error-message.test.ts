import { readFileSync } from "node:fs";
import path from "node:path";

const js = readFileSync(path.join(process.cwd(), "public", "app.js"), "utf8")
  .replace(/^﻿/, "")
  .replace(/\r\n/g, "\n");

// Body of the api() helper: from its declaration to the first closing brace at column 0.
const apiBody = js.match(/async function api\(path, options = \{\}\)[\s\S]*?\n}\n/)?.[0] ?? "";

describe("STS-HARD-001 (UI): failed requests keep showing the server message (C-11)", () => {
  test("api() reads the message from the common error envelope", () => {
    expect(apiBody).not.toBe("");
    expect(apiBody).toContain("body?.error?.message");
  });

  test("api() still reports the HTTP status with the message in the existing error alert", () => {
    expect(apiBody).toContain("showHttpAlert(response.status, message)");
  });
});
