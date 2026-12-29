import * as SDK from "azure-devops-extension-sdk";
import {
  RULES_VARIABLE_GROUP_NAME,
  RULES_VARIABLE_NAME,
  serializeGroupedConfiguration,
  validateRules,
  type RequirementGroup,
  type RequirementOperator,
  type WorkItemRule,
} from "../shared/rules.ts";

interface WorkItemType {
  name: string;
  referenceName: string;
  isDisabled?: boolean;
}

const form = requiredElement<HTMLFormElement>("#requirements-form");
const rows = requiredElement<HTMLTableSectionElement>("#rule-rows");
const message = requiredElement<HTMLDivElement>("#message");
const addButton = requiredElement<HTMLButtonElement>("#add-rule");
const addAlternativeButton = requiredElement<HTMLButtonElement>("#add-alternative");
const generateButton = requiredElement<HTMLButtonElement>("#generate-configuration");
const groupNameElement = requiredElement<HTMLElement>("#group-name");
const variableNameElement = requiredElement<HTMLElement>("#variable-name");
const configurationOutput = requiredElement<HTMLTextAreaElement>("#configuration-value");
let types: WorkItemType[] = [];
let collectionUri: string;
let projectName: string;
let accessToken: string;

void initialize();

async function initialize(): Promise<void> {
  try {
    await SDK.init({ applyTheme: true });
    await SDK.ready();
    const project = SDK.getWebContext().project;
    if (!project?.id || !project.name) {
      throw new Error("Open this page from an Azure DevOps project to configure requirements.");
    }
    const host = SDK.getHost();
    accessToken = await SDK.getAccessToken();
    collectionUri = host.isHosted
      ? `https://dev.azure.com/${encodeURIComponent(host.name)}/`
      : `${window.location.origin}/`;
    projectName = project.id;
    groupNameElement.textContent = RULES_VARIABLE_GROUP_NAME;
    variableNameElement.textContent = RULES_VARIABLE_NAME;
    types = await loadWorkItemTypes();
    addRow();
  } catch (error) {
    showMessage(errorMessage(error), true);
    generateButton.disabled = true;
    addButton.disabled = true;
  }
}

async function loadWorkItemTypes(): Promise<WorkItemType[]> {
  const url = new URL(
    `${encodeURIComponent(projectName)}/_apis/wit/workitemtypes`,
    collectionUri.endsWith("/") ? collectionUri : `${collectionUri}/`,
  );
  url.searchParams.set("api-version", "7.1");
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`Could not load project work item types (HTTP ${response.status}).`);
  }
  const body = (await response.json()) as { value: WorkItemType[] };
  return body.value.filter((type) => !type.isDisabled);
}

function addRow(rule?: WorkItemRule, group = 0, operator: RequirementOperator = "AND"): void {
  const row = document.createElement("tr");
  const typeCell = document.createElement("td");
  const minimumCell = document.createElement("td");
  const operatorCell = document.createElement("td");
  const removeCell = document.createElement("td");
  const select = document.createElement("select");
  const minimum = document.createElement("input");
  const match = document.createElement("select");
  const remove = document.createElement("button");
  row.dataset.group = String(group);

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
  match.required = true;
  match.setAttribute("aria-label", "Match mode");
  for (const value of ["AND", "OR"] as const) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value === "AND" ? "AND (all in group)" : "OR (any in group)";
    match.append(option);
  }
  match.value = operator;
  match.addEventListener("change", () => {
    row.dataset.operator = match.value;
    for (const sibling of [...rows.querySelectorAll("tr")] as HTMLTableRowElement[]) {
      if (sibling.dataset.group === row.dataset.group) {
        sibling.dataset.operator = match.value;
        const siblingMatch = sibling.querySelector<HTMLSelectElement>('select[aria-label="Match mode"]');
        if (siblingMatch) {
          siblingMatch.value = match.value;
        }
      }
    }
  });
  row.dataset.operator = operator;
  remove.type = "button";
  remove.className = "secondary";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => {
    row.remove();
    invalidateConfiguration();
  });

  typeCell.append(select);
  minimumCell.append(minimum);
  operatorCell.append(match);
  removeCell.append(remove);
  row.append(typeCell, minimumCell, operatorCell, removeCell);
  rows.append(row);
}

addButton.addEventListener("click", () => {
  addRow();
  invalidateConfiguration();
});

addAlternativeButton.addEventListener("click", () => {
  const existingGroups = [...rows.querySelectorAll("tr")]
    .map((row) => Number((row as HTMLTableRowElement).dataset.group ?? 0));
  const nextGroup = existingGroups.length === 0 ? 1 : Math.max(...existingGroups) + 1;
  addRow(undefined, nextGroup, "OR");
  invalidateConfiguration();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const rules = readRules();
    const groups = readGroups(rules);
    configurationOutput.value = serializeGroupedConfiguration(groups);
    configurationOutput.hidden = false;
    configurationOutput.focus();
    configurationOutput.select();
    showMessage(
      `Configuration generated. Copy it into the ${RULES_VARIABLE_NAME} variable in your Variable Group.`,
      false,
    );
  } catch (error) {
    showMessage(errorMessage(error), true);
  }
});

rows.addEventListener("input", invalidateConfiguration);
rows.addEventListener("change", invalidateConfiguration);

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

function readGroups(rules: WorkItemRule[]): RequirementGroup[] {
  const groups = new Map<number, RequirementGroup>();
  for (const row of [...rows.querySelectorAll("tr")] as HTMLTableRowElement[]) {
    const groupNumber = Number(row.dataset.group ?? 0);
    const operator = row.dataset.operator === "OR" ? "OR" : "AND";
    const select = row.querySelector("select");
    const minimum = row.querySelector("input");
    const selectedType = types.find((type) => type.referenceName === select?.value);
    if (!selectedType || !minimum || minimum.value.trim() === "") {
      throw new Error("Choose an available work item type and enter its minimum.");
    }
    const rule = {
      referenceName: selectedType.referenceName,
      name: selectedType.name,
      minimum: Number(minimum.value),
    };
    const group = groups.get(groupNumber);
    if (group) {
      group.rules.push(rule);
    } else {
      groups.set(groupNumber, { operator, rules: [rule] });
    }
  }

  if (groups.size === 0) {
    throw new Error("Add at least one work item type requirement.");
  }
  const ordered = [...groups.entries()]
    .sort(([left], [right]) => left - right)
    .map(([, group]) => group);
  validateRules(rules);
  return ordered;
}

function invalidateConfiguration(): void {
  configurationOutput.value = "";
  configurationOutput.hidden = true;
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
