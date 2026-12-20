
import "dotenv/config";
import axios from "axios";

const baseUrl = process.env.JIRA_BASE_URL;
const email = process.env.JIRA_EMAIL;
const apiToken = process.env.JIRA_API_TOKEN;

// Check that Jira credentials are available
if (!baseUrl || !email || !apiToken) {
  throw new Error("Missing Jira credentials. Please check your .env file.");
}

// Prepare Jira authentication
const auth = Buffer.from(`${email}:${apiToken}`).toString("base64");

function extractText(content: any[]): string {
  let result = "";

  for (const item of content) {
    if (item.text) {
      result += item.text;
    }

    if (item.content) {
      result += extractText(item.content);
    }

    if (item.type === "paragraph" || item.type === "heading") {
      result += "\n";
    }
  }

  return result;
}

// Get an issue from Jira
async function getIssue(issueKey: string) {
  const response = await axios.get(
    `${baseUrl}/rest/api/3/issue/${issueKey}`,
    {
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/json",
      },
      params: {
        fields: "summary,description,status,issuetype",
      },
    }
  );

  return response.data;
}

// Run the Jira connection
async function main() {
  const issueKey = process.argv[2] || "KAN-4";

  try {
    const issue = await getIssue(issueKey);

    console.log("\nJira issue retrieved successfully!");
    console.log("Issue Key:", issue.key);
    console.log("Summary:", issue.fields.summary);
    console.log("Issue Type:", issue.fields.issuetype?.name);
    console.log("Status:", issue.fields.status?.name);
    const description = issue.fields.description;

console.log("\n--- Jira Description ---");

if (description?.content) {
  console.log(extractText(description.content));
} else {
  console.log("No description available.");
}
  } catch (error) {
    if (axios.isAxiosError(error)) {
      console.error(
        "Jira request failed:",
        error.response?.status,
        error.response?.data || error.message
      );
    } else {
      console.error(error);
    }
  }
}

main();
