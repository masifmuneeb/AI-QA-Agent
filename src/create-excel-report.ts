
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
  id: string;
  title: string;
  status: string;
  duration: number;
  error: string;
}

interface PlaywrightReport {
  suites: PlaywrightSuite[];
}

const issueKey = process.argv[2] || "KAN-4";

function collectTests(
  suites: PlaywrightSuite[],
  results: ExecutedTest[] = []
): ExecutedTest[] {
  for (const suite of suites) {
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        const attempts = test.results || [];
        const lastAttempt = attempts[attempts.length - 1];

        const testId = spec.title.match(/TC-\d+/)?.[0] || "N/A";

        results.push({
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

async function generateReport() {
  const resultsPath = path.join(
    process.cwd(),
    "test-results",
    "results.json"
  );

  const testCasesPath = path.join(
    process.cwd(),
    "test-cases",
    `${issueKey}.json`
  );

  if (!fs.existsSync(resultsPath)) {
    throw new Error("Playwright results not found. Run the tests first.");
  }

  if (!fs.existsSync(testCasesPath)) {
    throw new Error(`Test case file not found: ${testCasesPath}`);
  }

  const playwrightData = JSON.parse(
    fs.readFileSync(resultsPath, "utf-8")
  ) as PlaywrightReport;

  const testCaseData = JSON.parse(
    fs.readFileSync(testCasesPath, "utf-8")
  ) as TestCaseFile;

  const executedTests = collectTests(playwrightData.suites);

  // Sort report rows by numeric test case ID.
  // This does not change the actual test execution order.
  executedTests.sort((a, b) => {
    const numberA = Number(a.id.match(/\d+/)?.[0] || 0);
    const numberB = Number(b.id.match(/\d+/)?.[0] || 0);

    return numberA - numberB;
  });

  const workbook = new ExcelJS.Workbook();

  workbook.creator = "AI QA Agent";
  workbook.created = new Date();

  // Summary worksheet
  const summary = workbook.addWorksheet("Execution Summary");

  const passed = executedTests.filter(
    test => test.status === "passed"
  ).length;

  const failed = executedTests.filter(
    test =>
      test.status === "failed" ||
      test.status === "timedOut" ||
      test.status === "interrupted"
  ).length;

  const skipped = executedTests.filter(
    test => test.status === "skipped"
  ).length;

  const total = executedTests.length;

  summary.addRow(["AI QA Agent - Test Execution Report"]);
  summary.addRow(["Jira Issue", issueKey]);
  summary.addRow(["Story Title", testCaseData.title]);
  summary.addRow(["Execution Date", new Date()]);
  summary.addRow([]);
  summary.addRow(["Metric", "Result"]);
  summary.addRow(["Total Tests", total]);
  summary.addRow(["Passed", passed]);
  summary.addRow(["Failed", failed]);
  summary.addRow(["Skipped", skipped]);
  summary.addRow([
    "Pass Percentage",
    total ? `${((passed / total) * 100).toFixed(2)}%` : "0%"
  ]);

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
  summary.getColumn(2).width = 35;
  summary.getCell("B4").numFmt = "dd-mmm-yyyy hh:mm";

  summary.getRow(6).font = { bold: true };
  summary.getRow(6).eachCell(cell => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFD9EAF7" }
    };
  });

  // Detailed execution worksheet
  const details = workbook.addWorksheet("Test Execution Details");

  details.columns = [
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
    const testCase = testCaseData.testCases.find(
      item => item.id === result.id
    );

    const status = result.status === "passed"
      ? "Passed"
      : result.status === "skipped"
        ? "Skipped"
        : "Failed";

    details.addRow({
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
    to: "H1"
  };

  details.views = [{ state: "frozen", ySplit: 1 }];

  for (let row = 2; row <= details.rowCount; row++) {
    const statusCell = details.getCell(row, 5);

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

  const reportPath = path.join(
    reportFolder,
    `${issueKey}_Test_Execution_Report_${timestamp}.xlsx`
  );

  await workbook.xlsx.writeFile(reportPath);

  console.log("\nExcel report generated successfully!");
  console.log("Report:", reportPath);
  console.log(`Total: ${total} | Passed: ${passed} | Failed: ${failed}`);
}

generateReport().catch(error => {
  console.error("Excel report generation failed:", error);
  process.exitCode = 1;
});
