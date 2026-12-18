import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SDK_COPIES_KEY,
  readNodeEnv,
  registerSdkCopy,
} from "../../../src/xdr/values/sdk-copies.js";
import "../../../src/xdr/values/xdr-value.js";

declare const __PACKAGE_VERSION__: string;

const isNode = typeof globalThis.process?.versions?.node === "string";
const entry = () => Reflect.get(globalThis, SDK_COPIES_KEY);
const hasEntry = () => Reflect.has(globalThis, SDK_COPIES_KEY);
const setEntry = (value: unknown) =>
  Reflect.set(globalThis, SDK_COPIES_KEY, value);
const deleteEntry = () => Reflect.deleteProperty(globalThis, SDK_COPIES_KEY);

// The SDK's own import may have registered this copy already, so each test
// starts from an empty key and puts the real entry back afterwards.
let saved: unknown;
let hadKey: boolean;

beforeEach(() => {
  hadKey = hasEntry();
  saved = entry();
  deleteEntry();
});

afterEach(() => {
  if (hadKey) {
    setEntry(saved);
  } else {
    deleteEntry();
  }
  vi.unstubAllEnvs();
});

function spyWarn() {
  return vi.spyOn(console, "warn").mockImplementation(() => {});
}

describe("registerSdkCopy", () => {
  it("registers the first copy without a warning", () => {
    const warn = spyWarn();
    registerSdkCopy("17.5.0", "development");
    expect(entry()).toEqual({ versions: ["17.5.0"], warned: false });
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns once when a second copy registers, naming both versions", () => {
    const warn = spyWarn();
    registerSdkCopy("17.5.0", "development");
    registerSdkCopy("16.2.0", "development");
    expect(warn).toHaveBeenCalledTimes(1);
    const message = String(warn.mock.calls[0]?.[0]);
    expect(message).toContain("17.5.0");
    expect(message).toContain("16.2.0");
    expect(message).toContain("npm ls @stellar/stellar-sdk");
  });

  // A test runner or dev server that evaluates the module again registers the
  // same version, and that is not a second install.
  it("ignores a copy whose version is already registered", () => {
    const warn = spyWarn();
    registerSdkCopy("17.5.0", "test");
    registerSdkCopy("17.5.0", "test");
    expect(warn).not.toHaveBeenCalled();
    expect(entry()).toEqual({ versions: ["17.5.0"], warned: false });
  });

  it("keeps one entry per version after the warning", () => {
    const warn = spyWarn();
    registerSdkCopy("17.5.0", "development");
    registerSdkCopy("16.2.0", "development");
    registerSdkCopy("17.5.0", "development");
    registerSdkCopy("16.2.0", "development");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(entry()).toEqual({ versions: ["17.5.0", "16.2.0"], warned: true });
  });

  it("does not warn again for a third copy", () => {
    const warn = spyWarn();
    registerSdkCopy("17.5.0", "development");
    registerSdkCopy("16.2.0", "development");
    registerSdkCopy("15.0.1", "development");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(entry()).toEqual({
      versions: ["17.5.0", "16.2.0", "15.0.1"],
      warned: true,
    });
  });

  it.each(["development", "test"])("runs when NODE_ENV is %s", (env) => {
    registerSdkCopy("17.5.0", env);
    expect(entry()).toEqual({ versions: ["17.5.0"], warned: false });
  });

  it.each([["production"], [undefined], [""], ["staging"], ["Development"]])(
    "does nothing when NODE_ENV is %s",
    (env) => {
      const warn = spyWarn();
      registerSdkCopy("17.5.0", env);
      registerSdkCopy("16.2.0", env);
      expect(hasEntry()).toBe(false);
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it.each([
    [42],
    ["x"],
    [null],
    [{}],
    [{ versions: "x", warned: false }],
    [{ versions: [1], warned: false }],
    [{ versions: [], warned: false }],
  ])("leaves a foreign value %j under the key untouched", (foreign) => {
    const warn = spyWarn();
    setEntry(foreign);
    expect(() => registerSdkCopy("17.5.0", "development")).not.toThrow();
    expect(entry()).toEqual(foreign);
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not throw for a frozen entry", () => {
    const warn = spyWarn();
    setEntry(
      Object.freeze({ versions: Object.freeze(["17.5.0"]), warned: false }),
    );
    expect(() => registerSdkCopy("16.2.0", "development")).not.toThrow();
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not throw for an entry whose reads throw", () => {
    const warn = spyWarn();
    setEntry(
      new Proxy(
        {},
        {
          get() {
            throw new Error("trap");
          },
        },
      ),
    );
    expect(() => registerSdkCopy("17.5.0", "development")).not.toThrow();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("readNodeEnv", () => {
  it.skipIf(!isNode)("returns process.env.NODE_ENV", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(readNodeEnv()).toBe("development");
  });

  // Deno shows a permission prompt for an env read, which would stop the
  // import in a terminal.
  it.skipIf(!isNode)("does not read the env under Deno", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubGlobal("Deno", {});
    expect(readNodeEnv()).toBeUndefined();
  });
});

// The import above registers only under these values. Vitest sets "test" only
// when the shell has no NODE_ENV, so a preset value can turn the guard off.
const guardRan =
  isNode && ["development", "test"].includes(process.env.NODE_ENV ?? "");

describe("module load", () => {
  it.skipIf(!guardRan)("registered this copy when xdr-value loaded", () => {
    expect(saved).toEqual(
      expect.objectContaining({
        versions: expect.arrayContaining([__PACKAGE_VERSION__]),
      }),
    );
  });
});
