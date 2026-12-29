import { describe, expect, it } from "vitest";
import {
  evaluateRequirementGroups,
  evaluateRequirements,
  parseConfiguration,
  parsePolicyConfiguration,
  serializeConfiguration,
  serializeGroupedConfiguration,
  validateRules,
} from "../src/shared/rules.ts";

describe("work item requirements", () => {
  it("allows zero minimums and extra linked work items", () => {
    const rules = validateRules([
      { referenceName: "Example.Bug", name: "Bug", minimum: 0 },
      { referenceName: "Example.Task", name: "Task", minimum: 2 },
    ]);

    expect(
      evaluateRequirements(
        rules,
        new Map([
          ["bug", 5],
          ["task", 3],
        ]),
      ),
    ).toEqual([]);
  });

  it("reports all insufficient and missing types", () => {
    const rules = validateRules([
      { referenceName: "Example.Story", name: "Story", minimum: 2 },
      { referenceName: "Example.Task", name: "Task", minimum: 1 },
    ]);

    expect(evaluateRequirements(rules, new Map([["story", 1]]))).toEqual([
      { typeName: "Story", required: 2, actual: 1 },
      { typeName: "Task", required: 1, actual: 0 },
    ]);
  });

  it("rejects negative, fractional, and duplicate requirements", () => {
    expect(() =>
      validateRules([{ referenceName: "X.Bug", name: "Bug", minimum: -1 }]),
    ).toThrow(/whole-number minimum/);
    expect(() =>
      validateRules([{ referenceName: "X.Bug", name: "Bug", minimum: 1.2 }]),
    ).toThrow(/whole-number minimum/);
    expect(() =>
      validateRules([
        { referenceName: "X.Bug", name: "Bug", minimum: 1 },
        { referenceName: "x.bug", name: "Bug", minimum: 2 },
      ]),
    ).toThrow(/listed more than once/);
  });

  it("rejects malformed or unsupported saved configurations", () => {
    expect(() => parseConfiguration("{")).toThrow(/valid JSON/);
    expect(() => parseConfiguration('{"version":2,"rules":[]}')).toThrow(/unsupported format/);
    expect(() => validateRules([])).toThrow(/at least one/);
  });

  it("serializes validated rules in the Variable Group configuration format", () => {
    const rules = [{ referenceName: "Example.Story", name: "Story", minimum: 0 }];

    expect(serializeConfiguration(rules)).toBe(
      '{"version":1,"rules":[{"referenceName":"Example.Story","name":"Story","minimum":0}]}',
    );
  });

  it("evaluates AND and OR requirement groups", () => {
    const groups = [
      {
        operator: "AND" as const,
        rules: [{ referenceName: "Example.Task", name: "Task", minimum: 1 }],
      },
      {
        operator: "OR" as const,
        rules: [
          { referenceName: "Example.Story", name: "User Story", minimum: 1 },
          { referenceName: "Example.Bug", name: "Bug", minimum: 1 },
        ],
      },
    ];

    expect(evaluateRequirementGroups(groups, new Map([["task", 1], ["bug", 1]]))).toEqual([]);
    expect(evaluateRequirementGroups(groups, new Map([["task", 1], ["bug", 0], ["user story", 0]]))).toEqual([
      { typeName: "User Story", required: 1, actual: 0 },
      { typeName: "Bug", required: 1, actual: 0 },
    ]);
    expect(evaluateRequirementGroups(groups, new Map([["bug", 1]])).map((failure) => failure.typeName))
      .toEqual(["Task"]);
  });

  it("serializes and parses grouped configurations", () => {
    const serialized = serializeGroupedConfiguration([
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
    ]);

    expect(serialized).toContain('"version":2');
    expect(parsePolicyConfiguration(serialized)).toMatchObject({
      version: 2,
      groups: [
        { operator: "AND" },
        { operator: "OR" },
      ],
    });
  });
});
