import { describe, expect, it, vi } from "vitest";
import { validatePullRequest } from "../src/task/validation.ts";
import type { PullRequestContext } from "../src/task/ado.ts";

const context: PullRequestContext = {
  collectionUri: "https://dev.azure.com/example/",
  project: "Project One",
  repositoryId: "repo-id",
  pullRequestId: 17,
  accessToken: "test-token",
};

const rules = JSON.stringify({
  version: 1,
  rules: [
    { referenceName: "Example.Story", name: "User Story", minimum: 1 },
    { referenceName: "Example.Bug", name: "Bug", minimum: 0 },
  ],
});

describe("pull request validation", () => {
  it("supports Task AND (User Story OR Bug)", async () => {
    const groupedRules = JSON.stringify({
      version: 2,
      groups: [
        {
          operator: "AND",
          rules: [{ referenceName: "Example.Task", name: "Task", minimum: 1 }],
        },
        {
          operator: "OR",
          rules: [
            { referenceName: "Example.Story", name: "User Story", minimum: 1 },
            { referenceName: "Example.Bug", name: "Bug", minimum: 1 },
          ],
        },
      ],
    });
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json([{ id: "10" }, { id: "11" }]))
      .mockResolvedValueOnce(Response.json({
        value: [
          { id: 10, fields: { "System.WorkItemType": "Task" } },
          { id: 11, fields: { "System.WorkItemType": "Bug" } },
        ],
      })) as typeof fetch;

    await expect(validatePullRequest(groupedRules, context, request)).resolves.toEqual({
      passed: true,
      message: "Work item requirements satisfied (2 linked work items checked).",
    });
  });

  it("passes when all counts meet their minima", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(
        Response.json({
          count: 2,
          value: [{ id: "10" }, { id: "11" }],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          value: [
            { id: 10, fields: { "System.WorkItemType": "User Story" } },
            { id: 11, fields: { "System.WorkItemType": "Bug" } },
          ],
        }),
      ) as typeof fetch;

    await expect(validatePullRequest(rules, context, request)).resolves.toEqual({
      passed: true,
      message: "Work item requirements satisfied (2 linked work items checked).",
    });
  });

  it("fails when work items are missing or insufficient", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json([{ id: "10" }]))
      .mockResolvedValueOnce(
        Response.json({
          value: [{ id: 10, fields: { "System.WorkItemType": "Bug" } }],
        }),
      ) as typeof fetch;

    await expect(validatePullRequest(rules, context, request)).resolves.toEqual({
      passed: false,
      message: "Work item requirements not met. User Story: required 1, found 0.",
    });
  });

  it("fails closed when linked work items cannot be retrieved", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json([{ id: "99" }]))
      .mockResolvedValueOnce(Response.json({ value: [] })) as typeof fetch;

    await expect(validatePullRequest(rules, context, request)).rejects.toThrow(
      /Could not read linked work item 99/,
    );
  });

  it("fails closed when the PR links endpoint is inaccessible", async () => {
    const request = vi.fn().mockResolvedValueOnce(new Response(null, { status: 403 })) as typeof fetch;
    await expect(validatePullRequest(rules, context, request)).rejects.toThrow(/HTTP 403/);
  });

  it("fails closed when Azure DevOps returns an invalid linked work item ID", async () => {
    const request = vi.fn().mockResolvedValueOnce(Response.json([{ id: "not-an-id" }])) as typeof fetch;
    await expect(validatePullRequest(rules, context, request)).rejects.toThrow(/invalid linked work item ID/);
  });
});
