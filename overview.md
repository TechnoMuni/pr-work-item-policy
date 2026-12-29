# PR Work Item Policy

PR Work Item Policy is a free Azure DevOps Services extension that adds an opt-in Azure Pipelines YAML task for validating work items linked to Azure Repos pull requests.

The project configuration hub lets administrators select work item types and minimum quantities. It generates a versioned JSON value for copying; it does not create or update Azure DevOps resources. Administrators must manually create a non-secret Variable Group named `PR Work Item Policy - Requirements`, add `PR_WORK_ITEM_POLICY_RULES`, and paste the generated value.

Administrators must also link the Variable Group to each pipeline that uses the task and add `PRWorkItemPolicy@1` to that pipeline YAML. Map `PR_WORK_ITEM_POLICY_RULES` and `System.AccessToken` into the task environment. The extension does not configure pipelines, permissions, branch policies, or Variable Group authorization.

The task skips manual, scheduled, CI, and other non-PR runs successfully. For Azure Repos PR builds, it checks directly linked work items against every configured minimum and reports unmet counts. The pipeline identity needs read access to the target repository and linked work items.

Missing or invalid configuration, incomplete PR context, or inaccessible Azure DevOps data fails with an error. A minimum of `0` is valid. Administrators control which pipelines include the task and may remove or alter it. Anyone who can edit PR pipeline YAML can also change steps that receive `System.AccessToken`; keep the job token read-only and scoped to the project.

The extension does not provide central enforcement. For stronger governance, organizations can use centrally maintained YAML or templates, required-template checks, and required Build Validation configured separately in Azure DevOps. See the README for setup, YAML, permissions, and troubleshooting details.
