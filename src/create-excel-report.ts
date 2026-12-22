
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";

interface TestCase {
  id: string;
  title: string;
  type: string;
  expectedResult: string;
}

interface TestCaseFile {
  issueKey: string;
  title: string;
  testCases: TestCase[];
}

interface PlaywrightResult {
  status: string;
  duration: number;
  error?: {
    message?: string;
  };
  errors?: {
    message?: string;
  }[];
}

interface PlaywrightTest {
  results: PlaywrightResult[];
}

interface PlaywrightSpec {
  title: string;
  tests?: PlaywrightTest[];
}

interface PlaywrightSuite {
  title: string;
  specs?: PlaywrightSpec[];
  suites?: PlaywrightSuite[];
}

interface ExecutedTest {
  issueKey: string;
  id: string;
  title: string;
  status: string;
  duration: number;
  error: string;
}

interface PlaywrightReport {
  suites: PlaywrightSuite[];
}

const requestedIssue = process.argv[2] || "KAN-4";
const isMasterSuite = requestedIssue === "ALL";

function collectTests(
  suites: PlaywrightSuite[],
  results: ExecutedTest[] = []
): ExecutedTest[] {
  for (const suite of suites) {
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        const attempts = test.results || [];
        const lastAttempt = attempts[attempts.length - 1];

        const issueMatch = spec.title.match(
          /\[([A-Z][A-Z0-9]+-\d+)\]/
        );

        const testId = spec.title.match(/TC-\d+/)?.[0] || "N/A";

        results.push({
          issueKey: issueMatch?.[1] || "UNKNOWN",
          id: testId,
          title: spec.title,
          status: lastAttempt?.status || "unknown",
          duration: attempts.reduce(
            (total, result) => total + (result.duration || 0),
            0
          ),
          error:
            lastAttempt?.error?.message ||
            lastAttempt?.errors?.map(error => error.message).join("\n") ||
            ""
        });
      }
    }

    collectTests(suite.suites || [], results);
  }

  return results;
}

function getStatusCounts(tests: ExecutedTest[]) {
  const passed = tests.filter(
    test => test.status === "passed"
  ).length;

  const failed = tests.filter(
    test =>
      test.status === "failed" ||
      test.status === "timedOut" ||
      test.status === "interrupted" ||
      test.status === "unknown"
  ).length;

  const skipped = tests.filter(
    test => test.status === "skipped"
  ).length;

  return {
    total: tests.length,
    passed,
    failed,
    skipped,
    passPercentage: tests.length
      ? `${((passed / tests.length) * 100).toFixed(2)}%`
      : "0%"
  };
}

