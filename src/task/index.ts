import { runTask } from "./run.ts";

async function main(): Promise<void> {
  try {
    const outcome = await runTask();
    if (outcome.kind === "skipped" || outcome.kind === "passed") {
      const label = outcome.kind === "skipped" ? "Skipped" : "Passed";
      console.log(`${label}: ${outcome.message}`);
    } else {
      const label = outcome.kind === "configuration-error" ? "Configuration Error" : "Failed";
      console.error(`##vso[task.logissue type=error]${label}: ${outcome.message}`);
      process.exitCode = 1;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "An unexpected error occurred.";
    console.error(`##vso[task.logissue type=error]Failed: ${message}`);
    process.exitCode = 1;
  }
}

void main();
