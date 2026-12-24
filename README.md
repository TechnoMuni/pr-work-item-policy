# PR Work Item Policy

PR Work Item Policy is a free Azure DevOps Services extension for Azure Repos. It lets project administrators set minimum directly linked work item counts by project work item type and enforces the rules with Azure Pipelines build validation.

## Requirements

- Azure DevOps Services with Azure Repos and Azure Pipelines.
- Permission to manage a project Variable Group to configure requirements.
- A pipeline build identity with permission to read the dedicated requirements group and read linked work items.
- A required build validation branch policy on each protected target branch.
- Azure Pipelines parallel-job capacity. Pipeline usage is subject to the customer organization's allowance.
- Work item read access for the pipeline's build identity. The extension's setup hub also requires `vso.work` and `vso.variablegroups_manage` extension scopes.

There is no hosted service, database, external telemetry, paid feature, or extension-operated infrastructure.

## Install and configure

1. Install the extension into your Azure DevOps organization.
2. Open **Project settings** > **PR Work Item Policy**.
3. Add one or more work item types, set a minimum (zero is allowed), and save.
4. The extension creates or updates only its dedicated `PR Work Item Policy - Requirements` Variable Group and its `PR_WORK_ITEM_POLICY_RULES` variable. The group must not contain secrets or other variables.
5. Add the custom **PR Work Item Policy** task to a pipeline and link the group.

   For a YAML pipeline, map the rules and pipeline token to the task:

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

   **Protect the pipeline definition.** Do not place the only task invocation in YAML that a PR author can change: they could remove or skip the check. Prefer a Classic build pipeline whose definition is editable only by administrators, or put the task in a centrally protected `extends` template and enforce the required template. Keep the validation pipeline's edit permissions restricted.

   For a Classic build pipeline, add the group under pipeline variables, add the task to the agent job, and enable **Allow scripts to access the OAuth token** for that job. Keep the build definition editable only by trusted administrators.

6. Authorize the pipeline to use the Variable Group. Restrict its permissions to the intended validation pipeline and grant only the pipeline build identity the read access needed for the group and work items. Prefer project-scoped job authorization.
7. Configure the protected pipeline as a **required** build validation policy on every protected target branch. Choose a policy that runs for every PR update; do not make validation optional.

The configuration hub uses the signed-in Azure DevOps identity and the extension's declared Work Item and Variable Group scopes. Azure DevOps permissions remain authoritative: users need permission to manage the dedicated project Variable Group, and the pipeline identity needs read access to it and to linked work items.

Once configured, Azure Repos queues validation on PR changes. A failed minimum or an inability to read a linked work item fails the build, blocking completion through the required policy. Build policy administration and pipeline-definition administration must remain restricted to trusted administrators.

## Security

- Configuration writes use the current Azure DevOps user's authority; users without Variable Group management permission cannot save.
- The extension uses only its fixed, marked Variable Group. It refuses to modify a same-name group with a different ownership description, unexpected variables, or a secret requirements variable.
- Store no credentials or secrets in the extension's group. The pipeline access token is provided at runtime by Azure Pipelines and is never persisted or logged.
- Scope the pipeline job identity to the project and limit group authorization to the validation pipeline.

## Development

```powershell
npm install
npm test
npm run build
npm run package
```

`npm run package` creates the Marketplace `.vsix` using `tfx-cli`. The manifest's repository and support links point to `https://github.com/TechnoMuni/pr-work-item-policy`. Before publishing, set the `publisher` field in `vss-extension.json` to your actual Azure DevOps Marketplace publisher ID and update the version.

To publish, create a publisher in Visual Studio Marketplace, validate the generated package, and upload it from the publisher management page. Marketplace publisher membership and rights are required. The extension is free and licensed under MIT.

## Support

Report bugs or request features at the GitHub Issues URL configured in `vss-extension.json`.
