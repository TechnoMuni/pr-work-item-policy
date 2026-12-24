import type { PolicyConfiguration, WorkItemRule } from "../shared/rules.ts";

export const GROUP_NAME = "PR Work Item Policy - Requirements";
export const GROUP_DESCRIPTION = "Managed by the PR Work Item Policy Azure DevOps extension.";
export const RULES_VARIABLE = "PR_WORK_ITEM_POLICY_RULES";
export const API_VERSION = "7.1-preview.2";

interface Variable {
  value?: string | null;
  isSecret?: boolean;
}

interface VariableGroup {
  id: number;
  name: string;
  description?: string;
  type: string;
  isShared?: boolean;
  variables: Record<string, Variable>;
  variableGroupProjectReferences?: Array<{ projectReference?: { id?: string } }>;
  providerData?: unknown;
}

interface VariableGroupList {
  value: VariableGroup[];
}

export interface AzureContext {
  collectionUri: string;
  projectId: string;
  projectName: string;
  accessToken: string;
}

export async function loadRules(
  context: AzureContext,
  request: typeof fetch = fetch,
): Promise<WorkItemRule[] | undefined> {
  const group = await findGroup(context, request);
  if (!group) {
    return undefined;
  }
  assertOwnedGroup(group, context);
  const value = group.variables[RULES_VARIABLE]?.value;
  if (typeof value !== "string") {
    throw new Error("The extension's requirements variable is missing or unreadable.");
  }

  const configuration = JSON.parse(value) as PolicyConfiguration;
  if (configuration.version !== 1 || !Array.isArray(configuration.rules)) {
    throw new Error("The saved requirements have an unsupported format.");
  }
  return configuration.rules;
}

export async function saveRules(
  context: AzureContext,
  rules: WorkItemRule[],
  request: typeof fetch = fetch,
): Promise<void> {
  const group = await findGroup(context, request);
  if (group) {
    assertOwnedGroup(group, context);
    await sendGroup(
      context,
      request,
      "PUT",
      `${group.id}`,
      {
        ...group,
        variables: {
          [RULES_VARIABLE]: {
            value: JSON.stringify({ version: 1, rules } satisfies PolicyConfiguration),
          },
        },
      },
    );
    return;
  }

  await sendGroup(context, request, "POST", "", {
    name: GROUP_NAME,
    description: GROUP_DESCRIPTION,
    type: "Vsts",
    variables: {
      [RULES_VARIABLE]: {
        value: JSON.stringify({ version: 1, rules } satisfies PolicyConfiguration),
      },
    },
    variableGroupProjectReferences: [
      {
        name: GROUP_NAME,
        description: GROUP_DESCRIPTION,
        projectReference: {
          id: context.projectId,
          name: context.projectName,
        },
      },
    ],
  });
}

async function findGroup(
  context: AzureContext,
  request: typeof fetch,
): Promise<VariableGroup | undefined> {
  const url = new URL(
    `${encodeURIComponent(context.projectName)}/_apis/distributedtask/variablegroups`,
    withTrailingSlash(context.collectionUri),
  );
  url.searchParams.set("groupName", GROUP_NAME);
  url.searchParams.set("api-version", API_VERSION);
  const response = await request(url, { headers: headers(context.accessToken) });
  const body = await readJson<VariableGroupList>(response);
  const matchingGroups = body.value.filter((candidate) => candidate.name === GROUP_NAME);
  if (matchingGroups.length > 1) {
    throw new Error(`More than one variable group is named "${GROUP_NAME}". No group was changed.`);
  }
  return matchingGroups[0];
}

function assertOwnedGroup(group: VariableGroup, context: AzureContext): void {
  if (group.description !== GROUP_DESCRIPTION) {
    throw new Error(
      `A variable group named "${GROUP_NAME}" already exists but is not marked as managed by this extension. Rename it before saving.`,
    );
  }

  const projectIds = group.variableGroupProjectReferences
    ?.map((reference) => reference.projectReference?.id)
    .filter((id): id is string => typeof id === "string");
  if (
    group.isShared === true ||
    (projectIds && (projectIds.length !== 1 || projectIds[0] !== context.projectId))
  ) {
    throw new Error(
      "The extension-managed group is shared or belongs to another project. No group was changed.",
    );
  }

  const keys = Object.keys(group.variables ?? {});
  const unexpected = keys.filter((key) => key !== RULES_VARIABLE);
  if (unexpected.length > 0) {
    throw new Error(
      `The extension-managed group contains unrelated variables (${unexpected.join(", ")}). Move them elsewhere before saving; nothing was changed.`,
    );
  }

  const rulesVariable = group.variables?.[RULES_VARIABLE];
  if (rulesVariable?.isSecret) {
    throw new Error(
      "The requirements variable is marked secret. Remove the secret flag before saving; no credentials are needed.",
    );
  }
}

async function sendGroup(
  context: AzureContext,
  request: typeof fetch,
  method: "POST" | "PUT",
  id: string,
  body: unknown,
): Promise<void> {
  const suffix = id ? `/${id}` : "";
  const url = new URL(
    `${encodeURIComponent(context.projectName)}/_apis/distributedtask/variablegroups${suffix}`,
    withTrailingSlash(context.collectionUri),
  );
  url.searchParams.set("api-version", API_VERSION);
  const response = await request(url, {
    method,
    headers: {
      ...headers(context.accessToken),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  await readJson<unknown>(response);
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(`Azure DevOps Variable Groups request failed with HTTP ${response.status}.`);
  }
  return (await response.json()) as T;
}

function headers(accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };
}

function withTrailingSlash(uri: string): string {
  return uri.endsWith("/") ? uri : `${uri}/`;
}
