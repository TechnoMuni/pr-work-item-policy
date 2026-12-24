# PR Work Item Policy

Require more than one linked work item type before completing an Azure Repos pull request.

Project administrators configure minimum counts using the work item types available in their project. PR Work Item Policy checks items directly linked to the pull request and reports each unmet requirement as `required N, found M`.

## Enforcement

The extension includes an Azure Pipelines task. Add it to a pipeline and configure that pipeline as a required Azure Repos build validation branch policy. Azure DevOps—not the browser extension—then blocks completion until the latest validation passes.

The task fails closed if Azure Repos PR context is missing or if any linked work item cannot be retrieved or classified.

## Setup

1. Install the extension and configure requirements in **Project settings**.
2. Link the generated `PR Work Item Policy - Requirements` Variable Group to a validation pipeline and add the extension task.
3. Keep the pipeline definition editable only by trusted administrators. For YAML, use a centrally protected `extends` template enforced as required; otherwise a PR author could remove the task from PR-controlled YAML.
4. Authorize only that pipeline to use the group and grant its project-scoped build identity the required read access.
5. Set the protected pipeline as a required build validation on protected branches.

Customers provide Azure DevOps permissions and pipeline capacity. The extension has no external hosting or paid service requirement. See the repository README for detailed installation and security instructions.
