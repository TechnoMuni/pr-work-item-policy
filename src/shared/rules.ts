export interface WorkItemRule {
  referenceName: string;
  name: string;
  minimum: number;
}

export interface PolicyConfiguration {
  version: 1;
  rules: WorkItemRule[];
}

export type RequirementOperator = "AND" | "OR";

export interface RequirementGroup {
  operator: RequirementOperator;
  rules: WorkItemRule[];
}

export interface GroupedPolicyConfiguration {
  version: 2;
  groups: RequirementGroup[];
}

export type AnyPolicyConfiguration = PolicyConfiguration | GroupedPolicyConfiguration;

export const RULES_VARIABLE_NAME = "PR_WORK_ITEM_POLICY_RULES";
export const RULES_VARIABLE_GROUP_NAME = "PR Work Item Policy - Requirements";

export interface ValidationFailure {
  typeName: string;
  required: number;
  actual: number;
}

export class PolicyConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PolicyConfigurationError";
  }
}

export function validateRules(value: unknown): WorkItemRule[] {
  if (!Array.isArray(value)) {
    throw new Error("Requirements must be a list.");
  }
  if (value.length === 0) {
    throw new Error("Add at least one work item type requirement before saving.");
  }

  const seen = new Set<string>();
  const rules = value.map((candidate: unknown): WorkItemRule => {
    if (typeof candidate !== "object" || candidate === null) {
      throw new Error("Each requirement must be a work item type and minimum.");
    }

    const rule = candidate as Record<string, unknown>;
    if (
      typeof rule.referenceName !== "string" ||
      rule.referenceName.trim() === "" ||
      typeof rule.name !== "string" ||
      rule.name.trim() === "" ||
      typeof rule.minimum !== "number" ||
      !Number.isSafeInteger(rule.minimum) ||
      rule.minimum < 0
    ) {
      throw new Error("Each requirement needs a work item type and a whole-number minimum of zero or more.");
    }

    const key = rule.referenceName.toLocaleLowerCase();
    if (seen.has(key)) {
      throw new Error(`The work item type "${rule.name}" is listed more than once.`);
    }
    seen.add(key);

    return {
      referenceName: rule.referenceName.trim(),
      name: rule.name.trim(),
      minimum: rule.minimum,
    };
  });

  return rules;
}

export function parseConfiguration(serialized: string): WorkItemRule[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new PolicyConfigurationError("The saved requirements are not valid JSON.");
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    (parsed as Record<string, unknown>).version !== 1
  ) {
    throw new PolicyConfigurationError("The saved requirements use an unsupported format.");
  }

  try {
    return validateRules((parsed as Record<string, unknown>).rules);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The saved requirements are invalid.";
    throw new PolicyConfigurationError(message);
  }
}

export function serializeConfiguration(rules: WorkItemRule[]): string {
  return JSON.stringify({
    version: 1,
    rules: validateRules(rules),
  } satisfies PolicyConfiguration);
}

export function serializeGroupedConfiguration(groups: RequirementGroup[]): string {
  if (!Array.isArray(groups) || groups.length === 0) {
    throw new Error("Add at least one requirement group before saving.");
  }

  const normalized = groups.map((group) => {
    if (group.operator !== "AND" && group.operator !== "OR") {
      throw new Error("Each requirement group needs an AND or OR operator.");
    }
    return {
      operator: group.operator,
      rules: validateRules(group.rules),
    };
  });

  return JSON.stringify({
    version: 2,
    groups: normalized,
  } satisfies GroupedPolicyConfiguration);
}

export function parsePolicyConfiguration(serialized: string): AnyPolicyConfiguration {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new PolicyConfigurationError("The saved requirements are not valid JSON.");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new PolicyConfigurationError("The saved requirements use an unsupported format.");
  }

  const candidate = parsed as Record<string, unknown>;
  if (candidate.version === 1) {
    return {
      version: 1,
      rules: parseConfiguration(serialized),
    };
  }

  if (candidate.version === 2) {
    if (!Array.isArray(candidate.groups) || candidate.groups.length === 0) {
      throw new PolicyConfigurationError(
        "The saved requirements use an unsupported format. A v2 configuration must contain at least one requirement group.",
      );
    }

    try {
      const groups = candidate.groups.map((candidateGroup: unknown): RequirementGroup => {
        if (typeof candidateGroup !== "object" || candidateGroup === null) {
          throw new Error("Each requirement group must contain an operator and rules.");
        }
        const group = candidateGroup as Record<string, unknown>;
        if (group.operator !== "AND" && group.operator !== "OR") {
          throw new Error("Each requirement group needs an AND or OR operator.");
        }
        return {
          operator: group.operator,
          rules: validateRules(group.rules),
        };
      });
      return { version: 2, groups };
    } catch (error) {
      const message = error instanceof Error ? error.message : "The saved requirements are invalid.";
      throw new PolicyConfigurationError(message);
    }
  }

  throw new PolicyConfigurationError("The saved requirements use an unsupported format.");
}

export function evaluateRequirements(
  rules: WorkItemRule[],
  actualCounts: ReadonlyMap<string, number>,
): ValidationFailure[] {
  return rules.flatMap((rule) => {
    const actual = actualCounts.get(rule.name.toLocaleLowerCase()) ?? 0;
    return actual < rule.minimum
      ? [{ typeName: rule.name, required: rule.minimum, actual }]
      : [];
  });
}

export function evaluateRequirementGroups(
  groups: RequirementGroup[],
  actualCounts: ReadonlyMap<string, number>,
): ValidationFailure[] {
  return groups.flatMap((group) => {
    const failures = evaluateRequirements(group.rules, actualCounts);
    if (failures.length === 0) {
      return [];
    }
    if (group.operator === "OR") {
      // An OR group passes when any rule passes. If none pass, report all
      // alternatives because that is more actionable than a single guessed failure.
      if (group.rules.every((rule) => {
        const actual = actualCounts.get(rule.name.toLocaleLowerCase()) ?? 0;
        return actual < rule.minimum;
      })) {
        return failures;
      }
      return [];
    }
    return failures;
  });
}
