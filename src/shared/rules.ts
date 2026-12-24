export interface WorkItemRule {
  referenceName: string;
  name: string;
  minimum: number;
}

export interface PolicyConfiguration {
  version: 1;
  rules: WorkItemRule[];
}

export interface ValidationFailure {
  typeName: string;
  required: number;
  actual: number;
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
    throw new Error("The saved requirements are not valid JSON.");
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    (parsed as Record<string, unknown>).version !== 1
  ) {
    throw new Error("The saved requirements use an unsupported format.");
  }

  return validateRules((parsed as Record<string, unknown>).rules);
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
