import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = resolve(directory, entry.name);
      return entry.isDirectory() ? sourceFiles(path) : Promise.resolve([path]);
    }),
  );
  return files.flat();
}

describe("extension permissions and ownership", () => {
  it("provides a Marketplace privacy policy link", async () => {
    const manifest = JSON.parse(
      await readFile(resolve(process.cwd(), "vss-extension.json"), "utf8"),
    ) as {
      links: {
        privacypolicy?: {
          uri: string;
        };
      };
      files: Array<{ path: string }>;
    };

    expect(manifest.links.privacypolicy?.uri).toBe(
      "https://github.com/TechnoMuni/pr-work-item-policy/blob/main/PRIVACY.md",
    );
    expect(manifest.files).toContainEqual({ path: "PRIVACY.md" });
  });

  it("requests only the scope needed by the work item type picker", async () => {
    const manifest = JSON.parse(
      await readFile(resolve(process.cwd(), "vss-extension.json"), "utf8"),
    ) as { scopes: string[] };

    expect(manifest.scopes).toEqual(["vso.work"]);
  });

  it("contributes the configuration hub to Project Settings", async () => {
    const manifest = JSON.parse(
      await readFile(resolve(process.cwd(), "vss-extension.json"), "utf8"),
    ) as {
      contributions: Array<{
        id: string;
        type: string;
        targets: string[];
      }>;
    };
    const hub = manifest.contributions.find(
      (contribution) => contribution.id === "project-config-hub",
    );

    expect(hub).toBeDefined();
    expect(hub?.type).toBe("ms.vss-web.hub");
    expect(hub?.targets).toEqual(["ms.vss-web.project-admin-hub-group"]);
  });

  it("contains no Variable Group, policy, or central pipeline management API calls", async () => {
    const files = await sourceFiles(resolve(process.cwd(), "src"));
    const source = (await Promise.all(files.map((file) => readFile(file, "utf8")))).join("\n");

    expect(source).not.toMatch(/_apis\/distributedtask\/variablegroups/i);
    expect(source).not.toMatch(/_apis\/policy\/configurations/i);
    expect(source).not.toMatch(/_apis\/build\/definitions/i);
  });
});

describe("configuration hub theme styles", () => {
  it("uses theme-aware colors for text and native form controls", async () => {
    const styles = await readFile(
      resolve(process.cwd(), "src", "extension", "styles.css"),
      "utf8",
    );

    expect(styles).toContain("@media (prefers-color-scheme: dark)");
    expect(styles).toContain(":root[data-theme=\"dark\"]");
    expect(styles).toContain(":root[data-theme=\"light\"]");
    expect(styles).toContain("--text-primary-color");
    expect(styles).toContain("--background-color");
    expect(styles).toContain("--border-primary-color");
    expect(styles).toMatch(/select,\s*input,\s*textarea\s*\{[^}]*color:\s*var\(--pwi-text\)/s);
    expect(styles).toContain("--pwi-text:");
    expect(styles).toContain("--pwi-text-secondary:");
  });

  it("uses Azure DevOps page context to select the active theme", async () => {
    const source = await readFile(
      resolve(process.cwd(), "src", "extension", "index.ts"),
      "utf8",
    );

    expect(source).toContain("getPageContext()");
    expect(source).toContain("globalization.theme");
    expect(source).toContain("dataset.theme");
  });
});
