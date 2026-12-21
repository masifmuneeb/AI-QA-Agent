
import "dotenv/config";
import axios from "axios";

const baseUrl = process.env.JIRA_BASE_URL;
const email = process.env.JIRA_EMAIL;
const apiToken = process.env.JIRA_API_TOKEN;

if (!baseUrl || !email || !apiToken) {
  throw new Error("Missing Jira credentials. Check your .env file.");
}

const auth = Buffer.from(`${email}:${apiToken}`).toString("base64");

export interface JiraIssue {
  key: string;
  fields: {
    summary: string;
    description: any;
    status: {
      name: string;
    };
    issuetype: {
      name: string;
    };
  };
}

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

export async function getIssue(issueKey: string): Promise<JiraIssue> {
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

export function getIssueDescription(issue: JiraIssue): string {
  const description = issue.fields.description;

  if (typeof description === "string") {
    return description;
  }

  if (description?.content) {
    return extractText(description.content);
  }

  return "";
}
