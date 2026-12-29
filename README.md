# PR Work Item Policy

PR Work Item Policy is a free Azure DevOps Services extension for Azure Repos. It provides a YAML task that checks minimum counts of work items directly linked to a pull request. Task inclusion is opt-in: administrators decide which pipelines use it.

## Requirements

- Azure DevOps Services with Azure Repos and Azure Pipelines.
- Permission to view project work item types in the configuration hub.
- A user-created Variable Group containing the rules configuration.
- A pipeline job identity with read access to the target repository and linked work items.
- Azure Pipelines parallel-job capacity. Pipeline usage is subject to the customer organization's allowance.

The extension doesn't create or manage Variable Groups, pipelines, branch policies, or permissions. There is no hosted service, database, external telemetry, paid feature, or extension-operated infrastructure.

## How it works

The project configuration hub only selects work item types and minimum quantities. It generates a versioned JSON value for you to copy. It does not save configuration, create a Variable Group, authorize a pipeline, create a branch policy, or add the task to a pipeline.

At runtime, the task first checks `Build.Reason`. Only Azure Repos pull request builds (`PullRequest`) continue. Non-PR runs are successful skips and do not read the rules configuration.

For PR builds, the task reads the directly linked work items from the pull request, counts each work item type, and fails when any configured minimum is not met. A minimum of `0` is allowed. If the PR context or rules configuration is missing or invalid, or Azure DevOps cannot be read, the task reports an error and fails closed rather than passing by mistake.

## Administrator setup

1. Install the extension into your Azure DevOps organization.
2. Open **Project settings** > **PR Work Item Policy**.
3. Add at least one work item type and its minimum quantity. A minimum of zero is valid and duplicate work item types are rejected. Select **Generate configuration**, then copy the JSON value shown.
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

## Require a Task and User Story on pull requests

The following example requires at least one directly linked **Task** and at least one directly linked **User Story**:

1. Open **Project settings** > **PR Work Item Policy**.
2. Add **Task** with minimum `1`.
3. Add **User Story** with minimum `1`.
4. Select **Generate configuration** and copy the complete JSON.
5. In **Pipelines** > **Library**, create `PR Work Item Policy - Requirements`.
6. Add a non-secret variable named `PR_WORK_ITEM_POLICY_RULES` and paste the generated JSON as its value.

Example output shape:

```json
{
  "version": 1,
  "rules": [
    {
      "referenceName": "<Task reference name>",
      "name": "Task",
      "minimum": 1
    },
    {
      "referenceName": "<User Story reference name>",
      "name": "User Story",
      "minimum": 1
    }
  ]
}
```

Use the reference names generated for the project process. Do not replace them with assumed values.

### Require Task AND (User Story OR Bug)

Use grouped configuration for alternatives. In the project configuration hub:

1. Add **Task** with minimum `1`.
2. Select **Add alternative item**.
3. Add **User Story** with minimum `1`.
4. Add **Bug** with minimum `1`.
5. The first group uses `AND`; the alternative group uses `OR`.
6. Generate the configuration and paste it into `PR_WORK_ITEM_POLICY_RULES`.

The generated v2 format is:

```json
{
  "version": 2,
  "groups": [
    {
      "operator": "AND",
      "rules": [
        {
          "referenceName": "<Task reference name>",
          "name": "Task",
          "minimum": 1
        }
      ]
    },
    {
      "operator": "OR",
      "rules": [
        {
          "referenceName": "<User Story reference name>",
          "name": "User Story",
          "minimum": 1
        },
        {
          "referenceName": "<Bug reference name>",
          "name": "Bug",
          "minimum": 1
        }
      ]
    }
  ]
}
```

Groups are combined with AND between groups. Within an `OR` group, any one listed work item type can satisfy that group. This example passes with one Task and either a User Story or a Bug.

### Add the pipeline task

Create or use a dedicated Azure Pipelines YAML pipeline:

```yaml
trigger: none
pr: none

variables:
  - group: PR Work Item Policy - Requirements

steps:
  - task: PRWorkItemPolicy@1
    displayName: Validate PR work item requirements
    env:
      PR_WORK_ITEM_POLICY_RULES: $(PR_WORK_ITEM_POLICY_RULES)
      SYSTEM_ACCESSTOKEN: $(System.AccessToken)
```

1. Link the `PR Work Item Policy - Requirements` Variable Group to the pipeline.
2. Open the Variable Group and authorize this pipeline for access, or configure selected-pipeline access.
3. Save and run the pipeline once manually if you need to verify its configuration.

The task only validates Azure Repos PR builds. `trigger: none` and `pr: none` are suitable when the pipeline is intended to be started by a Build Validation policy.

### Grant pipeline read access

The pipeline build identity needs read access to the repository and work items:

1. Open **Project settings** > **Repositories** and select the target repository.
2. Open **Security**.
3. Locate the pipeline identity, commonly `Project Collection Build Service (<organization>)` or `Project Name Build Service (<organization>)`.
4. Grant **Read** repository permission.
5. Open the security permissions for the work item area paths containing the linked work items.
6. Grant **View work items in this node** or the equivalent read permission.

Do not grant repository write or work item edit permission. The task must not write PR, repository, work item, branch-policy, or Variable Group state.

### Configure required Build Validation

To start the pipeline for PRs and block PR completion until it passes:

1. Open **Project settings** > **Repositories**.
2. Select the target repository.
3. Open **Policies** and select the protected branch, such as `main`.
4. Under **Build Validation**, select **Add build policy**.
5. Select the pipeline containing `PRWorkItemPolicy@1`.
6. Set **Trigger** to **Automatic**.
7. Set **Policy requirement** to **Required**.
8. Configure build expiration as needed. The default selection `Automatically when new changes are pushed` is a common choice.
9. Save the policy.

Repeat this step for every repository and protected branch that requires the rule. Azure DevOps must queue the pipeline for PR changes and show its status on the PR.

Task inclusion is only effective if a build-validation policy starts and requires the pipeline. The task cannot add or update this policy itself.

### Verify the rule

Test both failure and success:

1. Create a PR with no directly linked work items and push or queue a new validation build.
2. Confirm the build policy fails because no Task or User Story is linked.
3. Link at least one **Task** and at least one **User Story** directly to the PR.
4. Push a new change or queue another build.
5. Confirm the task passes and Azure DevOps clears the required policy status.

This extension checks directly linked work items. It does not count work items referenced in comments or indirect hierarchy relationships.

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

- **The project configuration hub is not visible:** install or update the extension, refresh Azure DevOps, open **Project settings** (not **Organization settings**), and look for **PR Work Item Policy**. If the extension was published before the latest package, publish and install a newer extension version. Private-extension names and visibility also depend on project and organization permissions.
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

## Privacy

See [PRIVACY.md](PRIVACY.md) for the extension's privacy policy. The extension does not operate a hosted service, collect telemetry, store customer data, or sell personal information.