async function generateReport() {
  const resultsPath = path.join(
    process.cwd(),
    "test-results",
    "results.json"
  );

  const testCasesFolder = path.join(
    process.cwd(),
    "test-cases"
  );

  if (!fs.existsSync(resultsPath)) {
    throw new Error("Playwright results not found. Run the tests first.");
  }

  const playwrightData = JSON.parse(
    fs.readFileSync(resultsPath, "utf-8")
  ) as PlaywrightReport;

  // Load the selected JSON test-case files.
  const testCaseFiles = isMasterSuite
    ? fs.readdirSync(testCasesFolder)
        .filter(file => file.endsWith(".json"))
        .filter(file =>
          /^[A-Z][A-Z0-9]+-\d+\.json$/.test(file)
        )
    : [`${requestedIssue}.json`];

  if (testCaseFiles.length === 0) {
    throw new Error("No Jira test-case JSON files were found.");
  }

  const testCaseMap = new Map<string, {
    title: string;
    testCases: TestCase[];
  }>();

  for (const file of testCaseFiles) {
    const filePath = path.join(testCasesFolder, file);

    if (!fs.existsSync(filePath)) {
      throw new Error(`Test case file not found: ${filePath}`);
    }

    const data = JSON.parse(
      fs.readFileSync(filePath, "utf-8")
    ) as TestCaseFile;

    const key = path.basename(file, ".json");

    testCaseMap.set(key, {
      title: data.title,
      testCases: data.testCases
    });
  }

  // Collect Playwright results and sort by Jira issue and test ID.
  const executedTests = collectTests(playwrightData.suites);

  executedTests.sort((a, b) => {
    const issueComparison = a.issueKey.localeCompare(b.issueKey);

    if (issueComparison !== 0) {
      return issueComparison;
    }

    const numberA = Number(a.id.match(/\d+/)?.[0] || 0);
    const numberB = Number(b.id.match(/\d+/)?.[0] || 0);

    return numberA - numberB;
  });

  const workbook = new ExcelJS.Workbook();

  workbook.creator = "AI QA Agent";
  workbook.created = new Date();

  // WORKSHEET 1: Overall execution summary.
  const summary = workbook.addWorksheet("Execution Summary");

  const overall = getStatusCounts(executedTests);

  summary.addRow(["AI QA Agent - Test Execution Report"]);
  summary.addRow(["Execution Mode", isMasterSuite ? "MASTER SUITE" : "SINGLE JIRA STORY"]);
  summary.addRow(["Jira Issues", isMasterSuite
    ? [...testCaseMap.keys()].join(", ")
    : requestedIssue
  ]);
  summary.addRow(["Execution Date", new Date()]);
  summary.addRow([]);
  summary.addRow(["Metric", "Result"]);
  summary.addRow(["Total Tests", overall.total]);
  summary.addRow(["Passed", overall.passed]);
  summary.addRow(["Failed", overall.failed]);
  summary.addRow(["Skipped", overall.skipped]);
  summary.addRow(["Pass Percentage", overall.passPercentage]);

  summary.mergeCells("A1:B1");

  summary.getCell("A1").font = {
    bold: true,
    size: 16,
    color: { argb: "FFFFFFFF" }
  };

  summary.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1F4E78" }
  };

  summary.getColumn(1).width = 25;
  summary.getColumn(2).width = 45;
  summary.getCell("B4").numFmt = "dd-mmm-yyyy hh:mm";

  summary.getRow(6).font = { bold: true };

  summary.getRow(6).eachCell(cell => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFD9EAF7" }
    };
  });

  // Add a breakdown for each Jira issue.
  summary.addRow([]);
  summary.addRow(["Jira Issue", "Story Title", "Total", "Passed", "Failed", "Skipped", "Pass Percentage"]);

  for (const [key, data] of testCaseMap) {
    const issueTests = executedTests.filter(
      test => test.issueKey === key
    );

    const counts = getStatusCounts(issueTests);

    summary.addRow([
      key,
      data.title,
      counts.total,
      counts.passed,
      counts.failed,
      counts.skipped,
      counts.passPercentage
    ]);
  }

  const breakdownHeader = 13;

  summary.getRow(breakdownHeader).font = { bold: true };

  summary.getRow(breakdownHeader).eachCell(cell => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFD9EAF7" }
    };
  });

  summary.getColumn(3).width = 15;
  summary.getColumn(4).width = 15;
  summary.getColumn(5).width = 15;
  summary.getColumn(6).width = 15;
  summary.getColumn(7).width = 20;

  // WORKSHEET 2: Detailed execution results.
  const details = workbook.addWorksheet("Test Execution Details");

  details.columns = [
    { header: "Jira Issue", key: "issueKey", width: 16 },
    { header: "Test Case ID", key: "id", width: 16 },
    { header: "Test Case Title", key: "title", width: 42 },
    { header: "Test Type", key: "type", width: 16 },
    { header: "Expected Result", key: "expected", width: 55 },
    { header: "Execution Status", key: "status", width: 20 },
    { header: "Duration (Seconds)", key: "duration", width: 20 },
    { header: "Actual Result", key: "actual", width: 45 },
    { header: "Error Details", key: "error", width: 55 }
  ];

  for (const result of executedTests) {
    const issueData = testCaseMap.get(result.issueKey);

    const testCase = issueData?.testCases.find(
      item => item.id === result.id
    );

    const status =
      result.status === "passed"
        ? "Passed"
        : result.status === "skipped"
          ? "Skipped"
          : "Failed";

    details.addRow({
      issueKey: result.issueKey,
      id: result.id,
      title: result.title,
      type: testCase?.type || "N/A",
      expected: testCase?.expectedResult || "N/A",
      status,
      duration: Number((result.duration / 1000).toFixed(2)),
      actual: status === "Passed"
        ? "Test completed successfully."
        : status === "Skipped"
          ? "Test was skipped."
          : "Test did not complete successfully.",
      error: result.error
    });
  }

  details.getRow(1).font = {
    bold: true,
    color: { argb: "FFFFFFFF" }
  };

  details.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1F4E78" }
  };

  details.autoFilter = {
    from: "A1",
    to: "I1"
  };

  details.views = [{ state: "frozen", ySplit: 1 }];

  for (let row = 2; row <= details.rowCount; row++) {
    const statusCell = details.getCell(row, 6);

    statusCell.font = {
      bold: true,
      color: {
        argb: statusCell.value === "Passed"
          ? "FF008000"
          : statusCell.value === "Failed"
            ? "FFFF0000"
            : "FF808080"
      }
    };

    details.getRow(row).alignment = {
      vertical: "top",
      wrapText: true
    };
  }

  // Save a timestamped report.
  const reportFolder = path.join(process.cwd(), "reports");

  fs.mkdirSync(reportFolder, { recursive: true });

  const now = new Date();

  const timestamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-") + "_" + [
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0")
  ].join("-");

  const reportName = isMasterSuite
    ? "MASTER_Test_Execution_Report"
    : `${requestedIssue}_Test_Execution_Report`;

  const reportPath = path.join(
    reportFolder,
    `${reportName}_${timestamp}.xlsx`
  );

  await workbook.xlsx.writeFile(reportPath);

  console.log("\nExcel report generated successfully!");
  console.log("Report:", reportPath);
  console.log(
    `Total: ${overall.total} | Passed: ${overall.passed} | Failed: ${overall.failed} | Skipped: ${overall.skipped}`
  );
}

generateReport().catch(error => {
  console.error("Excel report generation failed:", error);
  process.exitCode = 1;
});
