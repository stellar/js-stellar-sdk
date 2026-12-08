import { describe, it, expect } from "vitest";
import { Keypair } from "../../../src/base/keypair.js";
import { minimumBalance } from "../../../src/base/minimum_balance.js";
import * as xdr from "../../../src/xdr/index.js";

const RESERVE = 5_000_000; // 0.5 XLM
const UINT32_MAX = 2 ** 32 - 1;

interface Shape {
  numSubEntries?: number;
  // "v0": no extension; "v1": liabilities only; "v2"/"v3": sponsorship counts
  ext?: "v0" | "v1" | "v2" | "v3";
  numSponsoring?: number;
  numSponsored?: number;
  selling?: bigint;
}

function account(shape: Shape = {}): xdr.AccountEntry {
  const { ext = "v0", numSponsoring = 0, numSponsored = 0 } = shape;
  let accountExt: xdr.AccountEntryExt = xdr.AccountEntryExt.v0();
  if (ext !== "v0") {
    let v1Ext: xdr.AccountEntryExtensionV1Ext =
      xdr.AccountEntryExtensionV1Ext.v0();
    if (ext === "v2" || ext === "v3") {
      const v2Ext =
        ext === "v3"
          ? xdr.AccountEntryExtensionV2Ext.v3(
              new xdr.AccountEntryExtensionV3({
                ext: xdr.ExtensionPoint.v0(),
                seqLedger: 1,
                seqTime: 1n,
              }),
            )
          : xdr.AccountEntryExtensionV2Ext.v0();
      v1Ext = xdr.AccountEntryExtensionV1Ext.v2(
        new xdr.AccountEntryExtensionV2({
          numSponsored,
          numSponsoring,
          signerSponsoringIDs: [],
          ext: v2Ext,
        }),
      );
    }
    accountExt = xdr.AccountEntryExt.v1(
      new xdr.AccountEntryExtensionV1({
        liabilities: new xdr.Liabilities({
          buying: 0n,
          selling: shape.selling ?? 0n,
        }),
        ext: v1Ext,
      }),
    );
  }
  return new xdr.AccountEntry({
    accountId: Keypair.random().xdrPublicKey(),
    balance: 100_000_000n,
    seqNum: 1n,
    numSubEntries: shape.numSubEntries ?? 0,
    inflationDest: null,
    flags: 0,
    homeDomain: "",
    thresholds: new Uint8Array([1, 0, 0, 0]),
    signers: [],
    ext: accountExt,
  });
}

describe("minimumBalance", () => {
  it("is two base reserves for an account with no subentries", () => {
    expect(minimumBalance(account(), RESERVE)).toBe(10_000_000n);
  });

  it("adds one base reserve per subentry", () => {
    expect(minimumBalance(account({ numSubEntries: 3 }), RESERVE)).toBe(
      25_000_000n,
    );
  });

  it("ignores selling liabilities", () => {
    const entry = account({ ext: "v1", numSubEntries: 1, selling: 7_000_000n });
    expect(minimumBalance(entry, RESERVE)).toBe(15_000_000n);
  });

  it("adds the reserves the account sponsors for others", () => {
    const entry = account({ ext: "v2", numSubEntries: 1, numSponsoring: 4 });
    expect(minimumBalance(entry, RESERVE)).toBe(35_000_000n);
  });

  it("subtracts the reserves others sponsor for the account", () => {
    const entry = account({ ext: "v2", numSubEntries: 2, numSponsored: 2 });
    expect(minimumBalance(entry, RESERVE)).toBe(10_000_000n);
  });

  it("is zero for a fully sponsored account", () => {
    const entry = account({ ext: "v2", numSubEntries: 1, numSponsored: 3 });
    expect(minimumBalance(entry, RESERVE)).toBe(0n);
  });

  it("reads the sponsorship counts under a v3 extension", () => {
    const entry = account({
      ext: "v3",
      numSubEntries: 1,
      numSponsoring: 1,
      numSponsored: 1,
    });
    expect(minimumBalance(entry, RESERVE)).toBe(15_000_000n);
  });

  it("is zero when the base reserve is zero", () => {
    expect(minimumBalance(account({ numSubEntries: 5 }), 0)).toBe(0n);
  });

  it("stays exact past the safe-integer range", () => {
    const entry = account({
      ext: "v2",
      numSubEntries: 1000,
      numSponsoring: UINT32_MAX,
    });
    const expected = (2n + 1000n + BigInt(UINT32_MAX)) * BigInt(UINT32_MAX);
    expect(minimumBalance(entry, UINT32_MAX)).toBe(expected);
  });

  it.each([
    ["negative", -1],
    ["fractional", 0.5],
    ["NaN", NaN],
    ["infinite", Infinity],
    ["above the safe-integer range", 2 ** 53],
  ])("throws a TypeError for a %s base reserve", (_, reserve) => {
    expect(() => minimumBalance(account(), reserve)).toThrow(TypeError);
  });

  it("throws a RangeError when sponsored reserves exceed the total", () => {
    const entry = account({ ext: "v2", numSubEntries: 0, numSponsored: 5 });
    expect(() => minimumBalance(entry, RESERVE)).toThrow(RangeError);
  });
});
