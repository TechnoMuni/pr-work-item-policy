export interface PullRequestContext {
  collectionUri: string;
  project: string;
  repositoryId: string;
  pullRequestId: number;
  accessToken: string;
}

export interface LinkedWorkItem {
  id: number;
  typeName: string;
}

interface ResourceReference {
  id: string;
}

interface WorkItem {
  id: number;
  fields?: {
    "System.WorkItemType"?: string;
  };
}

const API_VERSION = "7.1";
const WORK_ITEM_BATCH_SIZE = 200;

export async function fetchLinkedWorkItems(
  context: PullRequestContext,
  request: typeof fetch = fetch,
): Promise<LinkedWorkItem[]> {
  const project = encodeURIComponent(context.project);
  const repository = encodeURIComponent(context.repositoryId);
  const baseUrl = context.collectionUri.endsWith("/")
    ? context.collectionUri
    : `${context.collectionUri}/`;
  const linksUrl = new URL(
    `${project}/_apis/git/repositories/${repository}/pullRequests/${context.pullRequestId}/workitems`,
    baseUrl,
  );
  linksUrl.searchParams.set("api-version", API_VERSION);

  const linksResponse = await getJson<unknown>(request, linksUrl, context.accessToken);
  const linksValue = getCollectionValue(linksResponse);
  if (
    linksValue === undefined ||
    linksValue.some(
      (link) =>
        typeof link !== "object" ||
        link === null ||
        typeof (link as ResourceReference).id !== "string",
    )
  ) {
    throw new Error("Azure DevOps returned an invalid linked work item list.");
  }
  const links = linksValue as ResourceReference[];
  const ids = [...new Set(links.map((link) => Number(link.id)))];
  if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error("Azure DevOps returned an invalid linked work item ID.");
  }
  if (ids.length === 0) {
    return [];
  }

  const workItems: LinkedWorkItem[] = [];
  for (let offset = 0; offset < ids.length; offset += WORK_ITEM_BATCH_SIZE) {
    const batchIds = ids.slice(offset, offset + WORK_ITEM_BATCH_SIZE);
    const batchUrl = new URL(`${project}/_apis/wit/workitemsbatch`, baseUrl);
    batchUrl.searchParams.set("api-version", API_VERSION);
    const batch = await postJson<unknown>(
      request,
      batchUrl,
      context.accessToken,
      {
        ids: batchIds,
        fields: ["System.WorkItemType"],
        errorPolicy: "Omit",
      },
    );
    const workItemsValue = getCollectionValue(batch);
    if (workItemsValue === undefined) {
      throw new Error("Azure DevOps returned an invalid linked work item response.");
    }
    const returned = new Map(
      workItemsValue
        .filter(
          (item): item is WorkItem =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as WorkItem).id === "number",
        )
        .map((item) => [item.id, item]),
    );
    const missingIds = batchIds.filter((id) => !returned.has(id));
    if (missingIds.length > 0) {
      throw new Error(
        `Could not read linked work item${missingIds.length === 1 ? "" : "s"} ${missingIds.join(", ")}. Check that the item exists and the pipeline identity can read it.`,
      );
    }

    for (const id of batchIds) {
      const item = returned.get(id);
      const typeName = item?.fields?.["System.WorkItemType"];
      if (typeof typeName !== "string" || typeName.trim() === "") {
        throw new Error(`Could not determine the type of linked work item ${id}.`);
      }
      workItems.push({ id, typeName });
    }
  }

  return workItems;
}

function getCollectionValue(response: unknown): unknown[] | undefined {
  if (Array.isArray(response)) {
    return response;
  }
  if (
    typeof response === "object" &&
    response !== null &&
    Array.isArray((response as { value?: unknown }).value)
  ) {
    return (response as { value: unknown[] }).value;
  }
  return undefined;
}

async function getJson<T>(request: typeof fetch, url: URL, accessToken: string): Promise<T> {
  const response = await request(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(30_000),
  });
  return readResponse<T>(response);
}

async function postJson<T>(
  request: typeof fetch,
  url: URL,
  accessToken: string,
  body: unknown,
): Promise<T> {
  const response = await request(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  return readResponse<T>(response);
}

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(
      `Azure DevOps request failed with HTTP ${response.status}. Check that the pipeline identity can read the pull request repository and linked work items.`,
    );
  }
  return (await response.json()) as T;
}
