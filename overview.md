# PR Work Item Policy

PR Work Item Policy is a free Azure DevOps Services extension that adds an opt-in Azure Pipelines YAML task to validate work items linked to Azure Repos pull requests.

Use the project configuration hub to select work item types and minimum quantities. It generates a JSON configuration value for an administrator-created, non-secret Variable Group named `PR Work Item Policy - Requirements`, using the variable `PR_WORK_ITEM_POLICY_RULES`.

Add `PRWorkItemPolicy@1` to the YAML pipelines where validation should run, link the Variable Group, and map `PR_WORK_ITEM_POLICY_RULES` and `System.AccessToken` into the task environment. The task validates Azure Repos PR builds and skips non-PR runs successfully.

The task checks directly linked work items against every configured minimum and reports unmet counts. Missing or invalid PR configuration fails with a configuration error. The pipeline identity needs read access to the target repository and linked work items.

Administrators control which pipelines use the task and may remove it or change its execution condition. Anyone who can edit PR pipeline YAML can also change steps that receive `System.AccessToken`; keep the job token read-only and scoped to the project. The extension doesn't manage Variable Groups, pipelines, permissions, or branch policies. Organizations can optionally use centrally maintained YAML templates, required-template checks, and required Build Validation for stronger governance. See the README for setup, YAML, permissions, and troubleshooting details.
