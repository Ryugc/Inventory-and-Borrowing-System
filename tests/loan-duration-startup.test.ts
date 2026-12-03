import { spawn } from "node:child_process";
import { describe, expect, test } from "vitest";

const VALID_URL = "postgresql://inventory:placeholder@localhost:5432/inventory_test?schema=public";

function runServer(maxLoanDays: string): Promise<{ started: boolean; exitCode: number | null; output: string }> {
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", PORT: "0", DATABASE_URL: VALID_URL, MAX_LOAN_DAYS: maxLoanDays };
  delete env.TEST_DATABASE_URL;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], { cwd: process.cwd(), env });
    let output = "";
    let started = false;
    let settled = false;
    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child.exitCode === null) child.kill();
      resolve({ started, exitCode, output });
    };
    const onData = (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes("Server listening")) { started = true; finish(null); }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("close", (code) => finish(code));
    const timer = setTimeout(() => finish(null), 20000);
  });
}

describe("CHG-02 startup validation of MAX_LOAN_DAYS (C-13)", () => {
  test.each(["0", "abc", "-3", "2.5"])("STS-LOAN-004: MAX_LOAN_DAYS=%s prevents startup", async (value) => {
    const result = await runServer(value);
    expect(result.started).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("Startup aborted");
    expect(result.output).toContain("MAX_LOAN_DAYS");
  }, 30000);
});
