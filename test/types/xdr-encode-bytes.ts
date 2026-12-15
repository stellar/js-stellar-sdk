// Compile-time regression test for issue #1611: `encodeBytes(bytes,
// "base64url")` is typed `string`, so callers need no cast. `XdrFormat` and
// the `XdrValue` methods stay narrow on purpose: base64url is a byte-helper
// format, not an XDR serialization format. This file only has to typecheck;
// it never runs.

import {
  decodeBytes,
  encodeBytes,
  type ScVal,
  type XdrFormat,
} from "../../src/xdr/index.js";

declare const bytes: Uint8Array;
declare const value: ScVal;

export const encoded: string = encodeBytes(bytes, "base64url");
export const decoded: Uint8Array = decodeBytes(encoded, "base64url");

declare const mixed: "raw" | "base64url";
export const either: Uint8Array | string = encodeBytes(bytes, mixed);

export function narrow(): void {
  // @ts-expect-error base64url is not an XDR serialization format
  const format: XdrFormat = "base64url";
  void format;
  // @ts-expect-error toXdr keeps its XDR formats only
  void value.toXdr("base64url");
}
