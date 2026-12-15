import { describe, it, expect } from "vitest";
import { uint8ArrayToBase64 as referenceEncode } from "uint8array-extras";

import {
  Int64,
  ScVal,
  decodeArray,
  decodeBytes,
  decodeStream,
  encodeArray,
  encodeBytes,
} from "../../../src/xdr/index.js";

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

describe("encodeBytes", () => {
  it("encodes base64url without padding", () => {
    const bytes = new Uint8Array([0xfb, 0xff, 0xbf, 0x01]);
    expect(encodeBytes(bytes, "base64url")).toBe("-_-_AQ");
    expect(encodeBytes(new Uint8Array(0), "base64url")).toBe("");
  });

  it("matches uint8array-extras urlSafe", () => {
    // a 32-byte payload, the size of a WebAuthn challenge over a Soroban hash
    for (const length of [1, 2, 3, 32, 70000]) {
      const bytes = randomBytes(length);
      expect(encodeBytes(bytes, "base64url"), String(length)).toBe(
        referenceEncode(bytes, { urlSafe: true }),
      );
    }
  });

  it("round-trips base64url through decodeBytes", () => {
    for (const length of [0, 1, 2, 3, 32, 70000]) {
      const bytes = randomBytes(length);
      expect(decodeBytes(encodeBytes(bytes, "base64url"), "base64url")).toEqual(
        bytes,
      );
    }
  });

  it("throws TypeError on non-Uint8Array input under base64url", () => {
    expect(() => encodeBytes("AQID" as never, "base64url")).toThrow(TypeError);
  });

  it("leaves the other formats unchanged", () => {
    const bytes = new Uint8Array([0xfb, 0xff, 0xbf, 0x01]);
    expect(encodeBytes(bytes, "base64")).toBe("+/+/AQ==");
    expect(encodeBytes(bytes, "hex")).toBe("fbffbf01");
    expect(encodeBytes(bytes, "raw")).toBe(bytes);
    expect(ScVal.fromXdr("AAAAAxI0Vng=", "base64").toXdr("base64")).toBe(
      "AAAAAxI0Vng=",
    );
  });
});

// base64url is a byte-helper format only; the XDR methods keep the formats
// they had, so plain-JS callers see the same error as before.
describe("XDR methods reject base64url", () => {
  const value = ScVal.scvU32(1);
  const b64url = "AAAAAwAAAAE";
  const cases: [string, () => unknown][] = [
    ["toXdr", () => value.toXdr("base64url" as never)],
    ["toXDR", () => value.toXDR("base64url" as never)],
    ["fromXdr", () => ScVal.fromXdr(b64url, "base64url" as never)],
    ["fromXDR", () => ScVal.fromXDR(b64url, "base64url" as never)],
    ["encodeArray", () => encodeArray(ScVal, [value], "base64url" as never)],
    ["decodeArray", () => decodeArray(ScVal, b64url, "base64url" as never)],
    ["decodeStream", () => decodeStream(ScVal, b64url, "base64url" as never)],
    ["Int64.fromXdr", () => Int64.fromXdr(b64url, "base64url" as never)],
  ];
  for (const [name, call] of cases) {
    it(`${name} throws unknown format`, () => {
      expect(call).toThrow(/unknown format "base64url"/);
    });
  }

  it("validateXdr returns false", () => {
    expect(ScVal.validateXdr(b64url, "base64url" as never)).toBe(false);
    expect(ScVal.validateXDR(b64url, "base64url" as never)).toBe(false);
  });

  it("keeps the format list in the missing-format error", () => {
    expect(() => ScVal.fromXdr(b64url as never)).toThrow(
      "fromXdr: string input requires format ('hex' | 'base64')",
    );
  });
});
