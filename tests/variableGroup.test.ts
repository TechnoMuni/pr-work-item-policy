import { describe, expect, it, vi } from "vitest";
import { saveRules, GROUP_DESCRIPTION, GROUP_NAME, RULES_VARIABLE } from "../src/extension/variableGroup.ts";
import type { AzureContext } from "../src/extension/variableGroup.ts";

const context: AzureContext = {
  collectionUri: "https://dev.azure.com/example/",
  projectId: "project-id",
  projectName: "Project One",
  accessToken: "user-token",
};
const rules = [{ referenceName: "Example.Story", name: "Story", minimum: 1 }];

describe("dedicated Variable Group management", () => {
  it("creates only the extension-owned group with its non-secret rules variable", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ value: [] }))
      .mockResolvedValueOnce(Response.json({ id: 8 }));

    await saveRules(context, rules, request as typeof fetch);
    const createBody = JSON.parse(String(request.mock.calls[1][1]?.body));
    expect(createBody.name).toBe(GROUP_NAME);
    expect(createBody.description).toBe(GROUP_DESCRIPTION);
    expect(Object.keys(createBody.variables)).toEqual([RULES_VARIABLE]);
    expect(createBody.variables[RULES_VARIABLE].isSecret).toBeUndefined();
  });

  it("does not overwrite a same-name group not owned by the extension", async () => {
    const request = vi.fn().mockResolvedValueOnce(
      Response.json({
        value: [{
          id: 8,
          name: GROUP_NAME,
          description: "Customer-owned group",
          type: "Vsts",
          variables: {},
        }],
      }),
    );

    await expect(saveRules(context, rules, request as typeof fetch)).rejects.toThrow(/not marked as managed/);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("updates only the rules variable in the extension-owned group", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({
        value: [{
          id: 8,
          name: GROUP_NAME,
          description: GROUP_DESCRIPTION,
          type: "Vsts",
          variables: {
            [RULES_VARIABLE]: { value: '{"version":1,"rules":[]}' },
          },
          variableGroupProjectReferences: [
            { projectReference: { id: context.projectId } },
          ],
        }],
      }))
      .mockResolvedValueOnce(Response.json({ id: 8 }));

    await saveRules(context, rules, request as typeof fetch);
    expect(String(request.mock.calls[1][0])).toContain("/variablegroups/8?");
    const updateBody = JSON.parse(String(request.mock.calls[1][1]?.body));
    expect(Object.keys(updateBody.variables)).toEqual([RULES_VARIABLE]);
    expect(JSON.parse(updateBody.variables[RULES_VARIABLE].value)).toEqual({
      version: 1,
      rules,
    });
  });

  it("refuses to modify groups containing secrets or unrelated variables", async () => {
    const secretGroup = {
      id: 8,
      name: GROUP_NAME,
      description: GROUP_DESCRIPTION,
      type: "Vsts",
      variables: {
        [RULES_VARIABLE]: { value: "{}", isSecret: true },
      },
    };
    const request = vi.fn().mockResolvedValueOnce(Response.json({ value: [secretGroup] }));
    await expect(saveRules(context, rules, request as typeof fetch)).rejects.toThrow(/marked secret/);
    expect(request).toHaveBeenCalledTimes(1);

    const groupWithOtherVar = {
      ...secretGroup,
      variables: {
        [RULES_VARIABLE]: { value: "{}" },
        CUSTOMER_VARIABLE: { value: "keep me" },
      },
    };
    const secondRequest = vi.fn().mockResolvedValueOnce(Response.json({ value: [groupWithOtherVar] }));
    await expect(saveRules(context, rules, secondRequest as typeof fetch)).rejects.toThrow(/unrelated variables/);
    expect(secondRequest).toHaveBeenCalledTimes(1);
  });
});
