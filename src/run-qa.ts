
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const issueKey = process.argv[2] || "KAN-4";

if (!/^[A-Z][A-Z0-9]+-\d+$/.test(issueKey)) {
  throw new Error(`Invalid Jira issue key: ${issueKey}`);
}

interface PlaywrightStats {
  expected: number;
  unexpected: number;
  skipped: number;
  flaky: number;
}

interface PlaywrightReport {
  stats: PlaywrightStats;
}

function runStep(
  description: string,
  args: string[]
): { success: boolean; output: string } {
  console.log("\n======================================");
  console.log(description);
  console.log("======================================\n");

  const command = process.platform === "win32" ? "npx.cmd" : "npx";

  const result = spawnSync(command, args, {
    encoding: "utf8",
    shell: process.platform === "win32"
  });

  if (result.stdout) {
    process.stdout.write(result.stdout);
  }

  if (result.stderr) {
    process.stderr.write(result.stderr);
  }

  if (result.error) {
    console.error("Process error:", result.error);
  }

  return {
    success: result.status === 0,
    output: result.stdout || ""
  };
}

function showFinalSummary(stats: PlaywrightStats) {
  const total =
    stats.expected + stats.unexpected + stats.skipped + stats.flaky;

  const passed = stats.expected + stats.flaky;
  const failed = stats.unexpected;
  const skipped = stats.skipped;

  const passRate = total
    ? ((passed / total) * 100).toFixed(2)
    : "0.00";

  console.log("\n======================================");
  console.log("AI QA AGENT EXECUTION SUMMARY");
  console.log("======================================");
  console.log("Jira Issue:", issueKey);
  console.log("Total Tests:", total);
  console.log("Passed:", passed);
  console.log("Failed:", failed);
  console.log("Skipped:", skipped);
  console.log("Flaky:", stats.flaky);
  console.log("Pass Rate:", `${passRate}%`);
  console.log("======================================");
}

async function main() {
  console.log(`\nAI QA Agent starting for ${issueKey}`);

  // STEP 1: Fetch Jira story and load test cases
  const jira = runStep("STEP 1: Fetching Jira Story", [
    "tsx",
    "src/index.ts",
    issueKey
  ]);

  if (!jira.success) {
    throw new Error("Jira retrieval or test-case loading failed.");
  }

  // STEP 2: Remove previous results to prevent stale reports
  const resultsPath = path.join(
    process.cwd(),
    "test-results",
    "results.json"
  );

  if (fs.existsSync(resultsPath)) {
    fs.unlinkSync(resultsPath);
  }

  // STEP 3: Execute Playwright tests
  const playwright = runStep(
  `STEP 2: Executing Playwright Tests for ${issueKey}`,
  [
    "playwright",
    "test",
    "--grep",
    `\\[${issueKey}\\]`
  ]
);

  // STEP 4: Check whether fresh results were generated
  if (!fs.existsSync(resultsPath)) {
    throw new Error("Playwright results JSON was not created.");
  }

  const reportData = JSON.parse(
    fs.readFileSync(resultsPath, "utf8")
  ) as PlaywrightReport;

  // STEP 5: Generate Excel report, even if some tests failed
  const report = runStep("STEP 3: Generating Excel Report", [
    "tsx",
    "src/create-excel-report.ts",
    issueKey
  ]);

  if (!report.success) {
    throw new Error("Excel report generation failed.");
  }

  // STEP 6: Display final execution summary
  showFinalSummary(reportData.stats);

  const reportLine = report.output
    .split(/\r?\n/)
    .find(line => line.startsWith("Report:"));

  if (reportLine) {
    console.log("\n" + reportLine);
  } else {
    console.log("\nExcel report generated in the reports folder.");
  }

  if (!playwright.success) {
    throw new Error(
      "Some Playwright tests failed. Review the Excel report."
    );
  }

  console.log("\nAI QA AGENT WORKFLOW COMPLETED SUCCESSFULLY!");
}

main().catch(error => {
  console.error("\nAI QA Agent stopped:", error.message);
  process.exitCode = 1;
});
