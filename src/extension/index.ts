import * as SDK from "azure-devops-extension-sdk";
import {
  RULES_VARIABLE_GROUP_NAME,
  RULES_VARIABLE_NAME,
  serializeGroupedConfiguration,
  validateRules,
  type RequirementGroup,
  type WorkItemRule,
} from "../shared/rules.ts";

interface WorkItemType {
  name: string;
  referenceName: string;
  isDisabled?: boolean;
}

const form = requiredElement<HTMLFormElement>("#requirements-form");
const requiredRows = requiredElement<HTMLDivElement>("#required-rows");
const alternativeRows = requiredElement<HTMLDivElement>("#alternative-rows");
const alternativeEmpty = requiredElement<HTMLParagraphElement>("#alternative-empty");
const expressionPreview = requiredElement<HTMLElement>("#expression-preview");
const renderedPreview = requiredElement<HTMLElement>("#rendered-preview");
const editExpressionButton = requiredElement<HTMLButtonElement>("#edit-expression");
const message = requiredElement<HTMLDivElement>("#message");
const addButton = requiredElement<HTMLButtonElement>("#add-rule");
const addAlternativeButton = requiredElement<HTMLButtonElement>("#add-alternative");
const addAndGroupButton = requiredElement<HTMLButtonElement>("#add-and-group");
const addAlternativeGroupButton = requiredElement<HTMLButtonElement>("#add-alternative-group");
const generateButton = requiredElement<HTMLButtonElement>("#generate-configuration");
const groupNameElement = requiredElement<HTMLElement>("#group-name");
const variableNameElement = requiredElement<HTMLElement>("#variable-name");
const configurationOutput = requiredElement<HTMLTextAreaElement>("#configuration-value");
let types: WorkItemType[] = [];
let collectionUri: string;
let projectName: string;
let accessToken: string;

void initialize();

function applyThemeMode(theme: string): void {
  const normalized = theme?.toLowerCase() ?? "";
  const isDark = normalized.includes("dark") || normalized.includes("contrast");
  if (isDark) {
    document.documentElement.dataset.theme = "dark";
  } else {
    document.documentElement.dataset.theme = "light";
  }
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
}

async function initialize(): Promise<void> {
  try {
    await SDK.init({ applyTheme: true });
    await SDK.ready();
    applyThemeMode(SDK.getPageContext().globalization.theme);
    window.addEventListener("themeApplied", (() => {
      applyThemeMode(SDK.getPageContext().globalization.theme);
    }) as EventListener);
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
    addRow(requiredRows);
    updateExpressionPreview();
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

function addRow(container: HTMLDivElement, rule?: WorkItemRule, operator: "AND" | "OR" = "AND"): void {
  const row = document.createElement("div");
  const select = document.createElement("select");
  const minimum = document.createElement("input");
  const match = document.createElement("select");
  const remove = document.createElement("button");
  row.className = "rule-row";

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

  match.className = "match-control";
  match.setAttribute("aria-label", "Match logic");
  const matchOption = document.createElement("option");
  matchOption.value = operator;
  matchOption.textContent =
    operator === "AND" ? "AND (all in group)" : "OR (any in group)";
  match.append(matchOption);
  match.disabled = true;

  remove.type = "button";
  remove.className = "remove-button";
  remove.setAttribute("aria-label", "Remove requirement");
  const trash = document.createElement("span");
  trash.textContent = "▱";
  const removeText = document.createElement("small");
  removeText.textContent = "Remove";
  remove.append(trash, removeText);
  remove.addEventListener("click", () => {
    row.remove();
    invalidateConfiguration();
    updateExpressionPreview();
  });

  row.append(select, minimum, match, remove);
  container.append(row);
  select.addEventListener("change", updateExpressionPreview);
  minimum.addEventListener("input", updateExpressionPreview);
}

addButton.addEventListener("click", () => {
  addRow(requiredRows);
  invalidateConfiguration();
  updateExpressionPreview();
});

addAlternativeButton.addEventListener("click", () => {
  addRow(alternativeRows, undefined, "OR");
  invalidateConfiguration();
  updateExpressionPreview();
});

addAndGroupButton.addEventListener("click", () => {
  addRow(requiredRows);
  invalidateConfiguration();
  updateExpressionPreview();
});

addAlternativeGroupButton.addEventListener("click", () => {
  addRow(alternativeRows, undefined, "OR");
  invalidateConfiguration();
  updateExpressionPreview();
});

editExpressionButton.addEventListener("click", () => {
  const firstSelect = requiredRows.querySelector<HTMLSelectElement>("select");
  (firstSelect ?? form.querySelector<HTMLSelectElement>("select"))?.focus();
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

form.addEventListener("input", () => {
  invalidateConfiguration();
  updateExpressionPreview();
});
form.addEventListener("change", () => {
  invalidateConfiguration();
  updateExpressionPreview();
});

function readRules(): WorkItemRule[] {
  const candidates = [...requiredRows.querySelectorAll(".rule-row"), ...alternativeRows.querySelectorAll(".rule-row")].map((row) => {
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
  const groups: RequirementGroup[] = [];
  const required: WorkItemRule[] = [];
  for (const row of [...requiredRows.querySelectorAll(".rule-row")]) {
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
    required.push(rule);
  }
  if (required.length > 0) {
    groups.push({ operator: "AND", rules: required });
  }

  const alternatives: WorkItemRule[] = [];
  for (const row of [...alternativeRows.querySelectorAll(".rule-row")]) {
    const select = row.querySelector("select");
    const minimum = row.querySelector("input");
    const selectedType = types.find((type) => type.referenceName === select?.value);
    if (!selectedType || !minimum || minimum.value.trim() === "") {
      throw new Error("Choose an available work item type and enter its minimum.");
    }
    alternatives.push({
      referenceName: selectedType.referenceName,
      name: selectedType.name,
      minimum: Number(minimum.value),
    });
  }
  if (alternatives.length > 0) {
    groups.push({ operator: "OR", rules: alternatives });
  }

  if (groups.length === 0) {
    throw new Error("Add at least one work item type requirement.");
  }
  validateRules(rules);
  return groups;
}

function invalidateConfiguration(): void {
  configurationOutput.value = "";
  configurationOutput.hidden = true;
}

function updateExpressionPreview(): void {
  const required = describeRows(requiredRows);
  const alternatives = describeRows(alternativeRows);
  const parts: string[] = [];
  if (required.length > 0) parts.push(required.join(" AND "));
  if (alternatives.length > 0) parts.push(`(${alternatives.join(" OR ")})`);
  const expression = parts.length > 0 ? parts.join(" AND ") : "Not configured yet";
  expressionPreview.textContent = expression;
  renderedPreview.textContent = parts.length > 0
    ? `Rendered as: ${expression}`
    : "Rendered as: Not configured yet";
  alternativeEmpty.hidden = alternatives.length > 0;
}

function describeRows(container: HTMLDivElement): string[] {
  return [...container.querySelectorAll(".rule-row")].flatMap((row) => {
    const select = row.querySelector("select");
    const minimum = row.querySelector("input");
    const selectedType = types.find((type) => type.referenceName === select?.value);
    const name = selectedType?.name || "Select item";
    const count = minimum?.value.trim() ? minimum.value : "1";
    return [`${count} ${name}`];
  });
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
