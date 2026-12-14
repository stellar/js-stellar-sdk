/**
 * Fails when the published type declarations do not compile for a consumer with `skipLibCheck: false` and no `@types` packages. The fixture imports every subpath in `exports`.
 *
 * It installs the `npm pack` tarball, not `lib/`, so a type that resolves only through a devDependency fails here as it does for a consumer. The install resolves dependency ranges from the registry, not from `pnpm-lock.yaml`, as a consumer's install does, so a broken `.d.ts` in a dependency fails here too.
 *
 * `npm pack` runs `prepare`, which deletes and rebuilds `lib/` and `dist/`, and also deletes `coverage/`, `jsdoc/` and `test/e2e/.soroban`. So the check always reads a fresh build.
 */

import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TSC = join(REPO_ROOT, "node_modules", ".bin", "tsc");

const manifest = JSON.parse(
  readFileSync(join(REPO_ROOT, "package.json"), "utf8"),
) as { name: string; exports: Record<string, unknown> };

const entryPoints = Object.keys(manifest.exports).map((subpath) =>
  subpath === "." ? manifest.name : `${manifest.name}/${subpath.slice(2)}`,
);

const fixture = [
  ...entryPoints.map((entry, i) => `import type * as m${i} from "${entry}";`),
  `export type { ${entryPoints.map((_, i) => `m${i}`).join(", ")} };`,
].join("\n");

const tsconfig = {
  compilerOptions: {
    module: "nodenext",
    moduleResolution: "nodenext",
    target: "es2022",
    lib: ["es2022", "dom"],
    strict: true,
    noEmit: true,
    skipLibCheck: false,
    // Empty, so no ambient @types (e.g. @types/node's `NodeJS`) hides a defect.
    types: [],
    typeRoots: [],
  },
  files: ["entry-points.ts"],
};

const workDir = mkdtempSync(join(tmpdir(), "stellar-sdk-declarations-"));
try {
  execFileSync(
    "npm",
    ["pack", "--loglevel=warn", "--pack-destination", workDir],
    {
      cwd: REPO_ROOT,
      stdio: "inherit",
    },
  );
  const tarball = readdirSync(workDir).find((file) => file.endsWith(".tgz"));
  if (tarball === undefined) {
    throw new Error(`npm pack wrote no tarball to ${workDir}`);
  }

  const consumerDir = join(workDir, "consumer");
  mkdirSync(consumerDir);
  writeFileSync(
    join(consumerDir, "package.json"),
    `{ "private": true, "type": "module" }\n`,
  );
  execFileSync(
    "npm",
    [
      "install",
      "--no-save",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      join(workDir, tarball),
    ],
    { cwd: consumerDir, stdio: "inherit" },
  );
  writeFileSync(join(consumerDir, "entry-points.ts"), `${fixture}\n`);
  writeFileSync(
    join(consumerDir, "tsconfig.json"),
    `${JSON.stringify(tsconfig, null, 2)}\n`,
  );

  const result = spawnSync(TSC, ["-p", "tsconfig.json"], {
    cwd: consumerDir,
    stdio: "inherit",
  });
  if (result.error) {
    throw result.error;
  }
  process.exitCode = result.status ?? 1;
  if (process.exitCode === 0) {
    console.log(`Declarations compile for ${entryPoints.length} entry points.`);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
