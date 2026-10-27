import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { resolveDaemonCommit } from "./daemon-commit.js";
import { createTempDirSync } from "../test-utils/temp-dir.js";

function createBuiltServer(): { root: string; moduleUrl: string } {
  const root = createTempDirSync("paseo-daemon-commit-");
  const moduleDir = path.join(root, "dist", "server", "server");
  mkdirSync(moduleDir, { recursive: true });
  return { root, moduleUrl: pathToFileURL(path.join(moduleDir, "daemon-commit.js")).href };
}

describe("resolveDaemonCommit", () => {
  it("reads the commit a build recorded", async () => {
    const { root, moduleUrl } = createBuiltServer();
    writeFileSync(
      path.join(root, "dist", "server", "build-info.json"),
      JSON.stringify({ commit: "0cc3805-dirty" }),
    );

    expect(await resolveDaemonCommit(moduleUrl)).toBe("0cc3805-dirty");
  });

  it("reports no commit for a build that recorded none", async () => {
    const { moduleUrl } = createBuiltServer();

    expect(await resolveDaemonCommit(moduleUrl)).toBeNull();
  });

  it("asks git for the commit when running from source", async () => {
    expect(await resolveDaemonCommit()).toMatch(/^[0-9a-f]{7,}(-dirty)?$/);
  });
});
