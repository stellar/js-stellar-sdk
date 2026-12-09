import { describe, it, expect } from "vitest";
import { ConfigGenerator } from "../../../src/bindings/config.js";

describe("ConfigGenerator", () => {
  const configs = new ConfigGenerator().generate({ contractName: "test" });

  it("depends only on the SDK at runtime", () => {
    const pkg = JSON.parse(configs.packageJson);
    expect(Object.keys(pkg.dependencies)).toEqual(["@stellar/stellar-sdk"]);
  });

  it("lists the client file the CLI writes in the README", () => {
    expect(configs.readme).toContain(
      "- `src/client.ts` - Client implementation",
    );
    expect(configs.readme).not.toContain("src/contract.ts");
  });
});
