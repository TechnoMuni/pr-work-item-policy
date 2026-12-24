import { validatePullRequest } from "./validation.ts";

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Required Azure Pipelines context "${name}" is missing.`);
  }
  return value;
}

async function main(): Promise<void> {
  try {
    const reason = requiredEnvironment("BUILD_REASON");
    const pullRequestId = requiredEnvironment("SYSTEM_PULLREQUEST_PULLREQUESTID");
    const parsedPullRequestId = Number(pullRequestId);
    if (reason !== "PullRequest" || !Number.isSafeInteger(parsedPullRequestId) || parsedPullRequestId <= 0) {
      throw new Error("This task must run in an Azure Repos pull request build validation.");
    }

    const rules = requiredEnvironment("PR_WORK_ITEM_POLICY_RULES");
    const result = await validatePullRequest(rules, {
      collectionUri: requiredEnvironment("SYSTEM_COLLECTIONURI"),
      project: requiredEnvironment("SYSTEM_TEAMPROJECT"),
      repositoryId: requiredEnvironment("BUILD_REPOSITORY_ID"),
      pullRequestId: parsedPullRequestId,
      accessToken: requiredEnvironment("SYSTEM_ACCESSTOKEN"),
    });

    console.log(result.message);
    if (!result.passed) {
      console.error("##vso[task.logissue type=error]Work item requirements are not satisfied.");
      process.exitCode = 1;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected validation error.";
    console.error(`##vso[task.logissue type=error]PR Work Item Policy failed closed: ${message}`);
    process.exitCode = 1;
  }
}

void main();
