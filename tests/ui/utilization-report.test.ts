import { readFileSync } from "node:fs";
import path from "node:path";

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), "public", file), "utf8")
    .replace(/^﻿/, "")
    .replace(/\r\n/g, "\n");

const html = read("index.html");
const js = read("app.js");

// Body of a top-level function: from its declaration to the first closing brace at column 0.
const fn = (name: string) =>
  js.match(new RegExp("async function " + name + "\\(\\)[\\s\\S]*?\\n}\\n"))?.[0] ?? "";

describe("STS-UTIL-003 (UI): utilization report panel is role-gated (C-10)", () => {
  test("index.html has a report tab hidden by default, a report panel and a content area", () => {
    expect(html).toMatch(/<button id="reportTab" class="tab hidden"[^>]*data-view="report"/);
    expect(html).toMatch(/<section id="reportPanel" class="panel hidden"/);
    expect(html).toContain('id="reportContent"');
  });

  test("the report tab is shown to the Custodian only", () => {
    expect(js).toMatch(/#reportTab"\)\.classList\.toggle\("hidden", session\.role !== "CUSTODIAN"\)/);
  });

  test("loadUtilization calls the C-10 endpoint, renders every report field and only runs for a Custodian", () => {
    const body = fn("loadUtilization");
    expect(body).toContain("/api/reports/utilization");
    expect(body).toContain('state.role !== "CUSTODIAN"');
    for (const field of ["totalAssets", "assetsByStatus", "assetsByCategory", "activeLoans", "overdueLoans"]) {
      expect(body).toContain(field);
    }
  });

  test("opening the report tab loads the report", () => {
    expect(js).toMatch(/dataset\.view === "report"\)\s*loadUtilization\(\)/);
  });
});
