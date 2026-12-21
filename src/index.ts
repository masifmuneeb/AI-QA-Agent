
import fs from "node:fs";
import path from "node:path";
import { getIssue, getIssueDescription } from "./jira";

const agentName = "AI QA Agent";
const projectName = "AI Testing Project - Suncoast";

interface TestCase {
  id: string;
  title: string;
  type: string;
  steps: string[];
  expectedResult: string;
}

interface TestCaseFile {
  issueKey: string;
  title: string;
  testCases: TestCase[];
}

function loadTestCases(issueKey: string): TestCaseFile {
  const filePath = path.join(
    process.cwd(),
    "test-cases",
    `${issueKey}.json`
  );

  if (!fs.existsSync(filePath)) {
    throw new Error(`Test case file not found: ${filePath}`);
  }

  const fileContent = fs.readFileSync(filePath, "utf-8");

  return JSON.parse(fileContent) as TestCaseFile;
}

async function main() {
  console.log("\n==================================");
  console.log(`Welcome to ${agentName}`);
  console.log(`Connected Jira Project: ${projectName}`);
  console.log("==================================\n");

  try {
    const issueKey = process.argv[2] || "KAN-4";

    console.log(`Fetching Jira issue: ${issueKey}`);

    const issue = await getIssue(issueKey);

    console.log("\nJira Story Retrieved!");
    console.log("Issue Key:", issue.key);
    console.log("Summary:", issue.fields.summary);
    console.log("Status:", issue.fields.status?.name);

    console.log("\nJira Description:");
    console.log(getIssueDescription(issue));

    console.log("\nLoading associated test cases...");

    const testData = loadTestCases(issueKey);

    if (testData.issueKey !== issue.key) {
      throw new Error("Jira issue key does not match test case file.");
    }

    console.log("Total Test Cases:", testData.testCases.length);

    for (const testCase of testData.testCases) {
      console.log("\n----------------------------------");
      console.log(`${testCase.id}: ${testCase.title}`);
      console.log("Type:", testCase.type);
      console.log("Expected:", testCase.expectedResult);
    }

    console.log("\nAgent workflow completed successfully!");

  } catch (error) {
  console.error("\nAgent Error:", error);
  process.exitCode = 1;
}
}

main();
