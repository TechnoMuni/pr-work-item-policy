import {
  PolicyConfigurationError,
  RULES_VARIABLE_GROUP_NAME,
  RULES_VARIABLE_NAME,
} from "../shared/rules.ts";
import { validatePullRequest, type ValidationResult } from "./validation.ts";
import type { PullRequestContext } from "./ado.ts";

export type TaskOutcome =
  | { kind: "skipped" | "passed"; message: string }
  | { kind: "failed" | "configuration-error"; message: string };

type Validator = (
  serializedRules: string,
  context: PullRequestContext,
) => Promise<ValidationResult>;

export async function runTask(
  environment: NodeJS.ProcessEnv = process.env,
  validate: Validator = validatePullRequest,
): Promise<TaskOutcome> {
  if (environment.BUILD_REASON?.trim() !== "PullRequest") {
    return {
      kind: "skipped",
      message: "This is not a pull request build. No requirements were read or checked.",
    };
  }

  const serializedRules = environment[RULES_VARIABLE_NAME]?.trim();
  if (!serializedRules || /^\$\([^)]+\)$/.test(serializedRules)) {
    return {
      kind: "configuration-error",
      message: `Add the non-secret variable ${RULES_VARIABLE_NAME} to the ${RULES_VARIABLE_GROUP_NAME} Variable Group, link the group to this pipeline, and map the variable to the task environment.`,
    };
  }

  let context: PullRequestContext;
  try {
    const pullRequestId = requiredEnvironment(environment, "SYSTEM_PULLREQUEST_PULLREQUESTID");
    const parsedPullRequestId = Number(pullRequestId);
    if (!Number.isSafeInteger(parsedPullRequestId) || parsedPullRequestId <= 0) {
      throw new Error("The pull request ID is invalid.");
    }
    context = {
      collectionUri: requiredEnvironment(environment, "SYSTEM_COLLECTIONURI"),
      project: requiredEnvironment(environment, "SYSTEM_TEAMPROJECT"),
      repositoryId: requiredEnvironment(environment, "BUILD_REPOSITORY_ID"),
      pullRequestId: parsedPullRequestId,
      accessToken: requiredEnvironment(environment, "SYSTEM_ACCESSTOKEN"),
    };
  } catch (error) {
    return {
      kind: "configuration-error",
      message: `The PR build context is incomplete. ${errorMessage(error)} Ensure the task is running in an Azure Repos PR build and map System.AccessToken to SYSTEM_ACCESSTOKEN.`,
    };
  }

  try {
    const result = await validate(serializedRules, context);
    return result.passed
      ? { kind: "passed", message: result.message }
      : { kind: "failed", message: result.message };
  } catch (error) {
    if (error instanceof PolicyConfigurationError) {
      return {
        kind: "configuration-error",
        message: `${error.message} Regenerate the value in the extension configuration page and replace the Variable Group value.`,
      };
    }
    return {
      kind: "failed",
      message: `Validation could not be completed. ${errorMessage(error)} Confirm the pipeline has read access to the linked work items.`,
    };
  }
}

function requiredEnvironment(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name]?.trim();
  if (!value) {
    throw new Error(`Required Azure Pipelines value "${name}" is missing.`);
  }
  return value;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}
