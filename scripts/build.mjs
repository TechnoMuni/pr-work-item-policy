import { cp, mkdir, rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await rm("PRWorkItemPolicy", { recursive: true, force: true });
await mkdir("dist/hub", { recursive: true });
await mkdir("PRWorkItemPolicy", { recursive: true });

await build({
  entryPoints: ["src/extension/index.ts"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2020",
  outfile: "dist/hub/hub.js",
});

await build({
  entryPoints: ["src/task/index.ts"],
  bundle: true,
  format: "cjs",
  platform: "node",
  target: "node24",
  outfile: "PRWorkItemPolicy/index.js",
});

await cp("src/extension/index.html", "dist/hub/index.html");
await cp("src/extension/styles.css", "dist/hub/styles.css");
await cp("tasks/PRWorkItemPolicy/task.json", "PRWorkItemPolicy/task.json");
