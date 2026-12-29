import {
  evaluateRequirementGroups,
  evaluateRequirements,
  parsePolicyConfiguration,
} from "../shared/rules.ts";
import { fetchLinkedWorkItems, type PullRequestContext } from "./ado.ts";

export interface ValidationResult {
  passed: boolean;
  message: string;
}

export async function validatePullRequest(
  serializedRules: string,
  context: PullRequestContext,
  request: typeof fetch = fetch,
): Promise<ValidationResult> {
  const policy = parsePolicyConfiguration(serializedRules);
  const workItems = await fetchLinkedWorkItems(context, request);
  const counts = new Map<string, number>();

  for (const workItem of workItems) {
    const key = workItem.typeName.toLocaleLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const failures = policy.version === 1
    ? evaluateRequirements(policy.rules, counts)
    : evaluateRequirementGroups(policy.groups, counts);
  if (failures.length > 0) {
    const details = failures
      .map((failure) => `${failure.typeName}: required ${failure.required}, found ${failure.actual}`)
      .join("; ");
    return { passed: false, message: `Work item requirements not met. ${details}.` };
  }

  return {
    passed: true,
    message: `Work item requirements satisfied (${workItems.length} linked work item${workItems.length === 1 ? "" : "s"} checked).`,
  };
}
