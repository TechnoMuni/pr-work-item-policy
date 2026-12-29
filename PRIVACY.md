# Privacy Policy

**Effective date:** December 29, 2026

PR Work Item Policy ("the extension") is an Azure DevOps extension that provides a project configuration hub and an opt-in Azure Pipelines YAML task. This policy describes what information the extension processes and how that information is handled.

## Information processed

The project configuration hub obtains an Azure DevOps access token from the Azure DevOps extension SDK and uses it to list work item types in the current project. It processes work item type names and reference names, the selected minimum counts, and the generated JSON configuration.

When a pipeline run is an Azure Repos pull request build, the task uses build context supplied by Azure Pipelines and an explicitly mapped `System.AccessToken`. It uses that information to read directly linked work item IDs and their work item types from the Azure DevOps APIs.

The extension also processes the `PR_WORK_ITEM_POLICY_RULES` configuration value when an administrator provides it through an Azure Pipelines Variable Group.

## Information storage

The extension does not operate a hosted service or database. It does not collect analytics or telemetry. It does not intentionally store pull request details, work item details, access tokens, or generated rules in extension-owned storage.

The project configuration hub does not save the generated rules or create Azure DevOps resources. Administrators choose where to copy the generated JSON and are responsible for the access and retention settings of any Variable Group or pipeline configuration they create.

Azure DevOps and Azure Pipelines process and retain project, pipeline, log, permission, and security information according to Microsoft and the customer's organization settings.

## How information is used

Information is used only to:

- list work item types in the project configuration hub;
- generate the rule configuration requested by an administrator;
- determine whether directly linked work item types meet configured minimums; and
- report task success, skipped status, configuration errors, or validation failures in the pipeline log.

The extension does not use customer data for advertising, profiling, or resale.

## External services

The extension sends requests only to the Azure DevOps organization URLs and Azure DevOps REST APIs needed to obtain work item types and validate pull request work items. The configuration hub loads the Azure DevOps Extension SDK supplied by Azure DevOps. The task does not send data to extension-operated or unrelated third-party services.

## Permissions and access

The extension manifest requests the `vso.work` scope for the project configuration hub. Administrators must separately grant pipeline identities read access to the repository and linked work items and map `System.AccessToken` to `SYSTEM_ACCESSTOKEN` for the task.

The extension does not write pull requests, repositories, work items, branch policies, pipelines, or Variable Groups. It does not require write or edit permissions for those resources.

Organizations can minimize access by using project-scoped job authorization and authorizing only intended pipelines to use the rules Variable Group.

## Retention and deletion

The extension has no customer data retention service. Azure DevOps and Azure Pipelines retain information under the customer's organization policies and Microsoft retention controls. Administrators can remove the rules Variable Group, remove task use from pipelines, and uninstall the extension to stop extension processing.

## Security

Access tokens are provided as in-memory runtime values and must not be added to configuration or committed to source control. Pipeline logs should not contain access tokens. Administrators should grant the pipeline identity only the read access needed for validation and keep pipeline YAML, templates, and required-policy controls appropriately governed.

## Changes

We may update this policy as the extension or applicable requirements change. The effective date at the top will identify the latest revision. Significant changes will be reflected in the repository and the latest Marketplace package.

## Contact

For privacy questions or requests, open an issue in the project repository:

https://github.com/TechnoMuni/pr-work-item-policy/issues
