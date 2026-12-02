import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = process.cwd();
const SECRET = "SuperSecret-Passw0rd-123";
const VALID_URL = "postgresql://inventory:placeholder@localhost:5432/inventory_test?schema=public";

type RunResult = { started: boolean; exitCode: number | null; output: string };

// Starts the real server entry point in a child process. Resolves when the process exits,
// or as soon as it reports that it is listening (then the child is stopped).
function runServer(overrides: Record<string, string | undefined>): Promise<RunResult> {
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", PORT: "0" };
  delete env.DATABASE_URL;
  delete env.TEST_DATABASE_URL;
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }

  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], { cwd: root, env });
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
      if (output.includes("Server listening")) {
        started = true;
        finish(null);
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("close", (code) => finish(code));
    const timer = setTimeout(() => finish(null), 20000);
  });
}

describe("C-11 startup configuration validation", () => {
  test("STS-HARD-002: a missing DATABASE_URL prevents the server from starting", async () => {
    const result = await runServer({ DATABASE_URL: undefined });
    expect(result.started).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("Startup aborted");
    expect(result.output).toContain("DATABASE_URL");
  }, 30000);

  test("STS-HARD-002: an unsupported DATABASE_URL scheme prevents startup and does not disclose the secret", async () => {
    const result = await runServer({ DATABASE_URL: `mysql://inventory:${SECRET}@localhost:3306/inventory` });
    expect(result.started).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("Startup aborted");
    expect(result.output).toContain("DATABASE_URL");
    expect(result.output).not.toContain(SECRET);
  }, 30000);

  test("STS-HARD-002: a malformed DATABASE_URL prevents startup and its value is not printed", async () => {
    const result = await runServer({ DATABASE_URL: SECRET });
    expect(result.started).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("Startup aborted");
    expect(result.output).not.toContain(SECRET);
  }, 30000);

  test("STS-HARD-002: an invalid PORT prevents startup", async () => {
    const result = await runServer({ DATABASE_URL: VALID_URL, PORT: "not-a-port" });
    expect(result.started).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("Startup aborted");
    expect(result.output).toContain("PORT");
  }, 30000);

  test("STS-HARD-002: valid configuration still starts the server", async () => {
    const result = await runServer({ DATABASE_URL: VALID_URL });
    expect(result.started).toBe(true);
    expect(result.output).not.toContain("Startup aborted");
  }, 30000);
});

const read = (...parts: string[]) => readFileSync(path.join(root, ...parts), "utf8").replace(/^﻿/, "");

describe("C-11 regression suite and build in local, Docker and CI paths", () => {
  test("STS-HARD-003: npm test runs the Vitest suite and npm run build compiles the app", () => {
    const scripts = JSON.parse(read("package.json")).scripts;
    expect(scripts.test).toMatch(/vitest run/);
    expect(scripts.build).toMatch(/tsc/);
  });

  test("STS-HARD-003: CI installs, builds, runs the suite and then builds the Docker image", () => {
    const ci = read(".github", "workflows", "ci-docker.yml");
    const positions = ["npm ci", "npm run build", "npm test", "docker build"].map((step) => ci.indexOf(step));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  test("STS-HARD-003: the release pipeline runs the CI workflow before deploying", () => {
    expect(read(".github", "workflows", "deploy.yml")).toContain("ci-docker.yml");
  });

  test("STS-HARD-003: the production Dockerfile runs the production build", () => {
    expect(read("Dockerfile")).toContain("npm run build");
  });
});
