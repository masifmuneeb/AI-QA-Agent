
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const requestedIssue = process.argv[2];

const isMasterSuite = !requestedIssue;
const issueKey = requestedIssue || "ALL";

if (
  requestedIssue &&
  !/^[A-Z][A-Z0-9]+-\d+$/.test(requestedIssue)
) {
  throw new Error(`Invalid Jira issue key: ${requestedIssue}`);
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

function discoverIssueKeys(): string[] {
  const testCasesFolder = path.join(process.cwd(), "test-cases");

  if (!fs.existsSync(testCasesFolder)) {
    throw new Error("The test-cases folder was not found.");
  }

  const files = fs.readdirSync(testCasesFolder);

  const issueKeys = files
    .filter(file => file.endsWith(".json"))
    .map(file => path.basename(file, ".json"))
    .filter(name => /^[A-Z][A-Z0-9]+-\d+$/.test(name))
    .sort();

  if (issueKeys.length === 0) {
    throw new Error("No valid Jira test-case JSON files were found.");
  }

  return issueKeys;
}

function showFinalSummary(stats: PlaywrightStats) {
  const total =
    stats.expected +
    stats.unexpected +
    stats.skipped +
    stats.flaky;

  const passed = stats.expected;
  const failed = stats.unexpected;
  const skipped = stats.skipped;
  const flaky = stats.flaky;

  const passRate = total
    ? ((passed / total) * 100).toFixed(2)
    : "0.00";

  console.log("\n======================================");
  console.log("AI QA AGENT EXECUTION SUMMARY");
  console.log("======================================");
  console.log("Execution Mode:", isMasterSuite ? "MASTER SUITE" : "SINGLE JIRA STORY");
  console.log("Jira Issue:", isMasterSuite ? "ALL" : issueKey);
  console.log("Total Tests:", total);
  console.log("Passed:", passed);
  console.log("Failed:", failed);
  console.log("Skipped:", skipped);
  console.log("Flaky:", flaky);
  console.log("Pass Rate:", `${passRate}%`);
  console.log("======================================");
}

async function main() {
  console.log("\n======================================");
  console.log("AI QA AGENT STARTING");
  console.log("======================================");

  const issueKeys = isMasterSuite
    ? discoverIssueKeys()
    : [issueKey];

  console.log("\nJira stories selected:", issueKeys.join(", "));

  // STEP 1: Fetch every selected Jira story and load its test cases.
  for (const key of issueKeys) {
    const jira = runStep(`STEP 1: Fetching Jira Story ${key}`, [
      "tsx",
      "src/index.ts",
      key
    ]);

    if (!jira.success) {
      throw new Error(
        `Jira retrieval or test-case loading failed for ${key}.`
      );
    }
  }

  // STEP 2: Remove previous Playwright results.
  const resultsFolder = path.join(process.cwd(), "test-results");
  const resultsPath = path.join(resultsFolder, "results.json");

  fs.mkdirSync(resultsFolder, { recursive: true });

  if (fs.existsSync(resultsPath)) {
    fs.unlinkSync(resultsPath);
  }

  // STEP 3: Execute all tests together, or filter one Jira story.
  const playwrightArgs = ["playwright", "test"];

  if (!isMasterSuite) {
    playwrightArgs.push("--grep", `\\[${issueKey}\\]`);
  }

  const playwright = runStep(
    isMasterSuite
      ? "STEP 2: Executing MASTER TEST SUITE"
      : `STEP 2: Executing Playwright Tests for ${issueKey}`,
    playwrightArgs
  );

  // STEP 4: Check that fresh results were generated.
  if (!fs.existsSync(resultsPath)) {
    throw new Error("Playwright results JSON was not created.");
  }

  const reportData = JSON.parse(
    fs.readFileSync(resultsPath, "utf8")
  ) as PlaywrightReport;

  // STEP 5: Generate the Excel report.
  const report = runStep("STEP 3: Generating Excel Report", [
    "tsx",
    "src/create-excel-report.ts",
    issueKey
  ]);

  if (!report.success) {
    throw new Error("Excel report generation failed.");
  }

  // STEP 6: Display final summary.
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
