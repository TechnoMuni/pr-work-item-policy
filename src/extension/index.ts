import * as SDK from "azure-devops-extension-sdk";
import {
  validateRules,
  type WorkItemRule,
} from "../shared/rules.ts";
import {
  GROUP_NAME,
  loadRules,
  saveRules,
  type AzureContext,
} from "./variableGroup.ts";

interface WorkItemType {
  name: string;
  referenceName: string;
  isDisabled?: boolean;
}

const form = requiredElement<HTMLFormElement>("#requirements-form");
const rows = requiredElement<HTMLTableSectionElement>("#rule-rows");
const message = requiredElement<HTMLDivElement>("#message");
const addButton = requiredElement<HTMLButtonElement>("#add-rule");
const saveButton = requiredElement<HTMLButtonElement>("#save-rules");
const groupNameElement = requiredElement<HTMLElement>("#group-name");
let types: WorkItemType[] = [];
let context: AzureContext;

void initialize();

async function initialize(): Promise<void> {
  try {
    await SDK.init({ applyTheme: true });
    await SDK.ready();
    const project = SDK.getWebContext().project;
    if (!project?.id || !project.name) {
      throw new Error("Open this page from an Azure DevOps project to configure requirements.");
    }
    const accessToken = await SDK.getAccessToken();
    context = {
      collectionUri: `${window.location.origin}/${encodeURIComponent(SDK.getHost().name)}/`,
      projectId: project.id,
      projectName: project.name,
      accessToken,
    };
    groupNameElement.textContent = GROUP_NAME;
    types = await loadWorkItemTypes();
    const saved = await loadRules(context);
    const rules = saved ?? [];
    for (const rule of rules) {
      addRow(rule);
    }
    if (rules.length === 0) {
      addRow();
    }
  } catch (error) {
    showMessage(errorMessage(error), true);
    saveButton.disabled = true;
    addButton.disabled = true;
  }
}

async function loadWorkItemTypes(): Promise<WorkItemType[]> {
  const url = new URL(
    `${encodeURIComponent(context.projectName)}/_apis/wit/workitemtypes`,
    context.collectionUri.endsWith("/") ? context.collectionUri : `${context.collectionUri}/`,
  );
  url.searchParams.set("api-version", "7.1");
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${context.accessToken}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`Could not load project work item types (HTTP ${response.status}).`);
  }
  const body = (await response.json()) as { value: WorkItemType[] };
  return body.value.filter((type) => !type.isDisabled);
}

function addRow(rule?: WorkItemRule): void {
  const row = document.createElement("tr");
  const typeCell = document.createElement("td");
  const minimumCell = document.createElement("td");
  const removeCell = document.createElement("td");
  const select = document.createElement("select");
  const minimum = document.createElement("input");
  const remove = document.createElement("button");

  select.required = true;
  select.setAttribute("aria-label", "Work item type");
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Select a work item type";
  select.append(placeholder);

  for (const type of types) {
    const option = document.createElement("option");
    option.value = type.referenceName;
    option.textContent = type.name;
    select.append(option);
  }

  if (rule && !types.some((type) => type.referenceName === rule.referenceName)) {
    const unavailable = document.createElement("option");
    unavailable.value = rule.referenceName;
    unavailable.textContent = `${rule.name} (unavailable in this project)`;
    select.append(unavailable);
  }
  if (rule) {
    select.value = rule.referenceName;
  }

  minimum.type = "number";
  minimum.min = "0";
  minimum.step = "1";
  minimum.required = true;
  minimum.value = String(rule?.minimum ?? 1);
  minimum.setAttribute("aria-label", "Minimum required");
  remove.type = "button";
  remove.className = "secondary";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => row.remove());

  typeCell.append(select);
  minimumCell.append(minimum);
  removeCell.append(remove);
  row.append(typeCell, minimumCell, removeCell);
  rows.append(row);
}

addButton.addEventListener("click", () => addRow());

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  saveButton.disabled = true;
  try {
    const rules = readRules();
    await saveRules(context, rules);
    showMessage("Requirements saved. Ensure your validation pipeline has access to the group.", false);
  } catch (error) {
    showMessage(errorMessage(error), true);
  } finally {
    saveButton.disabled = false;
  }
});

function readRules(): WorkItemRule[] {
  const candidates = [...rows.querySelectorAll("tr")].map((row) => {
    const select = row.querySelector("select");
    const minimum = row.querySelector("input");
    const selectedType = types.find((type) => type.referenceName === select?.value);
    if (!selectedType || !minimum || minimum.value.trim() === "") {
      throw new Error("Choose an available work item type and enter its minimum.");
    }
    return {
      referenceName: selectedType.referenceName,
      name: selectedType.name,
      minimum: Number(minimum.value),
    };
  });
  return validateRules(candidates);
}

function showMessage(text: string, isError: boolean): void {
  message.textContent = text;
  message.className = isError ? "message error" : "message success";
  message.hidden = false;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`The configuration page is missing ${selector}.`);
  }
  return element;
}
