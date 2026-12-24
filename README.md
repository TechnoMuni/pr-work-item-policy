# PR Work Item Policy

PR Work Item Policy is a free Azure DevOps Services extension for Azure Repos. It provides a YAML task that checks minimum counts of work items directly linked to a pull request. Task inclusion is opt-in: administrators decide which pipelines use it.

## Requirements

- Azure DevOps Services with Azure Repos and Azure Pipelines.
- Permission to view project work item types in the configuration hub.
- A user-created Variable Group containing the rules configuration.
- A pipeline job identity with read access to the target repository and linked work items.
- Azure Pipelines parallel-job capacity. Pipeline usage is subject to the customer organization's allowance.

The extension doesn't create or manage Variable Groups, pipelines, branch policies, or permissions. There is no hosted service, database, external telemetry, paid feature, or extension-operated infrastructure.

## Administrator setup

1. Install the extension into your Azure DevOps organization.
2. Open **Project settings** > **PR Work Item Policy**.
3. Add work item types and their minimum quantities. A minimum of zero is valid. Select **Generate configuration**, then copy the JSON value shown.
4. In **Pipelines** > **Library**, create a Variable Group named `PR Work Item Policy - Requirements`.
5. Add a non-secret variable named `PR_WORK_ITEM_POLICY_RULES` and paste the generated JSON into its value. The configuration format is:

   ```json
   {"version":1,"rules":[{"referenceName":"<project work item type reference name>","name":"<work item type name>","minimum":1}]}
   ```

   The configuration hub generates the value using work item types available in the current project. Keep this group limited to validation rules; don't add secrets or unrelated variables.

6. In each YAML pipeline where you want validation, link the group and add the task:

   ```yaml
   variables:
     - group: PR Work Item Policy - Requirements

   steps:
     - task: PRWorkItemPolicy@1
       displayName: Validate PR work item requirements
       env:
         PR_WORK_ITEM_POLICY_RULES: $(PR_WORK_ITEM_POLICY_RULES)
         SYSTEM_ACCESSTOKEN: $(System.AccessToken)
   ```

7. Authorize this pipeline to use the Variable Group. Choose whether the group is available to all pipelines or only selected pipelines; the extension doesn't change that choice.
8. For Azure Repos, configure a build validation policy yourself if you want Azure DevOps to queue this pipeline automatically for PRs, or to require it before PR completion. The extension doesn't create or manage that policy. Without a PR-triggered run, the task won't validate the PR.

The task checks `Build.Reason` itself. PR builds are validated; manual, scheduled, CI, and other non-PR runs are skipped successfully before the task reads the Variable Group value. A YAML condition is optional:

```yaml
variables:
  - group: PR Work Item Policy - Requirements

steps:
  - task: PRWorkItemPolicy@1
    displayName: Validate PR work item requirements
    condition: and(succeeded(), eq(variables['Build.Reason'], 'PullRequest'))
    env:
      PR_WORK_ITEM_POLICY_RULES: $(PR_WORK_ITEM_POLICY_RULES)
      SYSTEM_ACCESSTOKEN: $(System.AccessToken)
```

## Task outcomes

- **Skipped** — the pipeline run isn't a PR build. This succeeds and doesn't require configuration.
- **Passed** — all configured minimums are met.
- **Failed** — a requirement is unmet or validation can't complete because the PR/work-item API is inaccessible. The task reports the unmet type and required/found counts when applicable.
- **Configuration Error** — the rules variable is missing, unresolved, or invalid, or required PR task context is unavailable.

An unauthorized or missing Variable Group can also cause Azure Pipelines to stop before the task starts. Link the group to the pipeline and verify its authorization if no task outcome appears.

## Security

- The extension configuration hub needs `vso.work` to list work item types. It doesn't call Variable Group management APIs.
- The pipeline task uses the job's `System.AccessToken`; map it to `SYSTEM_ACCESSTOKEN` as shown. Prefer project-scoped job authorization.
- Grant the pipeline identity the repository **Read** permission and work item read access for the applicable area paths (for example, **View work items in this node**). It doesn't need repository write, work item edit, or policy-management permissions.
- Authorize only intended pipelines to use the rules group where possible. The group contains rules, not secrets. The task doesn't write or modify group values or other pipeline variables.

## Optional stronger enforcement

Task inclusion is not a security boundary: anyone who can change the pipeline YAML used for a PR can remove the task, change its condition, or alter the steps that receive `System.AccessToken`. Keep the job token read-only and scoped to the project; don't grant it repository write or work item edit permissions.

Organizations that need stronger enforcement can keep pipeline YAML or a centrally maintained template under trusted-administrator control, use Azure DevOps required-template checks, and configure required Build Validation separately. These controls remain optional and aren't managed by the extension.

## Troubleshooting

- **Configuration Error: variable missing or unresolved:** confirm the group is linked to this pipeline, the variable is named exactly `PR_WORK_ITEM_POLICY_RULES`, and the generated JSON is its non-secret value.
- **Configuration Error: invalid JSON or unsupported format:** regenerate the value in the project configuration hub and replace the group value. Keep the top-level `version` at `1` and include at least one rule.
- **Task doesn't run on a PR:** confirm the pipeline was queued as an Azure Repos PR build. For automatic Azure Repos PR runs, configure build validation in Azure DevOps.
- **Validation can't read the PR or linked items:** map `System.AccessToken` to `SYSTEM_ACCESSTOKEN` and grant the pipeline build identity read access to the target repository and linked work items. Don't grant write access.

## Development and publishing

```powershell
npm install
npm test
npm run build
npm run package
```

`npm run package` creates the Marketplace `.vsix` using `tfx-cli`. Before publishing, set the `publisher` field in `vss-extension.json` to your Marketplace publisher ID and update the version. The extension is free and licensed under MIT.

Report bugs or request features at the GitHub Issues URL configured in `vss-extension.json`.
