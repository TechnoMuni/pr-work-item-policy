import { describe, expect, it, vi } from "vitest";
import { runTask } from "../src/task/run.ts";
import type { PullRequestContext } from "../src/task/ado.ts";
import type { ValidationResult } from "../src/task/validation.ts";

const rules = JSON.stringify({
  version: 1,
  rules: [{ referenceName: "Example.Story", name: "Story", minimum: 1 }],
});

const pullRequestEnvironment: NodeJS.ProcessEnv = {
  BUILD_REASON: "PullRequest",
  SYSTEM_PULLREQUEST_PULLREQUESTID: "17",
  SYSTEM_COLLECTIONURI: "https://dev.azure.com/example/",
  SYSTEM_TEAMPROJECT: "Project One",
  BUILD_REPOSITORY_ID: "repo-id",
  SYSTEM_ACCESSTOKEN: "test-token",
  PR_WORK_ITEM_POLICY_RULES: rules,
};

const expectedContext: PullRequestContext = {
  collectionUri: "https://dev.azure.com/example/",
  project: "Project One",
  repositoryId: "repo-id",
  pullRequestId: 17,
  accessToken: "test-token",
};

describe("task execution", () => {
  it("validates PR builds and reports passed requirements", async () => {
    const validate = vi.fn<(
      serializedRules: string,
      context: PullRequestContext,
    ) => Promise<ValidationResult>>().mockResolvedValue({
      passed: true,
      message: "Work item requirements satisfied.",
    });

    await expect(runTask(pullRequestEnvironment, validate)).resolves.toEqual({
      kind: "passed",
      message: "Work item requirements satisfied.",
    });
    expect(validate).toHaveBeenCalledWith(rules, expectedContext);
  });

  it.each(["Manual", "Schedule", "IndividualCI", "BuildCompletion"])(
    "skips %s builds without reading configuration",
    async (reason) => {
      const validate = vi.fn();
      await expect(runTask({ BUILD_REASON: reason }, validate)).resolves.toMatchObject({
        kind: "skipped",
      });
      expect(validate).not.toHaveBeenCalled();
    },
  );

  it("reports unmet requirements as a failed validation", async () => {
    const validate = vi.fn().mockResolvedValue({
      passed: false,
      message: "Work item requirements not met. Story: required 1, found 0.",
    });

    await expect(runTask(pullRequestEnvironment, validate)).resolves.toEqual({
      kind: "failed",
      message: "Work item requirements not met. Story: required 1, found 0.",
    });
  });

  it("reports incomplete PR context as a configuration error", async () => {
    const validate = vi.fn();
    const { SYSTEM_ACCESSTOKEN: _ignored, ...withoutToken } = pullRequestEnvironment;

    await expect(runTask(withoutToken, validate)).resolves.toMatchObject({
      kind: "configuration-error",
      message: expect.stringContaining("SYSTEM_ACCESSTOKEN"),
    });
    expect(validate).not.toHaveBeenCalled();
  });

  it("reports a missing or inaccessible Variable Group value as a configuration error", async () => {
    const validate = vi.fn();
    const { PR_WORK_ITEM_POLICY_RULES: _ignored, ...withoutRules } = pullRequestEnvironment;

    await expect(runTask(withoutRules, validate)).resolves.toMatchObject({
      kind: "configuration-error",
      message: expect.stringContaining("PR_WORK_ITEM_POLICY_RULES"),
    });
    expect(validate).not.toHaveBeenCalled();
  });

  it("reports unresolved and invalid configuration as configuration errors", async () => {
    const unresolved = {
      ...pullRequestEnvironment,
      PR_WORK_ITEM_POLICY_RULES: "$(PR_WORK_ITEM_POLICY_RULES)",
    };
    await expect(runTask(unresolved)).resolves.toMatchObject({
      kind: "configuration-error",
      message: expect.stringContaining("Variable Group"),
    });

    const invalid = {
      ...pullRequestEnvironment,
      PR_WORK_ITEM_POLICY_RULES: '{"version":2,"rules":[]}',
    };
    await expect(runTask(invalid)).resolves.toMatchObject({
      kind: "configuration-error",
      message: expect.stringContaining("unsupported format"),
    });
  });

  it("fails PR validation with an actionable message when the API is inaccessible", async () => {
    const validate = vi.fn().mockRejectedValue(
      new Error("Azure DevOps request failed with HTTP 403."),
    );

    await expect(runTask(pullRequestEnvironment, validate)).resolves.toMatchObject({
      kind: "failed",
      message: expect.stringContaining("read access"),
    });
  });
});
