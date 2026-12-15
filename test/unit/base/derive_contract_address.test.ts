import { describe, expect, it, vi } from "vitest";
import { Address } from "../../../src/base/address.js";
import { deriveContractAddress } from "../../../src/base/derive_contract_address.js";
import { Networks } from "../../../src/base/network.js";
import { StrKey } from "../../../src/base/strkey.js";

const G = "GAC3ILYF7LBS32WJRUJXIH6ZMLXZVNZ4DY64WUEKLYXZ2QNULPMDOAD4";
const C = "CCPQXR32LL752CVJJNCPBKWWZOVSTNTKQAWMLW6FPIPCKM4IHIDK5TEV";

const SALT_ONE = new Uint8Array(32);
SALT_ONE[31] = 1;
const SALT_SEQ = Uint8Array.from({ length: 32 }, (_, i) => i);

describe("deriveContractAddress()", () => {
  // Expected values from soroban-sdk 28.0.0
  // `env.deployer().with_address(..).deployed_address()`; the G cases also
  // match `stellar contract id wasm` 28.1.0 and the developer docs.
  const cases: [string, string, Uint8Array, string, string][] = [
    [
      "testnet",
      Networks.TESTNET,
      SALT_ONE,
      G,
      "CCPQXR32LL752CVJJNCPBKWWZOVSTNTKQAWMLW6FPIPCKM4IHIDK5TEV",
    ],
    [
      "testnet",
      Networks.TESTNET,
      SALT_SEQ,
      G,
      "CC554FRE3WMYXRT47GFJAICFWWEIPKRUAWWP34KSN4ERA4LG4XUYHJXS",
    ],
    [
      "testnet",
      Networks.TESTNET,
      SALT_ONE,
      C,
      "CC5MPECKXVIKGLJXD5ILPC3FNFZ7BTP6JZRWPPSYUTABW6NSLKVBO44I",
    ],
    [
      "testnet",
      Networks.TESTNET,
      SALT_SEQ,
      C,
      "CAO4XLU4MSKW5WD3DHE6BNZUBAT5CDXMMOUHXITOAF6VMYWNHCLF2DD4",
    ],
    [
      "pubnet",
      Networks.PUBLIC,
      SALT_ONE,
      G,
      "CCKOUHUFEGWSDPQQJKSNZECOTWOYMEC4NSO7MIQLNBLJUVFN4STPMJLC",
    ],
    [
      "pubnet",
      Networks.PUBLIC,
      SALT_SEQ,
      G,
      "CBCN2UTU5TVPLYDPS2QSKQ5Q6SEY2Z7YVEYAJO7JMZHMZ2M3JQGKESIP",
    ],
    [
      "pubnet",
      Networks.PUBLIC,
      SALT_ONE,
      C,
      "CDU2NA56LHFF25FJUWMBO7WLTNFVFM5IPDALLOAJGHTTZXQTTITV3LVT",
    ],
    [
      "pubnet",
      Networks.PUBLIC,
      SALT_SEQ,
      C,
      "CDXZBE23BKNF6ABZ7HHLN3G2WZPVGETGLOR66VVT464AOHKWEXS53QIB",
    ],
  ];

  cases.forEach(([net, passphrase, salt, deployer, expected]) => {
    const saltName = salt === SALT_ONE ? "0…01" : "0…1f";
    it(`matches the Rust SDK for ${deployer[0]}... deployer, salt ${saltName}, ${net}`, () => {
      expect(deriveContractAddress(deployer, salt, passphrase)).toBe(expected);
    });
  });

  it("gives the same result for an Address and its string", () => {
    expect(
      deriveContractAddress(new Address(G), SALT_ONE, Networks.TESTNET),
    ).toBe(deriveContractAddress(G, SALT_ONE, Networks.TESTNET));
    expect(
      deriveContractAddress(new Address(C), SALT_SEQ, Networks.TESTNET),
    ).toBe(deriveContractAddress(C, SALT_SEQ, Networks.TESTNET));
  });

  it("accepts an Address from another module instance", async () => {
    // vi.resetModules() gives no new module instance in a browser
    if (typeof window !== "undefined") {
      return;
    }
    // Stands in for an Address from the other (CJS or ESM) build.
    vi.resetModules();
    const { Address: OtherAddress } =
      await import("../../../src/base/address.js");
    expect(OtherAddress).not.toBe(Address);
    expect(
      deriveContractAddress(new OtherAddress(G), SALT_ONE, Networks.TESTNET),
    ).toBe("CCPQXR32LL752CVJJNCPBKWWZOVSTNTKQAWMLW6FPIPCKM4IHIDK5TEV");
  });

  it("rejects a muxed account deployer", () => {
    const muxed = StrKey.encodeMed25519PublicKey(new Uint8Array(40));
    expect(() =>
      deriveContractAddress(muxed, SALT_ONE, Networks.TESTNET),
    ).toThrow(/muxed address .* cannot deploy a contract/);
    expect(() =>
      deriveContractAddress(new Address(muxed), SALT_ONE, Networks.TESTNET),
    ).toThrow(/muxed address .* cannot deploy a contract/);
  });

  it("rejects a muxed contract deployer", () => {
    const muxed = StrKey.encodeMuxedContract(new Uint8Array(40));
    expect(() =>
      deriveContractAddress(muxed, SALT_ONE, Networks.TESTNET),
    ).toThrow(/muxed address .* cannot deploy a contract/);
  });

  it("rejects a claimable balance deployer", () => {
    const cb = StrKey.encodeClaimableBalance(new Uint8Array(33));
    expect(() => deriveContractAddress(cb, SALT_ONE, Networks.TESTNET)).toThrow(
      /expected account or contract address in 'deployer'/,
    );
  });

  it("rejects a liquidity pool deployer", () => {
    const lp = Address.liquidityPool(new Uint8Array(32));
    expect(() => deriveContractAddress(lp, SALT_ONE, Networks.TESTNET)).toThrow(
      /expected account or contract address in 'deployer'/,
    );
  });

  it("rejects an invalid deployer string", () => {
    expect(() =>
      deriveContractAddress("GBBB", SALT_ONE, Networks.TESTNET),
    ).toThrow(/Unsupported address type/);
  });

  [0, 31, 33].forEach((length) => {
    it(`rejects a ${length}-byte salt`, () => {
      expect(() =>
        deriveContractAddress(G, new Uint8Array(length), Networks.TESTNET),
      ).toThrow(`expected 32-byte salt in 'salt', got ${length} bytes`);
    });
  });

  // `Uint8Array.from()` would turn a 32-char string into 32 zero bytes
  it("rejects a salt that is not a Uint8Array instead of converting it", () => {
    expect(() =>
      // @ts-expect-error testing invalid type
      deriveContractAddress(G, "ab".repeat(16), Networks.TESTNET),
    ).toThrow("expected Uint8Array in 'salt', got string");
    expect(() =>
      // @ts-expect-error testing invalid type
      deriveContractAddress(G, Array.from(SALT_ONE), Networks.TESTNET),
    ).toThrow("expected Uint8Array in 'salt', got object");
  });
});
