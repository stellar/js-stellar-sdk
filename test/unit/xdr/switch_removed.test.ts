// v16 unions had `switch()`; v17 exposes the discriminant as `.type`. Without
// a member under that name, a v16-shaped call dies with the engine's bare
// "x.switch is not a function". `XdrValue#switch` throws a message that names
// the fix instead (#1612).

import { describe, it, expect } from "vitest";

import * as xdr from "../../../src/xdr/index.js";
import { XdrValue } from "../../../src/xdr/values/xdr-value.js";

const GUIDE = 'See "Union types" in the XDR migration guide.';

// `switch` is typed `this: never`, so a direct call does not compile (pinned
// in test/types/xdr-switch-removed.ts); call it through Reflect.apply to test
// the runtime behaviour.
function callSwitch(value: unknown): unknown {
  return Reflect.apply(XdrValue.prototype.switch, value, []);
}

function messageOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(TypeError);
    if (e instanceof TypeError) return e.message;
    throw e;
  }
  throw new Error("expected a TypeError");
}

describe("XdrValue#switch names its v17 replacement", () => {
  it("union arm with a payload names the union, .type and the arm", () => {
    expect(messageOf(() => callSwitch(xdr.ScVal.scvU32(7)))).toBe(
      `xdr.ScVal: switch() was removed in v17. Read .type instead (here "scvU32"). ${GUIDE}`,
    );
  });

  it("void union arm names the arm", () => {
    expect(messageOf(() => callSwitch(xdr.ScVal.scvVoid()))).toBe(
      `xdr.ScVal: switch() was removed in v17. Read .type instead (here "scvVoid"). ${GUIDE}`,
    );
  });

  it("union with an integer discriminant still points to .type", () => {
    expect(messageOf(() => callSwitch(xdr.AccountEntryExt.v0()))).toBe(
      `xdr.AccountEntryExt: switch() was removed in v17. Read .type instead (here "v0"). ${GUIDE}`,
    );
  });

  it("decoded union gives the same message as a built one", () => {
    const decoded = xdr.ScVal.fromXdr(xdr.ScVal.scvU32(7).toXdr());
    expect(messageOf(() => callSwitch(decoded))).toBe(
      messageOf(() => callSwitch(xdr.ScVal.scvU32(7))),
    );
  });

  it("struct does not claim a removal, because structs never had switch()", () => {
    const parts = new xdr.Int128Parts({ hi: 0n, lo: 1n });
    expect(messageOf(() => callSwitch(parts))).toBe(
      `xdr.Int128Parts is not an XDR union, so it has no discriminant. In v17, unions expose it as .type. ${GUIDE}`,
    );
  });

  it("enum does not claim a removal, because enums never had switch()", () => {
    expect(messageOf(() => callSwitch(xdr.ScValType.scvU32))).toBe(
      `xdr.ScValType is not an XDR union, so it has no discriminant. In v17, unions expose it as .type. ${GUIDE}`,
    );
  });

  it("detached call without a receiver still throws the hint", () => {
    expect(messageOf(() => callSwitch(undefined))).toBe(
      `switch() was removed in v17. XDR unions expose their discriminant as .type. ${GUIDE}`,
    );
  });

  it("is not an own or enumerable member, so spread and keys do not change", () => {
    const scv = xdr.ScVal.scvU32(7);
    expect(Object.keys(scv)).toEqual(["type", "u32"]);
    expect(Object.keys({ ...scv })).toEqual(["type", "u32"]);
    expect(Object.hasOwn(scv, "switch")).toBe(false);
  });
});
